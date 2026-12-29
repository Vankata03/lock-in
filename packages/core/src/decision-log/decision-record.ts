import { classifyQueue } from "../champ-select/queue";
import { gameItemId } from "../coachless/items";
import { type ItemBook, isBigItem, laterForms } from "../overlay/items";
import { isExcluded } from "../overlay/next-items";
import type { GameRecord } from "../pool-comfort/game-record";
import type {
    DraftPrediction,
    LockInSnapshot,
} from "../snapshot/lockin-snapshot";
import type { ItemOrder } from "./item-order";

/*
 * The decision log: one record per game of the Player, `decisions/{gameId}`
 * in the local store. It holds what Build Advice recommended at lock-in (from
 * the lock-in snapshot) next to what the Player actually ended the game with
 * (from `lol-end-of-game/v1/eog-stats-block`), plus a plain comparison. The
 * post-game card (`game-review.ts`) reads it.
 *
 * It also keeps the draft score's prediction (win chance overall and by game
 * length), so it can be checked against the result and duration later.
 *
 * Privacy: only the Player's own champion, items, spells and runes are kept,
 * plus the prediction's win chances for the whole draft. No names, puuids or
 * summoner ids, and nothing about other players.
 */

export const DECISION_RECORD_VERSION = 1;

/*
 * Input shape: the subset of the end-of-game stats block we read. Written by
 * hand from community LCU schema dumps, not from a running client (needs live
 * check). Every field is optional so a different shape degrades to nulls.
 */
export type EogPlayerInput = {
    championId?: number;
    puuid?: string;
    summonerId?: number;
    teamId?: number;
    /** Item ids by inventory slot: 6 slots, then the trinket. 0 = empty. */
    items?: number[];
    spell1Id?: number;
    spell2Id?: number;
    /** Keyed stats such as WIN, LOSE, PERK0..PERK5, PERK_PRIMARY_STYLE. */
    stats?: Record<string, number | undefined>;
};

export type EogStatsInput = {
    gameId?: number;
    /** Seconds (milliseconds in some formats, see `durationSeconds`). */
    gameLength?: number;
    gameMode?: string;
    gameType?: string;
    queueType?: string;
    queueId?: number;
    localPlayer?: EogPlayerInput;
    teams?: {
        teamId?: number;
        isPlayerTeam?: boolean;
        isWinningTeam?: boolean;
        players?: EogPlayerInput[];
    }[];
};

/** How to find the Player in the end-of-game stats. */
export type EogPlayerIdentity = { puuid?: string; summonerId?: number };

/** A rune page reduced to perk ids. */
export type RunePageIds = {
    keystone: number | null;
    primaryStyleId: number | null;
    subStyleId: number | null;
    /** Keystone, 3 primary, 2 secondary; null where unknown. */
    perkIds: (number | null)[];
    /** Offense, flex, defense shards; null where unknown. */
    statPerkIds: (number | null)[];
};

export type DecisionRecommended = {
    runePage: RunePageIds | null;
    spells: [number, number] | null;
    /** Recommended item path, in buy order. */
    itemPath: number[];
    coachlessPatch: string | null;
};

export type DecisionActual = {
    /** Items in the 6 inventory slots at the end of the game, empty slots dropped. */
    items: number[];
    trinket: number | null;
    spells: [number, number] | null;
    /** Null when the end-of-game stats do not expose perk ids. */
    runePage: RunePageIds | null;
};

/**
 * Item lists hold the game's item ids, not Coachless ids, and only big items
 * when item data was available: starting items are sold and components are
 * leftovers, so neither says whether the Player followed the build.
 */
export type DecisionComparison = {
    itemsInBoth: number[];
    recommendedNotBuilt: number[];
    builtNotRecommended: number[];
    /** Null when either side has no keystone. */
    keystoneMatch: boolean | null;
    /** Matching runes (perks by set, shards by slot); null when either page is unknown. */
    runesMatch: number | null;
    /** How many recommended runes were compared for `runesMatch`. */
    runesCompared: number | null;
    /** Same two spells in either order; null when either side is unknown. */
    spellsMatch: boolean | null;
};

