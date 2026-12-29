import { gameItemId } from "../coachless/items";
import type { BuildWpa, Confidence, RankedWpa } from "../coachless/wpa";
import { type ItemBook, isBigItem } from "../overlay/items";
import { isExcluded } from "../overlay/next-items";
import { type DecisionRecord, plannedItems } from "./decision-record";

/*
 * The post-game card: what the Player built next to what WPA rated best. WPA
 * is an average over many games, so a cost here says what a choice costs on
 * average. It never says why this game was won or lost.
 */

const FLASH = 4;

const SLOT_STAGES = ["first", "second", "third", "late"] as const;

export type RatedOption = { id: number; wpa: number; confidence: Confidence };

export type ReviewedItem = {
    id: number;
    /** 1 for the first finished item. */
    slot: number;
    /** Seconds since the game started. */
    time: number;
    /** Part of the recommended build, in any slot. */
    recommended: boolean;
    /** Null when Coachless has no number for this item in this slot. */
    rated: RatedOption | null;
    /** The best reliable item that could be bought in this slot. */
    best: RatedOption | null;
    /** Average WPA points below `best`, never negative. Null without data. */
    cost: number | null;
    /** Confidence of what is shown: the weaker of the two when compared. */
    confidence: Confidence | null;
};

export type ReviewedSwap = {
    kind: "spell" | "keystone";
    recommended: { id: number; wpa: number | null };
    actual: { id: number; wpa: number | null };
};

export type GameReview = {
    /** Recommended big items, in build order, and whether each was built. */
    recommended: { id: number; built: boolean }[];
    /** Big items at the end of the game, for games without an item order. */
    built: number[];
    /**
     * - rated: `items` holds the order and the costs
     * - unordered: several items appeared at once, so no costs
     * - missing: the overlay recorded nothing
     */
    order: "rated" | "unordered" | "missing";
    items: ReviewedItem[];
    /** Summoner spells and keystone that differ from the recommendation. */
    swaps: ReviewedSwap[];
};

const option = (id: number, stat: RankedWpa): RatedOption => ({
    id,
    wpa: stat.wpa,
    confidence: stat.confidence,
});

const CONFIDENCE_ORDER: Confidence[] = ["low", "medium", "high"];
const weaker = (a: Confidence, b: Confidence = a) =>
    CONFIDENCE_ORDER.find((c) => c === a || c === b)!;

const byGameId = (stats: RankedWpa[] | undefined) =>
    new Map((stats ?? []).map((s) => [gameItemId(s.id), s]));

function reviewItems(
    record: DecisionRecord,
    wpa: BuildWpa | undefined,
    planned: Set<number>,
    book: ItemBook,
): ReviewedItem[] {
    const finished = record.itemOrder?.items ?? [];
    return finished.map(({ id, time }, i) => {
        const before = finished.slice(0, i).map((item) => item.id);
        const stage = SLOT_STAGES[Math.min(i, SLOT_STAGES.length - 1)]!;
        const stats = byGameId(wpa?.items[stage]);
        const own = stats.get(id);
        const top = [...stats]
            .filter(
                ([other, s]) =>
                    s.confidence !== "low" &&
                    book[other] !== undefined &&
                    isBigItem(other, book) &&
                    !before.includes(other) &&
                    !isExcluded(other, before, book),
            )
            .sort(([, a], [, b]) => b.wpa - a.wpa)[0];
        const best = top ? option(top[0], top[1]) : null;
        return {
            id,
            slot: i + 1,
            time,
            recommended: planned.has(id),
            rated: own ? option(id, own) : null,
            best,
            cost: own && best ? Math.max(0, best.wpa - own.wpa) : null,
            confidence: own ? weaker(own.confidence, best?.confidence) : null,
        };
    });
}

function reviewSwaps(
    { recommended, actual }: DecisionRecord,
    wpa: BuildWpa | undefined,
): ReviewedSwap[] {
    const swaps: ReviewedSwap[] = [];
    const rate = (stats: RankedWpa[] | undefined, id: number) => ({
        id,
        wpa: stats?.find((s) => s.id === id)?.wpa ?? null,
    });

    const wanted = recommended?.spells;
    const taken = actual?.spells;
    if (wanted && taken) {
        const missed = wanted.filter((id) => !taken.includes(id));
        const extra = taken.filter((id) => !wanted.includes(id));
        // Both without Flash first, so a pair lines up with its counterpart.
        const flashLast = (a: number, b: number) =>
            Number(a === FLASH) - Number(b === FLASH);
        missed.sort(flashLast);
        extra.sort(flashLast);
        missed.forEach((id, i) =>
            swaps.push({
                kind: "spell",
                recommended: rate(wpa?.summonerSpells, id),
                actual: rate(wpa?.summonerSpells, extra[i]!),
            }),
        );
    }

    const keystone = recommended?.runePage?.keystone;
    const own = actual?.runePage?.keystone;
    if (keystone && own && keystone !== own)
        swaps.push({
            kind: "keystone",
            recommended: rate(wpa?.keystones, keystone),
            actual: rate(wpa?.keystones, own),
        });
    return swaps;
}

/**
 * The review of one logged game. `wpa` comes from its lock-in snapshot. Null
 * when the record holds no recommendation or no actual build.
 */
export function reviewGame(
    record: DecisionRecord,
    wpa: BuildWpa | undefined,
    book: ItemBook,
): GameReview | null {
    const { recommended, actual, comparison, itemOrder } = record;
    if (!recommended || !actual || !comparison) return null;
    const big = (id: number) => isBigItem(id, book);
    const path = plannedItems(recommended.itemPath, actual.items, book);
    const missed = new Set(comparison.recommendedNotBuilt);
    const ordered = !!itemOrder?.items.length;
    return {
        recommended: path.map((id) => ({ id, built: !missed.has(id) })),
        built: [...new Set(actual.items)].filter(big),
        order: !ordered
            ? "missing"
            : itemOrder!.complete
              ? "rated"
              : "unordered",
        items:
            ordered && itemOrder!.complete
                ? reviewItems(record, wpa, new Set(path), book)
                : [],
        swaps: reviewSwaps(record, wpa),
    };
}
