// What the overlay shows from the Live Client data: the Player's CS/min, KDA
// and gold/min, and gold in items per player and per team (the Tab panel).
// Everything here is visible on the in-game scoreboard; item prices come from
// Data Dragon.

import { ROLES } from "../models/Role";
import type { GoalMetric } from "../progress/progress";
import type {
    LiveAllGameData,
    LiveItem,
    LivePlayer,
    LiveTeam,
} from "../client/live-client";

/** Total item price by item id. */
export type ItemPrices = Record<number, number>;

/** One entry of Data Dragon's `item.json` `data`, only the field used here. */
export type DdragonItemPrice = { gold?: { total?: number } };

export function itemPricesFromDdragon(
    data: Record<string, DdragonItemPrice>,
): ItemPrices {
    const prices: ItemPrices = {};
    for (const [key, item] of Object.entries(data)) {
        const id = Number(key);
        if (Number.isFinite(id)) prices[id] = item.gold?.total ?? 0;
    }
    return prices;
}

/** Gold in a player's items: total price times stack count. */
export function itemGold(items: LiveItem[], prices: ItemPrices) {
    return items.reduce(
        (sum, item) =>
            sum + (prices[item.itemID] ?? 0) * Math.max(1, item.count),
        0,
    );
}

/** The Player's scoreboard row, matched by Riot id, then by summoner name. */
export function findSelf(game: LiveAllGameData) {
    const me = game.activePlayer;
    if (!me) return undefined;
    return (
        game.allPlayers.find((p) => me.riotId && p.riotId === me.riotId) ??
        game.allPlayers.find(
            (p) => me.summonerName && p.summonerName === me.summonerName,
        )
    );
}

/** Stats are not shown before this many seconds; rates are noise that early. */
export const MIN_STATS_SECONDS = 60;

export type SelfStats = {
    minutes: number;
    cs: number;
    csPerMin: number;
    kda: number;
    deaths: number;
    /**
     * (gold in items + current gold) per minute. The Live Client API gives no
     * total gold earned, so selling items and using consumables make this
     * lower than the real value.
     */
    goldPerMin: number;
    level: number;
    /** Kill participation in percent: (kills + assists) / team kills. */
    killParticipation: number;
    /** The enemy in the Player's position, when positions are known. */
    opponent?: { level: number; killParticipation: number };
};

/** Kill participation of a player in percent; 0 before the team has a kill. */
export function killParticipation(player: LivePlayer, players: LivePlayer[]) {
    const teamKills = players
        .filter((p) => p.team === player.team)
        .reduce((sum, p) => sum + p.scores.kills, 0);
    if (teamKills === 0) return 0;
    return (100 * (player.scores.kills + player.scores.assists)) / teamKills;
}

/** The enemy in the same position, or undefined when positions are unknown. */
export function laneOpponent(game: LiveAllGameData, self: LivePlayer) {
    if (!self.position) return undefined;
    return game.allPlayers.find(
        (p) => p.team !== self.team && p.position === self.position,
    );
}

export function selfStats(
    game: LiveAllGameData,
    prices: ItemPrices,
): SelfStats | undefined {
    const self = findSelf(game);
    const seconds = game.gameData?.gameTime ?? 0;
    if (!self || !game.activePlayer || seconds < MIN_STATS_SECONDS)
        return undefined;
    const minutes = seconds / 60;
    const { kills, deaths, assists, creepScore } = self.scores;
    const opponent = laneOpponent(game, self);
    return {
        minutes,
        cs: creepScore,
        csPerMin: creepScore / minutes,
        kda: (kills + assists) / Math.max(1, deaths),
        deaths,
        goldPerMin:
            (itemGold(self.items, prices) + game.activePlayer.currentGold) /
            minutes,
        level: self.level,
        killParticipation: killParticipation(self, game.allPlayers),
        opponent: opponent && {
            level: opponent.level,
            killParticipation: killParticipation(opponent, game.allPlayers),
        },
    };
}

const EARLY_CS_MINUTES = 10;

/**
 * The Focus Goal's value in the running game. Undefined when the Live Client
 * data does not hold it: gold earned, damage, vision and control wards show
 * the target only. CS at 10 minutes counts up until then.
 */
export function liveGoalValue(metric: GoalMetric, stats: SelfStats) {
    switch (metric) {
        case "deaths":
            return stats.deaths;
        case "csPerMin":
            return stats.csPerMin;
        case "killParticipation":
            return stats.killParticipation;
        case "earlyCs":
            return stats.minutes <= EARLY_CS_MINUTES ? stats.cs : undefined;
        default:
            return undefined;
    }
}

/** In `Role` order. */
const POSITION_ORDER = ["TOP", "JUNGLE", "MIDDLE", "BOTTOM", "UTILITY"];

/** The Live Client position as a Role; null when unknown. */
export function positionRole(position: string | undefined) {
    return ROLES.find((r) => POSITION_ORDER[r] === position) ?? null;
}

/**
 * A team's players in scoreboard order: by position when every player has a
 * known, distinct position, otherwise in Live Client order.
 */
function scoreboardOrder(players: LivePlayer[]) {
    const positions = players.map((p) => POSITION_ORDER.indexOf(p.position));
    const known =
        positions.every((i) => i >= 0) &&
        new Set(positions).size === positions.length;
    if (!known) return players;
    return [...players].sort(
        (a, b) =>
            POSITION_ORDER.indexOf(a.position) -
            POSITION_ORDER.indexOf(b.position),
    );
}

export type GoldRow = {
    allyChampion?: string;
    enemyChampion?: string;
    ally: number;
    enemy: number;
    /** ally − enemy */
    diff: number;
};

export type ItemGoldBoard = {
    /**
     * The Tab scoreboard is fixed by side, not by team: ORDER (blue side) on
     * the left, CHAOS (red side) on the right. True when the Player is ORDER.
     */
    allyOnLeft: boolean;
    ally: number;
    enemy: number;
    diff: number;
    rows: GoldRow[];
};

/**
 * Gold in items per team and row by row, from the Player's side. Rows pair
 * the n-th ally with the n-th enemy in scoreboard order.
 */
export function itemGoldBoard(
    game: LiveAllGameData,
    prices: ItemPrices,
): ItemGoldBoard | undefined {
    const self = findSelf(game);
    if (!self) return undefined;
    const allyTeam: LiveTeam = self.team;
    const allies = scoreboardOrder(
        game.allPlayers.filter((p) => p.team === allyTeam),
    );
    const enemies = scoreboardOrder(
        game.allPlayers.filter((p) => p.team !== allyTeam),
    );
    const rows: GoldRow[] = [];
    for (let i = 0; i < Math.max(allies.length, enemies.length); i++) {
        const a = allies[i];
        const e = enemies[i];
        const ally = a ? itemGold(a.items, prices) : 0;
        const enemy = e ? itemGold(e.items, prices) : 0;
        rows.push({
            allyChampion: a?.championName,
            enemyChampion: e?.championName,
            ally,
            enemy,
            diff: ally - enemy,
        });
    }
    const ally = rows.reduce((s, r) => s + r.ally, 0);
    const enemy = rows.reduce((s, r) => s + r.enemy, 0);
    return {
        allyOnLeft: allyTeam === "ORDER",
        ally,
        enemy,
        diff: ally - enemy,
        rows,
    };
}