export type DecisionRecord = {
    version: typeof DECISION_RECORD_VERSION;
    gameId: number;
    /** Epoch ms when the record was first written. */
    recordedAt: number;
    queueId: number | null;
    /** Data Dragon numeric champion key as a string, like the snapshot. */
    championKey: string | null;
    win: boolean | null;
    durationSec: number | null;
    snapshotFound: boolean;
    recommended: DecisionRecommended | null;
    actual: DecisionActual | null;
    /** Null when there is no recommendation or no actual build to compare. */
    comparison: DecisionComparison | null;
    /** From the snapshot. Missing when it had none, as in older records. */
    prediction?: DraftPrediction;
    /** The Player's big items in the order finished, when the overlay ran. */
    itemOrder?: Pick<ItemOrder, "complete" | "items">;
};

export function decisionStoreName(gameId: number) {
    return `decisions/${Math.trunc(gameId)}`;
}

const isNum = (v: unknown): v is number =>
    typeof v === "number" && Number.isFinite(v);
const positive = (v: unknown) => (isNum(v) && v > 0 ? v : null);

/** Seconds; values above 20000 are read as milliseconds. */
export function durationSeconds(length: number | undefined) {
    if (!isNum(length) || length <= 0) return null;
    return length > 20_000 ? Math.round(length / 1000) : Math.round(length);
}

function matchesIdentity(p: EogPlayerInput, who: EogPlayerIdentity) {
    return (
        (who.puuid !== undefined && !!p.puuid && p.puuid === who.puuid) ||
        (who.summonerId !== undefined &&
            isNum(p.summonerId) &&
            p.summonerId !== 0 &&
            p.summonerId === who.summonerId)
    );
}

/**
 * The Player's entry and team in the end-of-game stats: the team player that
 * matches the identity, else `localPlayer` (the client's own entry), whose
 * team is the one marked `isPlayerTeam`. Null when neither is there.
 */
export function findEogPlayer(
    eog: EogStatsInput,
    who: EogPlayerIdentity | undefined,
) {
    const teams = Array.isArray(eog.teams) ? eog.teams : [];
    if (who && (who.puuid !== undefined || who.summonerId !== undefined)) {
        for (const team of teams) {
            const p = team.players?.find((p) => matchesIdentity(p, who));
            if (p) return { player: p, team };
        }
        if (eog.localPlayer && !matchesIdentity(eog.localPlayer, who)) {
            // localPlayer belongs to someone else: never record their build.
            if (eog.localPlayer.puuid || eog.localPlayer.summonerId)
                return null;
        }
    }
    const local = eog.localPlayer;
    if (!local) return null;
    const localId = { puuid: local.puuid, summonerId: local.summonerId };
    const team =
        teams.find((t) =>
            t.players?.some((p) => matchesIdentity(p, localId)),
        ) ??
        (isNum(local.teamId)
            ? teams.find((t) => t.teamId === local.teamId)
            : undefined) ??
        teams.find((t) => t.isPlayerTeam === true);
    return { player: local, team };
}

/** Win from the team flag, else from the WIN/LOSE stats; null when unknown. */
function eogWin(
    player: EogPlayerInput,
    team: { isWinningTeam?: boolean } | undefined,
) {
    if (typeof team?.isWinningTeam === "boolean") return team.isWinningTeam;
    const s = player.stats ?? {};
    if (isNum(s.WIN) && s.WIN > 0) return true;
    if (isNum(s.LOSE) && s.LOSE > 0) return false;
    return null;
}

function spellPair(a: unknown, b: unknown): [number, number] | null {
    const x = positive(a);
    const y = positive(b);
    return x !== null && y !== null ? [x, y] : null;
}

