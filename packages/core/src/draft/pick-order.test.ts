import { describe, expect, test } from "bun:test";
import {
    getFollowTarget,
    getPickOrder,
    PickOrderAction,
    PickOrderSession,
} from "./pick-order";

// Ally cells 0-4, enemy cells 5-9. Standard ranked order: B1, R1 R2, B2 B3, R3, (bans), R4, B4 B5, R5.
const ban = (cell: number, ally: boolean): PickOrderAction => ({
    actorCellId: cell,
    championId: 0,
    completed: true,
    isAllyAction: ally,
    isInProgress: false,
    type: "ban",
});
const pick = (
    cell: number,
    ally: boolean,
    state: Partial<PickOrderAction> = {},
): PickOrderAction => ({
    actorCellId: cell,
    championId: 0,
    completed: false,
    isAllyAction: ally,
    isInProgress: false,
    type: "pick",
    ...state,
});

const done = (championId: number) => ({ completed: true, championId });
const active = { isInProgress: true };

const session = (
    actions: PickOrderAction[][],
    localPlayerCellId = 1,
): PickOrderSession => ({
    actions,
    localPlayerCellId,
    myTeam: [0, 1, 2, 3, 4].map((cellId) => ({ cellId })),
    theirTeam: [5, 6, 7, 8, 9].map((cellId) => ({ cellId })),
});

const draft = (
    s: Record<number, Partial<PickOrderAction>> = {},
): PickOrderAction[][] => [
    [ban(0, true), ban(1, true), ban(5, false), ban(6, false)],
    [pick(0, true, s[0])],
    [pick(5, false, s[5]), pick(6, false, s[6])],
    [pick(1, true, s[1]), pick(2, true, s[2])],
    [pick(7, false, s[7])],
    [pick(8, false, s[8])],
    [pick(3, true, s[3]), pick(4, true, s[4])],
    [pick(9, false, s[9])],
];

describe("getPickOrder", () => {
    test("skips ban groups and numbers picks in draft order", () => {
        const order = getPickOrder(session(draft()));
        expect(order.turns).toHaveLength(7);
        expect(
            order.turns.flatMap((t) => t.picks.map((p) => p.number)),
        ).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
        expect(order.turns[2]!.picks.map((p) => p.teamNumber)).toEqual([2, 3]);
    });

    test("finds the local player as second ally pick", () => {
        const order = getPickOrder(session(draft()));
        expect(order.myPick).toMatchObject({
            number: 4,
            teamNumber: 2,
            team: "ally",
            slotIndex: 1,
        });
        expect(order.enemyPicksBeforeMe).toBe(2);
        expect(order.picksUntilMe).toBe(3);
        expect(order.myTurnReached).toBe(false);
    });

    test("counts down as earlier picks lock in", () => {
        const order = getPickOrder(
            session(draft({ 0: done(51), 5: done(222), 6: active })),
        );
        expect(order.picksUntilMe).toBe(1);
        expect(order.myTurnReached).toBe(false);
    });

    test("reaches the local player's turn once both enemy picks lock", () => {
        const order = getPickOrder(
            session(
                draft({
                    0: done(51),
                    5: done(222),
                    6: done(412),
                    1: active,
                    2: active,
                }),
            ),
        );
        expect(order.picksUntilMe).toBe(0);
        expect(order.myTurnReached).toBe(true);
        // A teammate picking in the same turn doesn't count as "before me".
        expect(order.turns[2]!.inProgress).toBe(true);
    });

    test("reports a hovered champion on an incomplete pick", () => {
        const order = getPickOrder(session(draft({ 1: { championId: 202 } })));
        expect(order.myPick?.championId).toBe(202);
        expect(order.myPick?.completed).toBe(false);
    });

    test("has no pick for a spectator", () => {
        const order = getPickOrder(session(draft(), 42));
        expect(order.myPick).toBeUndefined();
        expect(order.myTurnReached).toBe(false);
        expect(order.picksUntilMe).toBe(0);
    });
});

describe("getFollowTarget", () => {
    const target = (s: Record<number, Partial<PickOrderAction>> = {}, me = 1) =>
        getFollowTarget(getPickOrder(session(draft(s), me)));

    test("shows the player's own slot before picks start", () => {
        expect(target()).toEqual({ team: "ally", slotIndex: 1 });
    });

    test("follows an ally picking before the player", () => {
        expect(target({ 0: active })).toEqual({ team: "ally", slotIndex: 0 });
    });

    test("follows the next empty enemy slot during an enemy turn", () => {
        expect(target({ 0: done(51), 5: active, 6: active })).toEqual({
            team: "opponent",
            slotIndex: 0,
        });
        expect(target({ 0: done(51), 5: done(222), 6: active })).toEqual({
            team: "opponent",
            slotIndex: 1,
        });
    });

    test("prefers the player's own slot in a shared turn", () => {
        const s = {
            0: done(51),
            5: done(222),
            6: done(412),
            1: active,
            2: active,
        };
        expect(target(s, 2)).toEqual({ team: "ally", slotIndex: 2 });
        expect(target(s, 1)).toEqual({ team: "ally", slotIndex: 1 });
    });

    test("stops following once the player has locked in", () => {
        const s = {
            0: done(51),
            5: done(222),
            6: done(412),
            1: done(202),
            2: done(22),
            7: active,
        };
        expect(target(s)).toBeUndefined();
    });

    test("stops following for a spectator", () => {
        expect(target({ 0: active }, 42)).toBeUndefined();
    });
});
