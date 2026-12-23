export type QueueKind =
    | "solo"
    | "flex"
    | "normal"
    | "aram"
    | "mayhem"
    | "arena"
    | "custom"
    | "other";

export type QueueClass = {
    kind: QueueKind;
    /** Draft Advice and Build Advice are given only in Summoner's Rift queues. */
    adviceEnabled: boolean;
};

export const SUMMONERS_RIFT_MAP_ID = 11;
export const ARAM_MAP_ID = 12;
export const ARENA_MAP_ID = 30;

const ARAM_QUEUES = new Set([450]);
/**
 * ARAM: Mayhem under its normal rules. "Classic-ish" (2450) has other
 * augments and rules, so it stays ARAM.
 */
const MAYHEM_QUEUES = new Set([2400, 2401, 2403, 2405]);
const ARENA_QUEUES = new Set([1700, 1710]);
/** Draft pick, blind pick, Swiftplay, Quickplay. */
const NORMAL_QUEUES = new Set([400, 430, 480, 490]);

/** Name of the queue kind, as used in "Advice is off in <queue>". */
export const QUEUE_LABEL: Record<QueueKind, string> = {
    solo: "Ranked Solo/Duo",
    flex: "Ranked Flex",
    normal: "Normal",
    aram: "ARAM",
    mayhem: "ARAM: Mayhem",
    arena: "Arena",
    custom: "custom games",
    other: "this queue",
};

/**
 * Sorts a champion select into a queue kind. Draft Advice and Build Advice
 * are off for ARAM, Arena and custom games; Mayhem has its own view. Unknown queues get advice only on Summoner's Rift, or
 * when the map is not known yet.
 */
export function classifyQueue(
    queueId: number | undefined,
    mapId: number | undefined,
    isCustom: boolean,
): QueueClass {
    const off = (kind: QueueKind): QueueClass => ({
        kind,
        adviceEnabled: false,
    });
    const on = (kind: QueueKind): QueueClass => ({ kind, adviceEnabled: true });

    if (isCustom) return off("custom");
    if (queueId !== undefined && ARENA_QUEUES.has(queueId)) return off("arena");
    if (queueId !== undefined && ARAM_QUEUES.has(queueId)) return off("aram");
    if (queueId !== undefined && MAYHEM_QUEUES.has(queueId))
        return off("mayhem");
    if (mapId === ARENA_MAP_ID) return off("arena");
    if (mapId === ARAM_MAP_ID) return off("aram");
    if (queueId === 420) return on("solo");
    if (queueId === 440) return on("flex");
    if (queueId !== undefined && NORMAL_QUEUES.has(queueId))
        return on("normal");
    return {
        kind: "other",
        adviceEnabled: mapId === undefined || mapId === SUMMONERS_RIFT_MAP_ID,
    };
}
