import { QueryClient } from "@tanstack/solid-query";
import { Role } from "@lockin/core/src/models/Role";
import { CoachlessTierPreset } from "@lockin/core/src/coachless/types";
import {
    PrewarmLog,
    planPrewarm,
    recordPrewarm,
} from "@lockin/core/src/patch/prewarm";
import {
    isBuildWpaCached,
    patchQueryOptions,
    prefetchBuildWpa,
} from "../api/coachless-queries";
import { STORAGE_KEYS } from "../utils/storage-keys";

/** Pause between champions, to keep Coachless request volume low. */
export const PREWARM_DELAY_MS = 1500;

const LOG_KEY = STORAGE_KEYS.coachlessPrewarm;

function readLog(): PrewarmLog {
    try {
        return JSON.parse(localStorage.getItem(LOG_KEY) ?? "{}") as PrewarmLog;
    } catch {
        return {};
    }
}

function writeLog(log: PrewarmLog) {
    try {
        localStorage.setItem(LOG_KEY, JSON.stringify(log));
    } catch {
        // not persisted: the query cache still holds the data
    }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Fills the Coachless cache with unfiltered Build WPA for every Champion
 * Pool champion in the bottom role, one champion at a time with a pause in
 * between. Uses the same queries as the Builds view and the champion select
 * hover prefetch, so their later reads are cache hits. Returns the champion
 * keys it fetched.
 */
export async function prewarmPool(input: {
    queryClient: QueryClient;
    pool: string[];
    tier: CoachlessTierPreset;
    subscribed: boolean;
    /** Stops between champions when it returns true. */
    cancelled?: () => boolean;
}): Promise<string[]> {
    const fetched: string[] = [];
    const patch = await input.queryClient.fetchQuery(
        patchQueryOptions(input.subscribed),
    );
    if (!patch) return fetched;
    const wpaInput = (championKey: string) => ({
        championKey,
        role: Role.Bottom,
        // Free accounts can't filter by matchup; same key the panel starts with.
        matchupIds: [],
        tierPreset: input.tier,
    });
    const plan = planPrewarm({
        pool: input.pool,
        role: Role.Bottom,
        tier: input.tier,
        patch: patch.label,
        isCached: (key) =>
            isBuildWpaCached(input.queryClient, wpaInput(key), patch),
        log: readLog(),
    });
    for (const [i, key] of plan.entries()) {
        if (i > 0) await sleep(PREWARM_DELAY_MS);
        if (input.cancelled?.()) break;
        await prefetchBuildWpa(
            input.queryClient,
            wpaInput(key),
            input.subscribed,
        );
        // A failed fetch is not logged, so it is tried again next lobby.
        if (!isBuildWpaCached(input.queryClient, wpaInput(key), patch))
            continue;
        writeLog(
            recordPrewarm(readLog(), key, Role.Bottom, input.tier, patch.label),
        );
        fetched.push(key);
    }
    return fetched;
}
