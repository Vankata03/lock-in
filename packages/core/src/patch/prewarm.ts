/*
 * Which Champion Pool champions to pre-warm in the Coachless cache while the
 * Player waits in a lobby queued as ADC. At most one fetch per patch per
 * champion: a champion is skipped when its data is already cached for this
 * patch, or when it was already pre-warmed for this patch (even if the
 * cache was cleared since).
 */

/** Lobby position preferences that mean the Player is queued as ADC. */
export const ADC_POSITION = "BOTTOM";

export function queuedAsAdc(
    member:
        | {
              firstPositionPreference?: string | null;
              secondPositionPreference?: string | null;
          }
        | null
        | undefined,
): boolean {
    if (!member) return false;
    return [
        member.firstPositionPreference,
        member.secondPositionPreference,
    ].some((p) => p?.toUpperCase() === ADC_POSITION);
}

/** `${championKey}:${role}:${tier}` → patch label it was pre-warmed for. */
export type PrewarmLog = Record<string, string>;

export function prewarmEntryKey(
    championKey: string,
    role: number,
    tier: string,
) {
    return `${championKey}:${role}:${tier}`;
}

export function planPrewarm(input: {
    /** Champion Pool champion keys for the role, in pool order. */
    pool: string[];
    role: number;
    tier: string;
    /** Coachless data patch label the cache would be filled for. */
    patch: string;
    /** True when the champion's unfiltered Build WPA is already in the cache. */
    isCached: (championKey: string) => boolean;
    log: PrewarmLog;
}): string[] {
    const seen = new Set<string>();
    return input.pool.filter((key) => {
        if (!key || seen.has(key)) return false;
        seen.add(key);
        if (
            input.log[prewarmEntryKey(key, input.role, input.tier)] ===
            input.patch
        )
            return false;
        return !input.isCached(key);
    });
}

/** The log after `championKey` was pre-warmed; old entries for other patches are dropped. */
export function recordPrewarm(
    log: PrewarmLog,
    championKey: string,
    role: number,
    tier: string,
    patch: string,
): PrewarmLog {
    const next: PrewarmLog = {};
    for (const [k, v] of Object.entries(log)) if (v === patch) next[k] = v;
    next[prewarmEntryKey(championKey, role, tier)] = patch;
    return next;
}
