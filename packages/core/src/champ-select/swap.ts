import {
    getPickOrder,
    PickOrderAction,
    PickOrderSession,
} from "../draft/pick-order";

/**
 * A swap or trade contract of the LCU champion select session (`trades`,
 * `pickOrderSwaps`). `cellId` is the other player's cell.
 */
export type SwapContract = {
    cellId: number;
    id: number;
    state: string;
};

export type SwapSession = Omit<PickOrderSession, "myTeam"> & {
    myTeam: { cellId: number; championId: number }[];
    trades?: SwapContract[];
    pickOrderSwaps?: SwapContract[];
};

export type PickPosition = {
    /** Position in the whole draft, 1 to 10. */
    pickNumber: number;
    /** Position within the Player's team, 1 to 5. */
    teamPickNumber: number;
    /** Enemy picks known before the Player picks. */
    enemyPicksBefore: number;
};

export type PickOrderSwapImpact = {
    swapId: number;
    otherCellId: number;
    /** Index of the other player in `myTeam`; -1 when not found. */
    otherSlotIndex: number;
    before: PickPosition;
    after: PickPosition;
};

export type ChampionTradeOffer = {
    tradeId: number;
    otherCellId: number;
    otherSlotIndex: number;
    /** The champion the Player gets by accepting; undefined when unknown. */
    getsChampionId: number | undefined;
    /** The Player's current champion, given away. */
    givesChampionId: number | undefined;
};

/** Offers made to the Player that wait for an answer. */
export const received = (contracts: SwapContract[] | undefined) =>
    (contracts ?? []).filter((c) => c.state === "RECEIVED");

function position(session: PickOrderSession): PickPosition | undefined {
    const order = getPickOrder(session);
    if (!order.myPick) return undefined;
    return {
        pickNumber: order.myPick.number,
        teamPickNumber: order.myPick.teamNumber,
        enemyPicksBefore: order.enemyPicksBeforeMe,
    };
}

/** The session's pick actions with the Player's and the other player's pick turns exchanged. */
export function swapPickActions(
    session: PickOrderSession,
    otherCellId: number,
): PickOrderAction[][] {
    const me = session.localPlayerCellId;
    return session.actions.map((group) =>
        group.map((a) => {
            if (a.type !== "pick") return a;
            if (a.actorCellId === me) return { ...a, actorCellId: otherCellId };
            if (a.actorCellId === otherCellId) return { ...a, actorCellId: me };
            return a;
        }),
    );
}

/**
 * What accepting a pick order swap changes for the Player: the pick position
 * before and after, and how many enemy picks are known before it. Only
 * reports; it never answers the offer.
 */
export function pickOrderSwapImpact(
    session: SwapSession,
    swap: SwapContract,
): PickOrderSwapImpact | undefined {
    const before = position(session);
    const after = position({
        ...session,
        actions: swapPickActions(session, swap.cellId),
    });
    if (!before || !after) return undefined;
    return {
        swapId: swap.id,
        otherCellId: swap.cellId,
        otherSlotIndex: session.myTeam.findIndex(
            (p) => p.cellId === swap.cellId,
        ),
        before,
        after,
    };
}

/** The champion the Player would get from a champion trade offer. */
export function championTradeOffer(
    session: SwapSession,
    trade: SwapContract,
): ChampionTradeOffer {
    const otherSlotIndex = session.myTeam.findIndex(
        (p) => p.cellId === trade.cellId,
    );
    const mine = session.myTeam.find(
        (p) => p.cellId === session.localPlayerCellId,
    );
    const champion = (id: number | undefined) =>
        id !== undefined && id > 0 ? id : undefined;
    return {
        tradeId: trade.id,
        otherCellId: trade.cellId,
        otherSlotIndex,
        getsChampionId: champion(session.myTeam[otherSlotIndex]?.championId),
        givesChampionId: champion(mine?.championId),
    };
}

/** Every pending pick order swap and champion trade offered to the Player. */
export function swapOffers(session: SwapSession) {
    return {
        pickOrderSwaps: received(session.pickOrderSwaps)
            .map((s) => pickOrderSwapImpact(session, s))
            .filter((s): s is PickOrderSwapImpact => s !== undefined),
        trades: received(session.trades).map((t) =>
            championTradeOffer(session, t),
        ),
    };
}
