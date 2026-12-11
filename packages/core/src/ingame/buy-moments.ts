// Buy Moment detection from two consecutive Live Client polls. Uses only
// scoreboard data and the Player's own gold: the Player's own death, own
// gold, own inventory, and enemy items. Never timers of any kind.
import type { LiveAllGameData, LivePlayer } from "../client/live-client";
import { ItemBook, inventoryIds, isCompletedItem, poolOf } from "./items";

export type BuyMomentReason =
    /** The Player died (`isDead` went from false to true). */
    | "death"
    /** The Player's gold reached the price of the next purchase. */
    | "gold"
    /** The Player's inventory changed while gold dropped: they are in base. */
    | "purchase"
    /** An enemy finished an item. */
    | "enemyItem";

export type BuyMoment = {
    reason: BuyMomentReason;
    /** Seconds since the game started. */
    gameTime: number;
    /** `enemyItem`: the finished item; `purchase`: the first new item. */
    itemId?: number;
    /** `enemyItem`: the enemy's champion name as the Live Client gives it. */
    championName?: string;
    /** `gold`: the price that was reached. */
    gold?: number;
};

/** The Player's scoreboard row (matched by Riot ID, then summoner name). */
export function findPlayer(data: LiveAllGameData): LivePlayer | null {
    const me = data.activePlayer;
    if (!me) return null;
    return (
        data.allPlayers.find((p) => me.riotId && p.riotId === me.riotId) ??
        data.allPlayers.find(
            (p) => me.summonerName && p.summonerName === me.summonerName,
        ) ??
        null
    );
}

/** Scoreboard rows of the team the Player is not on. */
export function enemyPlayers(data: LiveAllGameData): LivePlayer[] {
    const me = findPlayer(data);
    if (!me) return [];
    return data.allPlayers.filter((p) => p.team !== me.team);
}

/** Ids in `after` that were not in `before`, counting duplicates. */
function addedItems(before: number[], after: number[]) {
    const pool = poolOf(before);
    const added: number[] = [];
    for (const id of after) {
        const n = pool.get(id) ?? 0;
        if (n > 0) pool.set(id, n - 1);
        else added.push(id);
    }
    return added;
}

const playerKey = (p: LivePlayer) =>
    p.riotId || p.summonerName || p.championName;

export function detectBuyMoments(
    prev: LiveAllGameData,
    curr: LiveAllGameData,
    opts: {
        /** Remaining cost of the next purchase, as last computed. */
        nextPurchaseCost: number | null;
        book: ItemBook;
    },
): BuyMoment[] {
    const gameTime = curr.gameData?.gameTime ?? 0;
    const moments: BuyMoment[] = [];

    const before = findPlayer(prev);
    const now = findPlayer(curr);
    if (before && now) {
        if (!before.isDead && now.isDead)
            moments.push({ reason: "death", gameTime });

        const added = addedItems(
            inventoryIds(before.items),
            inventoryIds(now.items),
        );
        const prevGold = prev.activePlayer?.currentGold ?? 0;
        const gold = curr.activePlayer?.currentGold ?? 0;
        if (added.length > 0 && gold < prevGold)
            moments.push({ reason: "purchase", gameTime, itemId: added[0] });

        const cost = opts.nextPurchaseCost;
        if (cost !== null && cost > 0 && prevGold < cost && gold >= cost)
            moments.push({ reason: "gold", gameTime, gold: cost });
    }

    const prevEnemies = new Map(
        enemyPlayers(prev).map((p) => [playerKey(p), p]),
    );
    for (const enemy of enemyPlayers(curr)) {
        const previous = prevEnemies.get(playerKey(enemy));
        if (!previous) continue;
        const added = addedItems(
            inventoryIds(previous.items),
            inventoryIds(enemy.items),
        );
        for (const id of added) {
            if (!isCompletedItem(opts.book[id])) continue;
            moments.push({
                reason: "enemyItem",
                gameTime,
                itemId: id,
                championName: enemy.championName,
            });
        }
    }

    return moments;
}
