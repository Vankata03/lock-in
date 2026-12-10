import { Team } from "../models/Team";

/** The fields of an LCU champion select action that the pick order needs. */
export type PickOrderAction = {
    actorCellId: number;
    championId: number;
    completed: boolean;
    isAllyAction: boolean;
    isInProgress: boolean;
    type: string;
};

/** The fields of an LCU champion select session that the pick order needs. */
export type PickOrderSession = {
    actions: PickOrderAction[][];
    localPlayerCellId: number;
    myTeam: { cellId: number }[];
    theirTeam: { cellId: number }[];
};

export type PickOrderPick = {
    /** Position in the whole draft, 1 to 10. */
    number: number;
    /** Position within the picking team, 1 to 5. */
    teamNumber: number;
    team: Team;
    /** Index of the picking player in `myTeam` or `theirTeam`. */
    slotIndex: number;
    /** Champion picked or hovered for this action; undefined when none. */
    championId: number | undefined;
    completed: boolean;
    isMe: boolean;
};

/** One pick turn. Picks in the same turn happen at the same time, like B2 and B3. */
export type PickOrderTurn = {
    team: Team;
    picks: PickOrderPick[];
    completed: boolean;
    inProgress: boolean;
};

export type PickOrder = {
    turns: PickOrderTurn[];
    /** The pick turn happening now, or undefined during planning, bans and after the last pick. */
    liveTurn: PickOrderTurn | undefined;
    /** The local player's pick, or undefined when they have no pick action (spectating, some custom games). */
    myPick: PickOrderPick | undefined;
    /** Picks still to be completed before the local player's pick. 0 while the local player is picking. */
    picksUntilMe: number;
    /** Enemy picks that come before the local player's pick in the draft order. */
    enemyPicksBeforeMe: number;
    /** True once the local player's pick turn has started or passed. */
    myTurnReached: boolean;
};

/**
 * Turns the LCU action list into the draft's pick order.
 *
 * Each action group in the LCU session is one turn. Ban groups are skipped.
 */
export function getPickOrder(session: PickOrderSession): PickOrder {
    const teamCounters = { ally: 0, opponent: 0 };
    let number = 0;

    const turns: PickOrderTurn[] = [];
    for (const group of session.actions) {
        const picks = group.filter((a) => a.type === "pick");
        if (picks.length === 0) continue;

        const turnPicks = picks.map((a): PickOrderPick => {
            const team: Team = a.isAllyAction ? "ally" : "opponent";
            const selections =
                team === "ally" ? session.myTeam : session.theirTeam;
            return {
                number: ++number,
                teamNumber: ++teamCounters[team],
                team,
                slotIndex: selections.findIndex(
                    (s) => s.cellId === a.actorCellId,
                ),
                championId: a.championId > 0 ? a.championId : undefined,
                completed: a.completed,
                isMe:
                    a.isAllyAction &&
                    a.actorCellId === session.localPlayerCellId,
            };
        });

        turns.push({
            team: turnPicks[0]!.team,
            picks: turnPicks,
            completed: picks.every((a) => a.completed),
            inProgress: picks.some((a) => a.isInProgress),
        });
    }

    const allPicks = turns.flatMap((t) => t.picks);
    const myPick = allPicks.find((p) => p.isMe);
    const myTurn = turns.find((t) => t.picks.some((p) => p.isMe));

    const before = myPick
        ? allPicks.filter((p) => p.number < myPick.number)
        : [];
    // Picks in the same turn as mine happen alongside it, so they don't count as "before".
    const beforeMyTurn = before.filter((p) => !myTurn?.picks.includes(p));

    return {
        turns,
        liveTurn: turns.find((t) => t.inProgress && !t.completed),
        myPick,
        picksUntilMe: beforeMyTurn.filter((p) => !p.completed).length,
        enemyPicksBeforeMe: beforeMyTurn.filter((p) => p.team === "opponent")
            .length,
        myTurnReached:
            myTurn !== undefined &&
            (myTurn.inProgress ||
                myTurn.completed ||
                beforeMyTurn.every((p) => p.completed)),
    };
}

export type FollowTarget = { team: Team; slotIndex: number };

/**
 * The pick slot the draft view should show while following a live draft.
 *
 * Before the first pick turn it is the local player's slot. During a pick turn
 * it is the slot being picked, preferring the local player's own slot when they
 * pick in that turn. Once the local player has locked in it is undefined, so
 * the view stops moving.
 */
export function getFollowTarget(order: PickOrder): FollowTarget | undefined {
    const me = order.myPick;
    if (!me || me.completed || me.slotIndex === -1) return undefined;

    const mine = { team: me.team, slotIndex: me.slotIndex };
    const live = order.liveTurn;
    if (!live) return mine;

    const pick =
        live.picks.find((p) => p.isMe) ?? live.picks.find((p) => !p.completed);
    if (!pick || pick.slotIndex === -1) return mine;
    return { team: pick.team, slotIndex: pick.slotIndex };
}
