import {
    GameRecord,
    MatchHistoryGameInput,
    PlayerIdentity,
    normalizeMatchHistoryGame,
    withTeamTotals,
} from "./game-record";

/*
 * Seeds the local game store from the client's match history.
 *
 * How far back paging works is not verified against a live client. Community
 * LCU docs say `lol-match-history/v1/products/lol/current-summoner/matches`
 * serves only recent games, roughly the last 20 to 100, and that indexes past
 * that return an empty list or the same window again. The loop therefore
 * stops at the first page that is empty or brings no game it has not already
 * seen in this run, and never asks past `maxGames`. Running the seed after
 * every game lets the stored history grow past the client's window.
 *
 * Whether the list page carries teammates' damage is also unknown (it is
 * expected to list only the Player). When a new game has no team total, the
 * game detail `lol-match-history/v1/games/{gameId}` is read once; games that
 * are already stored with their details are never fetched again.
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
    /** Games already in the store, by id. */
    stored: ReadonlyMap<number, GameRecord>;
    /** Last change to a new record before it is written and returned. */
    finish?: (record: GameRecord) => Promise<GameRecord>;
    write: (record: GameRecord) => Promise<void>;
    sleep: (ms: number) => Promise<void>;
    player?: PlayerIdentity;
    /** Whether a game is worth a detail call for its team total. */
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
            if (old?.details) continue;
            const listed = normalizeMatchHistoryGame(game, deps.player);
            if (!listed) continue;
            // A game stored before details existed gets them once; the rest
            // of the stored record, such as a corrected role, stays.
            let record: GameRecord = old
                ? { ...old, details: listed.details }
                : listed;
            if (
                (record.teamDamageToChampions === null ||
                    record.details?.teamKills === null) &&
                (deps.wantsTeamTotals?.(record) ?? true)
            ) {
                await deps.sleep(delayMs);
                detailCalls++;
                const detail = await deps.fetchGame(record.gameId);
                record = withTeamTotals(record, detail, deps.player);
            }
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
