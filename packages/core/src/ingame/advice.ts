// In-game Build Advice: the lock-in snapshot's item path checked against the
// live game. Recomputed only at Buy Moments; between them it stays as it is.
import type { LiveAllGameData } from "../client/live-client";
import type { Confidence, RankedWpa } from "../coachless/wpa";
import { ITEM_STAGES_IN_ORDER } from "../coachless/wpa";
import type { LockInSnapshot } from "../snapshot/lockin-snapshot";
import {
    BuyMoment,
    detectBuyMoments,
    enemyPlayers,
    findPlayer,
} from "./buy-moments";
import {
    ChampionBook,
    InGameEnemyFit,
    InGameFitLabel,
    enemyFitFromItems,
    itemFitLabels,
    teamFitLabels,
} from "./enemy-fit-items";
import { ItemBook, inventoryIds } from "./items";
import {
    NextPurchase,
    PathItemStatus,
    matchPath,
    nextPurchase,
} from "./next-purchase";
import { RuneDiff, compareRunes } from "./rune-check";

export type InGameContext = {
    /** Null when no snapshot was saved for this game. */
    snapshot: LockInSnapshot | null;
    book: ItemBook;
    champions: ChampionBook | null;
};

export type PathRow = {
    itemId: number;
    status: PathItemStatus;
    /** Coachless WPA in percentage points, unchanged. Null when not in the snapshot's data. */
    wpa: number | null;
    confidence: Confidence | null;
    labels: InGameFitLabel[];
};

export type InGameAdvice = {
    /** Game time the advice was computed at. */
    gameTime: number;
    /** The snapshot's item path, in its own order. */
    path: PathRow[];
    next: NextPurchase | null;
    fit: InGameEnemyFit;
    teamLabels: InGameFitLabel[];
    /** Null when either rune page is unknown; empty when they match. */
    runeDiffs: RuneDiff[] | null;
};

/** The item's WPA entry from the earliest build stage that has it. */
export function wpaForItem(
    itemId: number,
    snapshot: LockInSnapshot | null,
): RankedWpa | null {
    const items = snapshot?.buildWpa?.items;
    if (!items) return null;
    for (const stage of ITEM_STAGES_IN_ORDER) {
        const hit = items[stage]?.find((s) => s.id === itemId);
        if (hit) return hit;
    }
    return null;
}

export function computeAdvice(
    data: LiveAllGameData,
    ctx: InGameContext,
): InGameAdvice {
    const me = findPlayer(data);
    const items = me?.items ?? [];
    const gold = data.activePlayer?.currentGold ?? 0;
    const path = ctx.snapshot?.recommended.itemPath ?? [];

    const fit = enemyFitFromItems(
        enemyPlayers(data).map((p) => ({
            championName: p.championName,
            items: inventoryIds(p.items),
        })),
        ctx.book,
        ctx.champions,
    );

    const { status } = matchPath(path, inventoryIds(items), ctx.book);
    const rows: PathRow[] = path.map((itemId, i) => {
        const wpa = wpaForItem(itemId, ctx.snapshot);
        return {
            itemId,
            status: status[i]!,
            wpa: wpa?.wpa ?? null,
            confidence: wpa?.confidence ?? null,
            labels: itemFitLabels(itemId, ctx.book, fit),
        };
    });

    return {
        gameTime: data.gameData?.gameTime ?? 0,
        path: rows,
        next: nextPurchase(path, items, gold, ctx.book),
        fit,
        teamLabels: teamFitLabels(fit),
        // Runes the Player saved in champion select are their own choice.
        runeDiffs: ctx.snapshot?.runesSavedByPlayer
            ? null
            : compareRunes(
                  data.activePlayer?.fullRunes,
                  ctx.snapshot?.recommended.runePage,
              ),
    };
}

export type InGameState = {
    last: LiveAllGameData | null;
    advice: InGameAdvice | null;
    /** Reasons of the latest Buy Moment (one poll can have several). */
    lastMoments: BuyMoment[];
};

export const INITIAL_INGAME_STATE: InGameState = {
    last: null,
    advice: null,
    lastMoments: [],
};

/**
 * Feeds one poll. The first poll computes the advice; after that it is
 * recomputed only when the poll brings a Buy Moment.
 */
export function stepInGame(
    state: InGameState,
    data: LiveAllGameData,
    ctx: InGameContext,
): InGameState {
    if (!state.last || !state.advice)
        return {
            last: data,
            advice: computeAdvice(data, ctx),
            lastMoments: [],
        };

    const moments = detectBuyMoments(state.last, data, {
        nextPurchaseCost: state.advice.next?.remainingCost ?? null,
        book: ctx.book,
    });
    if (moments.length === 0) return { ...state, last: data };
    return {
        last: data,
        advice: computeAdvice(data, ctx),
        lastMoments: moments,
    };
}