/** Perk ids from the PERK* / STAT_PERK_* stats; null when there are none. */
export function eogRunePage(stats: EogPlayerInput["stats"]) {
    if (!stats) return null;
    const perkIds = [0, 1, 2, 3, 4, 5].map((i) => positive(stats[`PERK${i}`]));
    const statPerkIds = [0, 1, 2].map((i) => positive(stats[`STAT_PERK_${i}`]));
    if (perkIds.every((p) => p === null)) return null;
    return {
        keystone: perkIds[0]!,
        primaryStyleId: positive(stats.PERK_PRIMARY_STYLE),
        subStyleId: positive(stats.PERK_SUB_STYLE),
        perkIds,
        statPerkIds,
    } satisfies RunePageIds;
}

/** The Player's actual end-of-game build. */
export function actualFromEog(player: EogPlayerInput): DecisionActual {
    const slots = Array.isArray(player.items) ? player.items : [];
    return {
        items: slots
            .slice(0, 6)
            .map(positive)
            .filter((id): id is number => id !== null),
        trinket: positive(slots[6]),
        spells: spellPair(player.spell1Id, player.spell2Id),
        runePage: eogRunePage(player.stats),
    };
}

const PERK_SLOTS = [
    "keystone",
    "primary1",
    "primary2",
    "primary3",
    "secondaryA",
    "secondaryB",
] as const;
const SHARD_SLOTS = ["offense", "flex", "defense"] as const;

/** The recommendation saved in the lock-in snapshot, as plain ids. */
export function recommendedFromSnapshot(
    snapshot: LockInSnapshot,
): DecisionRecommended {
    const page = snapshot.recommended.runePage;
    const idOf = (slot: string) =>
        positive(page?.picks.find((p) => p.slot === slot)?.stat.id);
    const runePage: RunePageIds | null = page
        ? {
              keystone: idOf("keystone"),
              primaryStyleId: positive(page.primaryStyleId),
              subStyleId: positive(page.subStyleId),
              perkIds: PERK_SLOTS.map(idOf),
              statPerkIds: SHARD_SLOTS.map(idOf),
          }
        : null;
    const spells = snapshot.recommended.spells;
    return {
        runePage,
        spells: spells ? spellPair(spells[0], spells[1]) : null,
        itemPath: (snapshot.recommended.itemPath ?? []).filter(
            (id) => positive(id) !== null,
        ),
        coachlessPatch: snapshot.coachlessPatch ?? null,
    };
}

function compareRunes(rec: RunePageIds, act: RunePageIds) {
    const actPerks = new Set(act.perkIds.filter(isNum));
    let match = 0;
    let compared = 0;
    for (const id of rec.perkIds) {
        if (id === null) continue;
        compared++;
        if (actPerks.has(id)) match++;
    }
    // Shards repeat (two adaptive force shards), so they compare by slot.
    rec.statPerkIds.forEach((id, i) => {
        if (id === null) return;
        compared++;
        if (act.statPerkIds[i] === id) match++;
    });
    return { match, compared };
}

/**
 * The big items of a recommended path, as game item ids in build order. Builds
 * saved before 5.3.0 can hold two items that exclude each other in the shop;
 * only the one the Player built counts then, or the first when neither was.
 */
export function plannedItems(
    itemPath: number[],
    built: number[],
    book?: ItemBook,
) {
    const path = [...new Set(itemPath.map(gameItemId))];
    if (!book) return path;
    const big = path.filter((id) => isBigItem(id, book));
    const kept: number[] = [];
    const builtFirst = [
        ...big.filter((id) => built.includes(id)),
        ...big.filter((id) => !built.includes(id)),
    ];
    for (const id of builtFirst) if (!isExcluded(id, kept, book)) kept.push(id);
    return big.filter((id) => kept.includes(id));
}

