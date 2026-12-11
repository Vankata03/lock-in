import { createMemo, createSignal } from "solid-js";
import {
    GameRecord,
    mergeGameRecords,
} from "@draftgap/core/src/pool-comfort/game-record";
import {
    PoolComfort,
    computePoolComfort,
} from "@draftgap/core/src/pool-comfort/comfort";
import { Role } from "@draftgap/core/src/models/Role";
import { getStats } from "@draftgap/core/src/draft/utils";
import { useDataset } from "../contexts/DatasetContext";

/*
 * Pool Comfort state shared by `PoolComfortSync` (fills it from the local
 * game store and the client) and the draft table (reads it). Module-level so
 * no provider has to be mounted around the app.
 */

const [records, setRecords] = createSignal<GameRecord[]>([]);
const [masteryPoints, setMasteryPoints] = createSignal<Map<number, number>>(
    new Map(),
);

export { records as storedGameRecords, setMasteryPoints };

export function addGameRecords(incoming: GameRecord[]) {
    if (incoming.length === 0) return;
    setRecords((existing) => mergeGameRecords(existing, incoming).merged);
}

/** True once at least one game of the Player is stored. */
export const hasStoredGames = () => records().length > 0;

/**
 * Population win rate for the champion in the role, from the same DraftGap
 * data the draft table rates champions with: the current patch when it has a
 * decent sample, the 30-day dataset otherwise.
 */
const MIN_POPULATION_GAMES = 1000;

/**
 * Pool Comfort lookup for a component. Results are cached until the stored
 * games, mastery or dataset change. Undefined when no game is stored at all,
 * null when the champion has no counted game in the role.
 */
export function createPoolComfortLookup() {
    const { dataset, dataset30Days } = useDataset();
    const cache = createMemo(() => {
        records();
        masteryPoints();
        dataset();
        dataset30Days();
        return new Map<string, PoolComfort | null>();
    });

    // Called from tracked scopes (table cells, sort); reads stay reactive.
    /* eslint-disable solid/reactivity */
    return (
        championKey: string,
        role: Role,
    ): PoolComfort | null | undefined => {
        if (!hasStoredGames()) return undefined;
        const key = `${championKey}:${role}`;
        const map = cache();
        if (map.has(key)) return map.get(key)!;

        const championId = Number(championKey);
        let stats = { wins: 0, games: 0 };
        const current = dataset();
        if (current) stats = getStats(current, championKey, role);
        const full = dataset30Days();
        if (stats.games < MIN_POPULATION_GAMES && full)
            stats = getStats(full, championKey, role);

        const comfort = Number.isFinite(championId)
            ? computePoolComfort({
                  records: records(),
                  championId,
                  role,
                  populationWinRate:
                      stats.games > 0 ? stats.wins / stats.games : 0.5,
                  masteryPoints: masteryPoints().get(championId),
              })
            : null;
        map.set(key, comfort);
        return comfort;
    };
    /* eslint-enable solid/reactivity */
}
