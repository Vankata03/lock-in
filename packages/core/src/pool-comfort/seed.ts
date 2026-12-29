import {
    GameRecord,
    GameTimelineInput,
    MatchHistoryGameInput,
    PlayerIdentity,
    lacksEarlyCs,
    normalizeMatchHistoryGame,
    playerOfRecord,
    withEarlyCs,
    withTeamTotals,
} from "./game-record";

/*
 * Seeds the local game store from the client's match history.
 *
 * `lol-match-history/v1/products/lol/current-summoner/matches` serves only
 * recent games: a client seen on 2026-12-29 returned the same 21 for every
 * index. Games of another account are not in it. The loop therefore
 * stops at the first page that is empty or brings no game it has not already
 * seen in this run, and never asks past `maxGames`. Running the seed after
 * every game lets the stored history grow past the client's window.
 *
 * The list page carries only the Player. When a new game has no team total, the
 * game detail `lol-match-history/v1/games/{gameId}` is read once; games that
 * are already stored with their details are never fetched again. The early CS
 * needs the game's timeline, read until it has given the number once. Stored
 * games the list leaves out are read one by one (`fillStoredGames`), which the
 * client serves for games months old.
 */

export type SeedOptions = {
    /** Games asked per list call. */
    pageSize: number;
    /** Hard cap on how far back the list is paged. */
    maxGames: number;
    /** Pause before every client call, so calls stay sequential and slow. */
    delayMs: number;
};

export const DEFAULT_SEED_OPTIONS: SeedOptions = {
    pageSize: 20,
    maxGames: 200,
    delayMs: 150,
};

export type SeedDeps = {
    /** Games `begIndex`..`endIndex`, newest first; null when unavailable. */
    fetchPage: (
        begIndex: number,
        endIndex: number,
    ) => Promise<MatchHistoryGameInput[] | null>;
    fetchGame: (gameId: number) => Promise<MatchHistoryGameInput | null>;
    fetchTimeline: (gameId: number) => Promise<GameTimelineInput | null>;
    /** Games already in the store, by id. */
    stored: ReadonlyMap<number, GameRecord>;
    /** Last change to a new record before it is written and returned. */
    finish?: (record: GameRecord) => Promise<GameRecord>;
    write: (record: GameRecord) => Promise<void>;
    sleep: (ms: number) => Promise<void>;
    player?: PlayerIdentity;
    /** Whether a game is worth the calls for its team total and timeline. */
    wantsTeamTotals?: (record: GameRecord) => boolean;
};

export type SeedStopReason = "end" | "cap" | "unavailable";

export type SeedResult = {
    /** New games, and stored ones that got their details. */
    added: GameRecord[];
    pages: number;
    detailCalls: number;
    stopReason: SeedStopReason;
};

export async function seedGameStore(
    deps: SeedDeps,
    options: Partial<SeedOptions> = {},
): Promise<SeedResult> {
    const { pageSize, maxGames, delayMs } = {
        ...DEFAULT_SEED_OPTIONS,
        ...options,
    };
    const seen = new Set<number>();
    const added: GameRecord[] = [];
    let pages = 0;
    let detailCalls = 0;
    let begIndex = 0;
    let stopReason: SeedStopReason = "cap";

    while (begIndex < maxGames) {
        await deps.sleep(delayMs);
        const endIndex = Math.min(begIndex + pageSize, maxGames);
        const games = await deps.fetchPage(begIndex, endIndex);
        if (games === null) {
            stopReason = pages === 0 ? "unavailable" : "end";
            break;
        }
        pages++;
        const fresh = games.filter(
            (g) => typeof g?.gameId === "number" && !seen.has(g.gameId),
        );
        if (fresh.length === 0) {
            stopReason = "end";
            break;
        }

        for (const game of fresh) {
            seen.add(game.gameId);
            const old = deps.stored.get(game.gameId);
            if (old?.details && !lacksEarlyCs(old)) continue;
            const listed = normalizeMatchHistoryGame(game, deps.player);
            if (!listed) continue;
            // A game stored before details existed gets them once; the rest
            // of the stored record, such as a corrected role, stays.
            let record: GameRecord = old
                ? { ...old, details: old.details ?? listed.details }
                : listed;
            const wanted = deps.wantsTeamTotals?.(record) ?? true;
            if (
                !old?.details &&
                (record.teamDamageToChampions === null ||
                    record.details?.teamKills === null) &&
                wanted
            ) {
                await deps.sleep(delayMs);
                detailCalls++;
                const detail = await deps.fetchGame(record.gameId);
                record = withTeamTotals(record, detail, deps.player);
            }
            if (wanted && lacksEarlyCs(record)) {
                await deps.sleep(delayMs);
                const timeline = await deps.fetchTimeline(record.gameId);
                record = withEarlyCs(record, game, timeline, deps.player);
            }
            // Nothing new for a stored game: its timeline is unavailable.
            if (old?.details && lacksEarlyCs(record)) continue;
            if (deps.finish) record = await deps.finish(record);
            await deps.write(record);
            added.push(record);
        }

        // Advance by what the client actually returned, so an inclusive or
        // exclusive `endIndex` both page without gaps (overlap is deduped).
        begIndex += games.length;
    }

    return { added, pages, detailCalls, stopReason };
}

/** Failed games in a row after which the catch-up gives up. */
const MAX_FAILED_GAMES = 3;

/**
 * Reads stored games that still lack their details or early CS one by one,
 * newest first. The list leaves these out mostly because they were played on
 * another account. Stops when `mayContinue` turns false or the client keeps
 * failing; the next run goes on with what is left.
 */
export async function fillStoredGames(
    deps: Omit<SeedDeps, "fetchPage" | "player" | "finish"> & {
        mayContinue: () => boolean;
    },
    delayMs = DEFAULT_SEED_OPTIONS.delayMs,
) {
    const added: GameRecord[] = [];
    const missing = [...deps.stored.values()]
        .filter(
            (r) =>
                (!r.details || lacksEarlyCs(r)) &&
                (deps.wantsTeamTotals?.(r) ?? true),
        )
        .sort((a, b) => b.gameCreation - a.gameCreation);

    let failed = 0;
    for (const old of missing) {
        await deps.sleep(delayMs);
        if (failed >= MAX_FAILED_GAMES || !deps.mayContinue()) break;
        const detail = await deps.fetchGame(old.gameId);
        if (!detail) {
            failed++;
            continue;
        }
        failed = 0;
        const player = playerOfRecord(old, detail);
        if (!player) continue;
        let record = withTeamTotals(old, detail, player);
        if (lacksEarlyCs(record)) {
            await deps.sleep(delayMs);
            if (!deps.mayContinue()) break;
            const timeline = await deps.fetchTimeline(old.gameId);
            record = withEarlyCs(record, detail, timeline, player);
        }
        if (!record.details || (old.details && lacksEarlyCs(record))) continue;
        await deps.write(record);
        added.push(record);
    }
    return added;
}