/** Recommended versus built items, see `DecisionComparison`. */
function compareItems(itemPath: number[], items: number[], book?: ItemBook) {
    const big = (id: number) => !book || isBigItem(id, book);
    const built = [...new Set(items.map(gameItemId))].filter(big);
    const path = plannedItems(itemPath, built, book);
    // An item that turned into another one (Manamune) still counts as built.
    const forms = (id: number) => laterForms(id, book ?? {});
    const isBuilt = (id: number) => {
        const f = forms(id);
        return built.some((b) => f.has(b));
    };
    const planned = new Set(path.flatMap((id) => [...forms(id)]));
    return {
        itemsInBoth: path.filter(isBuilt),
        recommendedNotBuilt: path.filter((id) => !isBuilt(id)),
        builtNotRecommended: built.filter((id) => !planned.has(id)),
    };
}

/**
 * Recommended versus actual, or null when either side is missing. Without
 * `book` every item is compared, not only the big ones.
 */
export function compareDecision(
    recommended: DecisionRecommended | null,
    actual: DecisionActual | null,
    book?: ItemBook,
): DecisionComparison | null {
    if (!recommended || !actual) return null;
    const rec = recommended.runePage;
    const act = actual.runePage;
    const runes = rec && act ? compareRunes(rec, act) : null;
    const rs = recommended.spells;
    const as = actual.spells;
    return {
        ...compareItems(recommended.itemPath, actual.items, book),
        keystoneMatch:
            rec?.keystone && act?.keystone
                ? rec.keystone === act.keystone
                : null,
        runesMatch: runes?.match ?? null,
        runesCompared: runes?.compared ?? null,
        spellsMatch:
            rs && as
                ? (rs[0] === as[0] && rs[1] === as[1]) ||
                  (rs[0] === as[1] && rs[1] === as[0])
                : null,
    };
}

/** Queue id from the stats block, or from its queueType label. */
export function eogQueueId(eog: EogStatsInput) {
    if (isNum(eog.queueId) && eog.queueId > 0) return eog.queueId;
    switch (eog.queueType) {
        case "RANKED_SOLO_5x5":
            return 420;
        case "RANKED_FLEX_SR":
            return 440;
        default:
            return null;
    }
}

/** Queue facts the caller may know from the gameflow session. */
export type QueueContext = {
    queueId?: number;
    mapId?: number;
    isCustom?: boolean;
};

/**
 * Whether advice was on for the game's queue (Summoner's Rift queues), from
 * the gameflow session when known, else from the stats block.
 */
export function eogAdviceEnabled(eog: EogStatsInput, ctx?: QueueContext) {
    const mode = eog.gameMode?.toUpperCase();
    const mapId =
        ctx?.mapId ??
        (mode === "ARAM" ? 12 : mode === "CHERRY" ? 30 : undefined);
    const isCustom =
        ctx?.isCustom ?? eog.gameType?.toUpperCase() === "CUSTOM_GAME";
    const queueId = ctx?.queueId ?? eogQueueId(eog) ?? undefined;
    return classifyQueue(queueId, mapId, isCustom).adviceEnabled;
}

export type BuildDecisionInput = {
    eog: EogStatsInput;
    player?: EogPlayerIdentity;
    snapshot: LockInSnapshot | null;
    queue?: QueueContext;
    /** Item data for the comparison, see `compareDecision`. */
    items?: ItemBook;
    itemOrder?: ItemOrder | null;
    now: number;
};

/**
 * The decision record for a finished game, or null when the game should not
 * be logged: no gameId, the Player is not in the stats, or advice was off for
 * the queue and no snapshot exists.
 */
