/** The action fields ban de-duplication needs. */
export type BanAction = {
    actorCellId: number;
    championId: number;
    completed: boolean;
    isAllyAction: boolean;
    isInProgress: boolean;
    type: string;
};

export type BanSession = {
    actions: BanAction[][];
    localPlayerCellId: number;
};

/**
 * Champion keys a teammate is hovering to ban right now: ally ban actions in
 * progress, with a champion, by someone other than the Player.
 */
export function teammateBanHovers(session: BanSession): Set<string> {
    const keys = new Set<string>();
    for (const a of session.actions.flat()) {
        if (
            a.type === "ban" &&
            a.isAllyAction &&
            a.isInProgress &&
            !a.completed &&
            a.championId > 0 &&
            a.actorCellId !== session.localPlayerCellId
        ) {
            keys.add(String(a.championId));
        }
    }
    return keys;
}

/** Champion keys already banned (completed ban actions of either team). */
export function completedBans(session: BanSession): Set<string> {
    const keys = new Set<string>();
    for (const a of session.actions.flat()) {
        if (a.type === "ban" && a.completed && a.championId > 0) {
            keys.add(String(a.championId));
        }
    }
    return keys;
}

/**
 * Ban suggestions without banned champions, each marked when a teammate is
 * already banning it. Marked suggestions move below the others; the order
 * within each group is kept.
 */
export function dedupeBanSuggestions<T extends { championKey: string }>(
    suggestions: T[],
    teammateBanning: Set<string>,
    banned: Set<string> = new Set(),
): (T & { teammateBanning: boolean })[] {
    const marked = suggestions
        .filter((s) => !banned.has(s.championKey))
        .map((s) => ({
            ...s,
            teammateBanning: teammateBanning.has(s.championKey),
        }));
    return [
        ...marked.filter((s) => !s.teammateBanning),
        ...marked.filter((s) => s.teammateBanning),
    ];
}
