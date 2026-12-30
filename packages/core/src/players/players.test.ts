import { describe, expect, test } from "bun:test";
import { Role } from "../models/Role";
import {
    SeenPlayersInput,
    playerGames,
    playerInSlot,
    rankFrom,
    seenPlayers,
    winLoss,
    winRateOf,
} from "./players";

const NO_ID = "00000000-0000-0000-0000-000000000000";

const base: SeenPlayersInput = {
    phase: undefined,
    ownPuuid: "me",
    champSelect: undefined,
    gameflow: undefined,
};

const cell = (cellId: number, nameVisibilityType: string, puuid: string) => ({
    cellId,
    championId: cellId + 1,
    assignedPosition: "bottom",
    nameVisibilityType,
    puuid,
});

const teams = {
    teamOne: [
        { puuid: "e1", championId: 1, selectedPosition: "UTILITY" },
        { puuid: "e2", championId: 2, selectedPosition: "TOP" },
    ],
    teamTwo: [{ puuid: "me", championId: 3, selectedPosition: "BOTTOM" }],
};

describe("seenPlayers", () => {
    test("keeps no id of a player the client hides in champion select", () => {
        const seen = seenPlayers({
            ...base,
            phase: "ChampSelect",
            champSelect: {
                localPlayerCellId: 0,
                myTeam: [
                    cell(0, "UNHIDDEN", "me"),
                    cell(1, "HIDDEN", "leaked"),
                    cell(2, "VISIBLE", "friend"),
                    cell(3, "VISIBLE", NO_ID),
                ],
                theirTeam: [cell(5, "HIDDEN", "")],
            },
            // The client lists ids here during champion select.
            gameflow: { phase: "ChampSelect", gameData: teams },
        })!;
        expect(seen.stage).toBe("champselect");
        expect(seen.ally.map((p) => p.puuid)).toEqual([
            "me",
            null,
            "friend",
            null,
        ]);
        expect(seen.ally[0]!.isMe).toBe(true);
        expect(seen.opponent.map((p) => p.puuid)).toEqual([null]);
    });

    test("waits for the game session of the new game", () => {
        const gameflow = { phase: "ChampSelect", gameData: teams };
        expect(
            seenPlayers({ ...base, phase: "ChampSelect", gameflow }),
        ).toBeNull();
        expect(
            seenPlayers({ ...base, phase: "GameStart", gameflow }),
        ).toBeNull();
    });

    test("puts the Player's team first and sorts by role in game", () => {
        const seen = seenPlayers({
            ...base,
            phase: "InProgress",
            gameflow: { phase: "InProgress", gameData: teams },
        })!;
        expect(seen.stage).toBe("game");
        expect(seen.ally.map((p) => p.puuid)).toEqual(["me"]);
        expect(seen.opponent.map((p) => p.role)).toEqual([
            Role.Top,
            Role.Support,
        ]);
    });

    test("finds the player of a slot by champion once the game runs", () => {
        const seen = seenPlayers({
            ...base,
            phase: "InProgress",
            gameflow: { phase: "InProgress", gameData: teams },
        });
        expect(playerInSlot(seen, "opponent", 4, "1")?.puuid).toBe("e1");
        expect(playerInSlot(seen, "opponent", 0, undefined)).toBeUndefined();
    });
});

describe("rankFrom", () => {
    const stats = {
        queueMap: {
            RANKED_SOLO_5x5: { tier: "NONE", division: "NA" },
            RANKED_FLEX_SR: {
                tier: "MASTER",
                division: "NA",
                leaguePoints: 40,
                wins: 20,
                losses: 0,
            },
        },
    };

    test("falls back to the other queue and never reads 0 losses as 100%", () => {
        expect(rankFrom(stats, "solo")).toEqual({
            queue: "flex",
            tier: "master",
            name: "Master",
            leaguePoints: 40,
            wins: 20,
            losses: null,
        });
    });

    test("names the division; null when unranked", () => {
        const solo = { tier: "PLATINUM", division: "II", wins: 3, losses: 1 };
        expect(
            rankFrom({ queueMap: { RANKED_SOLO_5x5: solo } }, "solo"),
        ).toMatchObject({ name: "Platinum II", losses: 1 });
        expect(rankFrom({}, "solo")).toBeNull();
    });
});

test("counts a player's games per map and champion, without remakes", () => {
    const game = (
        gameId: number,
        championId: number,
        win: boolean,
        more: { mapId?: number; gameDuration?: number } = {},
    ) => ({
        gameId,
        gameCreation: gameId,
        gameDuration: 1800,
        queueId: 420,
        mapId: 11,
        ...more,
        participants: [
            { participantId: 1, teamId: 100, championId: 99, stats: {} },
            { participantId: 2, teamId: 200, championId, stats: { win } },
        ] as never,
        participantIdentities: [
            { participantId: 1, player: { puuid: "other" } },
            { participantId: 2, player: { puuid: "p" } },
        ],
    });
    const games = playerGames(
        [
            game(1, 222, true),
            game(2, 222, false),
            game(3, 51, true),
            game(4, 222, true, { mapId: 12 }),
            game(5, 222, false, { gameDuration: 200 }),
        ],
        "p",
    );
    expect(winLoss(games, 11)).toEqual({ wins: 2, losses: 1 });
    expect(winLoss(games, 11, 222)).toEqual({ wins: 1, losses: 1 });
    expect(winRateOf(winLoss(games, 11, 1))).toBeNull();
});
