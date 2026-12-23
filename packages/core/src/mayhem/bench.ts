// Bench Advice: how the champions the Player can take compare by win rate.

import type { RankedChampion } from "./stats";

export type BenchSession = {
    localPlayerCellId: number;
    myTeam: readonly { cellId: number; championId: number }[];
    benchEnabled?: boolean;
    /** What the client sends (seen in recordings, December 2026). */
    benchChampions?: readonly { championId: number }[];
    /** Older clients. */
    benchChampionIds?: readonly number[];
};

export type BenchOption = {
    championId: number;
    source: "own" | "card" | "bench";
    /** Undefined when the dataset lacks the champion. */
    stats: RankedChampion | undefined;
    /** Win rate minus the own champion's; undefined without both. */
    gain: number | undefined;
};

export function benchChampionIds(session: BenchSession): number[] {
    return (
        session.benchChampions?.map((c) => c.championId) ??
        session.benchChampionIds ??
        []
    ).filter((id) => id > 0);
}

export function ownChampionId(session: BenchSession): number | undefined {
    const id = session.myTeam.find(
        (p) => p.cellId === session.localPlayerCellId,
    )?.championId;
    return id && id > 0 ? id : undefined;
}

/**
 * The Player's champion, the bench, and the champion cards still to choose
 * from; highest win rate first, unknown champions last.
 */
export function benchOptions(
    session: BenchSession,
    cards: readonly number[],
    stats: { champions: Record<string, RankedChampion> } | undefined,
): BenchOption[] {
    const own = ownChampionId(session);
    const sources = new Map<number, BenchOption["source"]>();
    if (own !== undefined) sources.set(own, "own");
    // Once a champion is taken, the other cards are on the bench or gone.
    else for (const id of cards) if (id > 0) sources.set(id, "card");
    for (const id of benchChampionIds(session))
        if (!sources.has(id)) sources.set(id, "bench");

    const of = (id: number) => stats?.champions[String(id)];
    const base = own === undefined ? undefined : of(own)?.winRate;
    return [...sources]
        .map(([championId, source]) => {
            const s = of(championId);
            return {
                championId,
                source,
                stats: s,
                gain:
                    source !== "own" && s && base !== undefined
                        ? s.winRate - base
                        : undefined,
            };
        })
        .sort((a, b) => (b.stats?.winRate ?? -1) - (a.stats?.winRate ?? -1));
}
