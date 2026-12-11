import { describe, expect, test } from "bun:test";
import {
    championTradeOffer,
    pickOrderSwapImpact,
    swapOffers,
    swapPickActions,
} from "./swap";
import { getPickOrder } from "../draft/pick-order";
import swapSession from "./fixtures/session-pick-order-swap.json";
import tradeSession from "./fixtures/session-trade-offer.json";

describe("pickOrderSwapImpact", () => {
    test("B2 to B4: later pick, more enemy picks known (fixture)", () => {
        const impact = pickOrderSwapImpact(swapSession, {
            cellId: 3,
            id: 31,
            state: "RECEIVED",
        });
        expect(impact).toEqual({
            swapId: 31,
            otherCellId: 3,
            otherSlotIndex: 3,
            before: { pickNumber: 4, teamPickNumber: 2, enemyPicksBefore: 2 },
            after: { pickNumber: 8, teamPickNumber: 4, enemyPicksBefore: 4 },
        });
    });

    test("swapping changes only the two pick turns", () => {
        const swapped = swapPickActions(swapSession, 3);
        const before = getPickOrder(swapSession);
        const after = getPickOrder({ ...swapSession, actions: swapped });
        expect(after.turns.length).toBe(before.turns.length);
        // Bans keep their actors.
        expect(swapped[0]!.map((a) => a.actorCellId)).toEqual(
            swapSession.actions[0]!.map((a) => a.actorCellId),
        );
        expect(after.myPick?.slotIndex).toBe(1);
    });

    test("swap with the first pick: fewer enemy picks known", () => {
        const impact = pickOrderSwapImpact(swapSession, {
            cellId: 0,
            id: 1,
            state: "RECEIVED",
        });
        expect(impact?.before.enemyPicksBefore).toBe(2);
        expect(impact?.after.enemyPicksBefore).toBe(0);
        expect(impact?.after.pickNumber).toBe(1);
    });

    test("only offers in state RECEIVED are reported", () => {
        const offers = swapOffers(swapSession);
        expect(offers.pickOrderSwaps.map((s) => s.swapId)).toEqual([31]);
        expect(offers.trades).toEqual([]);
    });
});

describe("championTradeOffer", () => {
    test("shows the champion the Player would get (fixture)", () => {
        expect(
            championTradeOffer(tradeSession, {
                cellId: 4,
                id: 41,
                state: "RECEIVED",
            }),
        ).toEqual({
            tradeId: 41,
            otherCellId: 4,
            otherSlotIndex: 4,
            getsChampionId: 412,
            givesChampionId: 222,
        });
        expect(swapOffers(tradeSession).trades.map((t) => t.tradeId)).toEqual([
            41,
        ]);
    });
});