export function buildDecisionRecord({
    eog,
    player,
    snapshot,
    queue,
    items,
    itemOrder,
    now,
}: BuildDecisionInput): DecisionRecord | null {
    if (!eog || !isNum(eog.gameId) || eog.gameId <= 0) return null;
    const found = findEogPlayer(eog, player);
    if (!found) return null;
    const usable =
        snapshot?.gameId === eog.gameId && snapshot.recommended
            ? snapshot
            : null;
    if (!usable && !eogAdviceEnabled(eog, queue)) return null;
    const actual = actualFromEog(found.player);
    const recommended = usable ? recommendedFromSnapshot(usable) : null;
    const championId = positive(found.player.championId);
    const record: DecisionRecord = {
        version: DECISION_RECORD_VERSION,
        gameId: eog.gameId,
        recordedAt: now,
        queueId:
            positive(queue?.queueId) ??
            eogQueueId(eog) ??
            positive(usable?.queueId),
        championKey:
            championId !== null
                ? String(championId)
                : (usable?.championKey ?? null),
        win: eogWin(found.player, found.team),
        durationSec: durationSeconds(eog.gameLength),
        snapshotFound: !!usable,
        recommended,
        actual,
        comparison: compareDecision(recommended, actual, items),
        ...(usable?.prediction ? { prediction: usable.prediction } : {}),
    };
    return withItemOrder(record, itemOrder ?? null);
}

/** Adds the item order the overlay recorded for the same game. */
export function withItemOrder(
    record: DecisionRecord,
    order: ItemOrder | null,
): DecisionRecord {
    if (order?.gameId !== record.gameId) return record;
    const { complete, items } = order;
    return { ...record, itemOrder: { complete, items } };
}

/** Fills what the record lacks (win, duration, queue, champion) from W1's game record. */
export function withGameRecord(
    record: DecisionRecord,
    game: GameRecord | null,
): DecisionRecord {
    if (!game || game.gameId !== record.gameId) return record;
    return {
        ...record,
        win: record.win ?? game.win,
        durationSec: record.durationSec ?? (game.durationSec || null),
        queueId: record.queueId ?? (game.queueId || null),
        championKey:
            record.championKey ??
            (game.championId ? String(game.championId) : null),
    };
}

/**
 * Merges a newly built record into the stored one for the same game. Known
 * values win over nulls, `recordedAt` stays the first write's, and the
 * comparison is recomputed. `changed` is false when nothing but the time
 * would change, so the caller can skip the write.
 */
export function mergeDecisionRecords(
    existing: DecisionRecord | null,
    incoming: DecisionRecord,
    items?: ItemBook,
) {
    if (!existing || existing.gameId !== incoming.gameId)
        return { record: incoming, changed: true };
    const recommended = incoming.recommended ?? existing.recommended;
    const actual = incoming.actual ?? existing.actual;
    const prediction = incoming.prediction ?? existing.prediction;
    const itemOrder = incoming.itemOrder ?? existing.itemOrder;
    const record: DecisionRecord = {
        version: DECISION_RECORD_VERSION,
        gameId: existing.gameId,
        recordedAt: existing.recordedAt,
        queueId: incoming.queueId ?? existing.queueId,
        championKey: incoming.championKey ?? existing.championKey,
        win: incoming.win ?? existing.win,
        durationSec: incoming.durationSec ?? existing.durationSec,
        snapshotFound: incoming.snapshotFound || existing.snapshotFound,
        recommended,
        actual,
        comparison: compareDecision(recommended, actual, items),
        ...(prediction ? { prediction } : {}),
        ...(itemOrder ? { itemOrder } : {}),
    };
    return {
        record,
        changed: JSON.stringify(record) !== JSON.stringify(existing),
    };
}

/** True when a stored value looks like a current DecisionRecord. */
export function isDecisionRecord(value: unknown): value is DecisionRecord {
    const v = value as DecisionRecord | null;
    return (
        !!v &&
        typeof v === "object" &&
        v.version === DECISION_RECORD_VERSION &&
        typeof v.gameId === "number"
    );
}

/** The gameId in a store name like `decisions/123`, or null for other names. */
export function gameIdFromDecisionStoreName(name: string) {
    const match = /^decisions\/(\d+)$/.exec(name);
    return match ? Number(match[1]) : null;
}
