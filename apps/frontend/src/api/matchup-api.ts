import { invoke, isTauri } from "@tauri-apps/api/core";
import { Role } from "@lockin/core/src/models/Role";
import {
    OPGG_POSITION,
    OpggMatchup,
    opggChampionName,
    opggMatchupStoreName,
    parseOpggMatchup,
} from "@lockin/core/src/matchup/opgg";
import { readStore, writeStore } from "./local-store";

/** A cached matchup is asked for again after this long. */
const MATCHUP_TTL_MS = 7 * 24 * 60 * 60 * 1000;

type CachedMatchup = { fetchedAt: number; matchup: OpggMatchup };

/**
 * OP.GG's guide for `champion` against `opponent` (English display names) in
 * the same role. Null when OP.GG has none. Throws when OP.GG cannot be
 * reached and nothing is cached. Desktop only.
 */
export async function loadOpggMatchup(
    champion: string,
    opponent: string,
    role: Role,
): Promise<OpggMatchup | null> {
    if (!isTauri()) return null;
    const position = OPGG_POSITION[role];
    const name = opggMatchupStoreName(champion, opponent, position);
    const cached = await readStore<CachedMatchup>(name).catch(() => null);
    if (cached && Date.now() - cached.fetchedAt < MATCHUP_TTL_MS)
        return cached.matchup;
    try {
        const answer = (await invoke("opgg_matchup", {
            champion: opggChampionName(champion),
            opponent: opggChampionName(opponent),
            position,
        })) as string | null;
        const matchup = answer ? parseOpggMatchup(answer) : null;
        if (!matchup) return cached?.matchup ?? null;
        await writeStore(name, {
            fetchedAt: Date.now(),
            matchup,
        } satisfies CachedMatchup).catch(() => undefined);
        return matchup;
    } catch (e) {
        if (cached) return cached.matchup;
        throw e;
    }
}

/** Riot's own "playing against" tips; empty for newer champions. */
export async function fetchRiotTips(
    version: string,
    championId: string,
): Promise<string[]> {
    const res = await fetch(
        `https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/champion/${championId}.json`,
    );
    if (!res.ok) throw new Error(`Data Dragon returned ${res.status}`);
    const body = (await res.json()) as {
        data?: Record<string, { enemytips?: string[] }>;
    };
    return body.data?.[championId]?.enemytips ?? [];
}
