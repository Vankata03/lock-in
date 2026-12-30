// Dev-only stand-in for the Tauri backend, used to take screenshots of the
// desktop-only views in a plain browser. Loaded from the entry points only
// when the dev server runs and the URL carries `?mock`. Never bundled into a
// production build. Every value here is made-up sample data, except in the
// ARAM view: its statistics are downloaded from OP.GG and AramHex.
import { emit, listen } from "@tauri-apps/api/event";
import { mockIPC } from "@tauri-apps/api/mocks";
import { buildLoadingBoard } from "@lockin/core/src/players/loading-board";
import { playerGames, seenPlayers } from "@lockin/core/src/players/players";
import {
    LOADING_BOARD_EVENT,
    LOADING_BOARD_REQUEST_EVENT,
} from "../players/loading-board-events";
import { startReplay } from "./replay";

const GAME_ID = 7_100_000_001;

// Champion ids (Data Dragon numeric keys).
const ALLY = [86, 64, 103, 222, 412]; // Garen, Lee Sin, Ahri, Jinx, Thresh
const ENEMY = [122, 254, 134, 145, 111]; // Darius, Vi, Syndra, Kai'Sa, Nautilus
const POSITIONS = ["top", "jungle", "middle", "bottom", "utility"];
const ALLY_BANS = [157, 238, 777];
const ENEMY_BANS = [11, 35, 25];
const LOCAL_CELL = 2;

function sceneName() {
    return new URLSearchParams(location.search).get("mock") || "champselect";
}

function champSelectSession() {
    const now = Date.now();
    let id = 1;
    const ban = (cellId: number, championId: number, ally: boolean) => ({
        actorCellId: cellId,
        championId,
        completed: true,
        id: id++,
        isAllyAction: ally,
        isInProgress: false,
        pickTurn: 1,
        type: "ban",
    });
    const banActions = [
        ...ALLY_BANS.map((c, i) => ban(i, c, true)),
        ...ENEMY_BANS.map((c, i) => ban(5 + i, c, false)),
    ];
    // Pick order 1-2-2-2-2-1, one action group per turn like the LCU sends.
    // Scene "champselect": the last enemy pick is in progress and the local
    // player is locked in. Scene "myturn": the local player's turn is live.
    const myTurn = sceneName() === "myturn";
    const turns: [number, boolean][][] = [
        [[0, true]],
        [
            [5, false],
            [6, false],
        ],
        [
            [1, true],
            [2, true],
        ],
        [
            [7, false],
            [8, false],
        ],
        [
            [3, true],
            [4, true],
        ],
        [[9, false]],
    ];
    const liveTurn = myTurn ? 2 : turns.length - 1;
    let pickTurn = 0;
    const pickActions = turns.map((turn, t) =>
        turn.map(([cellId, ally]) => {
            pickTurn++;
            const done = t < liveTurn;
            const live = t === liveTurn;
            const champion = ally ? ALLY[cellId]! : ENEMY[cellId - 5]!;
            return {
                actorCellId: cellId,
                championId: done || live ? champion : 0,
                completed: done,
                id: id++,
                isAllyAction: ally,
                isInProgress: live,
                pickTurn,
                type: "pick",
            };
        }),
    );
    // Cells whose champion shows on the board: locked, or hovering live.
    const picked = (cellId: number) =>
        turns.some(
            (turn, t) =>
                t <= liveTurn && turn.some(([cell]) => cell === cellId),
        );
    const player = (cellId: number, championId: number, team: number) => ({
        assignedPosition: POSITIONS[cellId % 5]!,
        cellId,
        championId,
        championPickIntent: 0,
        entitledFeatureType: "",
        // Like the client: enemies are always hidden, teammates in ranked.
        nameVisibilityType: team === 2 ? "HIDDEN" : "VISIBLE",
        obfuscatedPuuid: "",
        obfuscatedSummonerId: 0,
        puuid: team === 2 ? "" : `mock-${cellId}`,
        selectedSkinId: championId * 1000,
        spell1Id: 4,
        spell2Id: 14,
        summonerId: 1000 + cellId,
        team,
        wardSkinId: 0,
    });
    return {
        actions: [banActions, ...pickActions],
        allowBattleBoost: false,
        allowDuplicatePicks: false,
        allowLockedEvents: false,
        allowSkinSelection: true,
        bans: {
            myTeamBans: ALLY_BANS,
            numBans: 6,
            theirTeamBans: ENEMY_BANS,
        },
        benchChampionIds: [],
        benchEnabled: false,
        boostableSkinCount: 0,
        chatDetails: { chatRoomName: "", chatRoomPassword: "" },
        counter: 1,
        entitledFeatureState: { additionalRerolls: 0, unlockedSkinIds: [] },
        gameId: GAME_ID,
        hasSimultaneousBans: false,
        hasSimultaneousPicks: false,
        isCustomGame: false,
        isSpectating: false,
        localPlayerCellId: LOCAL_CELL,
        lockedEventIndex: 0,
        myTeam: ALLY.map((c, i) => player(i, picked(i) ? c : 0, 1)),
        recoveryCounter: 0,
        rerollsRemaining: 0,
        skipChampionSelect: false,
        theirTeam: ENEMY.map((c, i) =>
            player(5 + i, i === 4 || !picked(5 + i) ? 0 : c, 2),
        ),
        timer: {
            adjustedTimeLeftInPhase: 21_000,
            internalNowInEpochMs: now,
            isInfinite: false,
            phase: "BAN_PICK",
            totalTimeInPhase: 30_000,
        },
        trades: [],
    };
}

// Deterministic pseudo-random spread, so every screenshot shows the same numbers.
function spread(seed: number) {
    const x = Math.sin(seed * 12.9898) * 43758.5453;
    return x - Math.floor(x);
}

const stat = (key: string, id: number, i: number, base = 2.2) => ({
    [key]: id,
    wpaOverall: +(base - i * 0.55 + (spread(id + i) - 0.5) * 0.6).toFixed(2),
    occurrence: Math.round(42_000 / (i + 1) + spread(id) * 3_000) - i * 900,
});

const ITEMS_BY_TYPE: Record<number, number[]> = {
    // Starter
    6: [1056, 1082, 2003, 1036],
    // Boots
    2: [3020, 3158, 3111, 3047, 3009],
    // Legendaries
    1: [6655, 3118, 4646, 4645, 3089, 3157, 3135, 3100, 3102, 4629],
};

const RUNE_ROWS: Record<number, number[][]> = {
    8000: [
        [9101, 9111, 8009],
        [9104, 9105, 9103],
        [8014, 8017, 8299],
    ],
    8100: [
        [8126, 8139, 8143],
        [8137, 8140, 8141],
        [8135, 8105, 8106],
    ],
    8200: [
        [8224, 8226, 8275],
        [8210, 8234, 8233],
        [8237, 8232, 8236],
    ],
    8300: [
        [8306, 8304, 8321],
        [8313, 8352, 8345],
        [8347, 8410, 8316],
    ],
    8400: [
        [8446, 8463, 8401],
        [8429, 8444, 8473],
        [8451, 8453, 8242],
    ],
};

function coachless(path: string, body: Record<string, unknown> | null) {
    if (path.endsWith("GetPatches")) {
        return [
            { label: "15.23", major: 15, patch: 23, matchCount: 1_800_000 },
            { label: "15.24", major: 15, patch: 24, matchCount: 950_000 },
        ];
    }
    if (path.endsWith("GetKeystoneData")) {
        return [8112, 8369, 8229, 8230, 8128, 8021].map((id, i) =>
            stat("rune", id, i, 1.4),
        );
    }
    if (path.endsWith("GetGlobalSummonerSpellStatistics")) {
        return [4, 14, 12, 21, 3, 1].map((id, i) =>
            stat("summonerSpell", id, i, 1.1),
        );
    }
    if (path.endsWith("GetGlobalItemStatistics")) {
        const type = Number(body?.itemType ?? 1);
        const slots = (body?.itemSlots as number[] | undefined) ?? [];
        const ids = [...(ITEMS_BY_TYPE[type] ?? ITEMS_BY_TYPE[1]!)];
        // Rotate per slot so later stages rank items differently.
        const shift = (slots[0] ?? 0) % ids.length;
        const rotated = [...ids.slice(shift), ...ids.slice(0, shift)];
        return rotated.map((id, i) => stat("itemId", id, i, 2.4));
    }
    if (path.endsWith("GetSecondaryTreePlaycount")) {
        return [
            { tree: 8300, occurrence: 46 },
            { tree: 8200, occurrence: 31 },
            { tree: 8400, occurrence: 14 },
            { tree: 8000, occurrence: 9 },
        ];
    }
    if (path.endsWith("GetRunesForKeystoneAndTree")) {
        const rows = RUNE_ROWS[Number(body?.treeToLoad)] ?? RUNE_ROWS[8100]!;
        const row = (ids: number[]) =>
            ids.map((id, i) => stat("rune", id, i, 0.9));
        return {
            rowOnes: row(rows[0]!),
            rowTwos: row(rows[1]!),
            rowThrees: row(rows[2]!),
        };
    }
    if (path.endsWith("GetShardsForKeystoneAndTree")) {
        const row = (ids: number[]) =>
            ids.map((id, i) => stat("rune", id, i, 0.5));
        return {
            offense: row([5008, 5005, 5007]),
            flex: row([5008, 5010, 5001]),
            defense: row([5011, 5013, 5001]),
        };
    }
    return null;
}

const ranked = (id: number, wpa: number, occurrence: number) => ({
    id,
    wpa,
    occurrence,
    confidence:
        occurrence >= 5000 ? "high" : occurrence >= 1000 ? "medium" : "low",
});

function snapshot() {
    return {
        version: 1,
        gameId: GAME_ID,
        createdAt: Date.now() - 15 * 60_000,
        queueId: 420,
        championKey: "103",
        role: 2,
        allyChampionKeys: ALLY.map(String),
        enemyChampionKeys: ENEMY.map(String),
        bans: { ally: ALLY_BANS.map(String), enemy: ENEMY_BANS.map(String) },
        coachlessPatch: "15.23",
        buildWpa: {
            patch: {
                filter: { major: 15, patch: 23, patchAdditions: 0 },
                label: "15.23",
                previousPatch: true,
            },
            items: {
                starter: [ranked(1056, 1.12, 38_000)],
                first: [ranked(6655, 2.31, 21_400), ranked(3118, 1.6, 9_800)],
                second: [ranked(3020, 0.84, 30_100)],
                boots: [ranked(3020, 0.84, 30_100)],
                third: [ranked(4645, 1.48, 6_200), ranked(3089, 1.9, 4_100)],
                late: [ranked(3089, 1.9, 4_100), ranked(3157, 0.62, 2_900)],
            },
            keystones: [ranked(8112, 1.4, 40_000)],
            summonerSpells: [ranked(4, 1.1, 60_000), ranked(14, 0.6, 44_000)],
        },
        recommended: {
            spells: [4, 14],
            itemPath: [1056, 6655, 3020, 4645, 3089, 3157],
        },
    };
}

/**
 * Scenes "aram" and "mayhem": a champion taken and four on the bench. `&cards` shows the
 * moment before that, with the champion cards still open.
 */
const inAbyss = (scene: string) => scene === "aram" || scene === "mayhem";

function abyssSession() {
    const choosing = new URLSearchParams(location.search).has("cards");
    const base = champSelectSession();
    return {
        ...base,
        actions: [],
        bans: { myTeamBans: [], numBans: 0, theirTeamBans: [] },
        benchChampionIds: undefined,
        benchEnabled: true,
        benchChampions: (choosing ? [] : [10, 99, 1, 86]).map((championId) => ({
            championId,
            isPriority: false,
        })),
        myTeam: [64, 103, 222, 412, 157].map((championId, i) => ({
            ...base.myTeam[i]!,
            assignedPosition: "",
            championId: choosing ? 0 : championId,
        })),
        theirTeam: [],
        timer: { ...base.timer, phase: "FINALIZATION" },
    };
}

/** Scene "ingame" with `&augments`: a Mayhem game with three cards on offer. */
const offersAugments = () =>
    new URLSearchParams(location.search).has("augments");

/** As the screen reader reports them; the last one is not an augment. */
function augmentTitles() {
    return [
        { text: "Jeweled", x: -0.37, y: 0.411 },
        { text: "Gauntlet", x: -0.29, y: 0.412 },
        { text: "Infernal", x: -0.03, y: 0.411 },
        { text: "Conduit", x: 0.05, y: 0.411 },
        { text: "Unknown", x: 0.347, y: 0.411 },
    ];
}

const MAYHEM_DATA = "https://raw.githubusercontent.com/czgreat/aramhex-data";
const ARAM_DATA = "https://lol-api-champion.op.gg/api/global/champions/aram";
const fetchJson = async (url: string) => (await fetch(url)).json();

/** Sample match history: mostly Jinx and Aphelios, slowly improving. */
function gameRecords() {
    const champions = [222, 523, 222, 498, 222, 523, 145, 412];
    return Array.from({ length: 40 }, (_, i) => {
        const championId = champions[i % champions.length]!;
        const support = championId === 412;
        const durationSec = 1500 + Math.round(spread(i) * 900);
        const csPerMin = support ? 1.2 : 6 + i * 0.04 + spread(i + 50);
        const teamDamage = 80_000 + Math.round(spread(i + 90) * 40_000);
        return {
            version: 1,
            gameId: 7_000_000_000 + i,
            gameCreation: Date.now() - (40 - i) * 20 * 3_600_000,
            queueId: 420,
            mapId: 11,
            championId,
            role: support ? 4 : 3,
            lane: "BOTTOM",
            laneRole: support ? "DUO_SUPPORT" : "DUO_CARRY",
            win: spread(i + 7) > 0.48,
            durationSec,
            kills: Math.round(spread(i + 1) * 12),
            deaths: Math.round(3 + spread(i + 2) * 6 - i * 0.05),
            assists: Math.round(spread(i + 3) * 14),
            cs: Math.round((csPerMin * durationSec) / 60),
            damageToChampions: Math.round(
                teamDamage * (support ? 0.1 : 0.2 + spread(i + 4) * 0.15),
            ),
            teamDamageToChampions: i < 6 ? null : teamDamage,
            details: {
                goldEarned: Math.round(
                    (390 + spread(i + 5) * 90) * (durationSec / 60),
                ),
                // Fewer wards in the latest games, so vision is suggested.
                visionScore: Math.round(
                    ((i < 16 ? 0.9 : 0.5) + spread(i + 6) * 0.4) *
                        (durationSec / 60),
                ),
                controlWards: Math.round(spread(i + 8) * (i < 16 ? 4 : 2)),
                turretDamage: Math.round(spread(i + 9) * 8000),
                earlyCsPerMin: support ? 1 : 6 + spread(i + 10) * 2,
                teamKills: 34,
            },
            source: "lcu-match-history",
        };
    });
}

const LATEST_GAME_ID = 7_000_000_039;

/**
 * The post-game card's data: the latest sample game has an item order, the
 * one before it none, and older games have no decision record.
 */
function decision(gameId: number) {
    if (gameId < LATEST_GAME_ID - 1) return null;
    const runePage = {
        keystone: 8008,
        primaryStyleId: 8000,
        subStyleId: 8300,
        perkIds: [8008, 9111, 9104, 8017, 8304, 8345],
        statPerkIds: [null, null, null],
    };
    return {
        version: 1,
        gameId,
        recordedAt: Date.now(),
        queueId: 420,
        championKey: "222",
        win: true,
        durationSec: 1900,
        snapshotFound: true,
        recommended: {
            runePage,
            spells: [1, 4],
            itemPath: [1055, 3097, 3006, 3033, 3031],
            coachlessPatch: "16.23",
        },
        actual: {
            items: [3095, 3006, 3031, 3036],
            trinket: 3363,
            spells: [6, 4],
            runePage,
        },
        comparison: {
            itemsInBoth: [3095, 3031],
            recommendedNotBuilt: [3033],
            builtNotRecommended: [3036],
            keystoneMatch: true,
            runesMatch: 6,
            runesCompared: 9,
            spellsMatch: false,
        },
        ...(gameId === LATEST_GAME_ID && {
            itemOrder: {
                complete: true,
                items: [
                    { id: 3095, time: 702 },
                    { id: 3031, time: 1185 },
                    { id: 3036, time: 1640 },
                ],
            },
        }),
    };
}

function decisionSnapshot(gameId: number) {
    const base = snapshot();
    return {
        ...base,
        gameId,
        championKey: "222",
        role: 3,
        coachlessPatch: "16.23",
        buildWpa: {
            ...base.buildWpa,
            items: {
                starter: [ranked(1055, 1.02, 36_500)],
                first: [ranked(3097, 0.51, 52_500), ranked(3031, -0.3, 21_000)],
                boots: [ranked(3006, -0.01, 76_700)],
                second: [ranked(3033, 1.79, 1_500), ranked(3031, 0.4, 44_000)],
                third: [ranked(3033, 0.63, 12_400), ranked(3036, 0.29, 67_700)],
                late: [],
            },
            keystones: [ranked(8008, 0.6, 50_000)],
            summonerSpells: [ranked(1, 0.49, 30_000), ranked(6, 0.29, 41_000)],
        },
    };
}

function liveGame() {
    const champs = [
        "Garen",
        "LeeSin",
        "Ahri",
        "Jinx",
        "Thresh",
        "Darius",
        "Vi",
        "Syndra",
        "Kaisa",
        "Nautilus",
    ];
    const items: Record<string, number[]> = {
        Ahri: [1056, 3020, 1052, 2003],
        Syndra: [1056, 3020, 3102],
        Darius: [1055, 3047, 3071],
        Kaisa: [1055, 3006, 6672],
        Vi: [3047, 6692],
        Nautilus: [3860, 3047, 3190],
    };
    return {
        activePlayer: {
            riotId: "Mock#EUW",
            summonerName: "Mock",
            currentGold: 1240,
            level: 11,
            fullRunes: {
                keystone: { id: 8112, displayName: "Electrocute" },
                primaryRuneTree: { id: 8100, displayName: "Domination" },
                secondaryRuneTree: { id: 8300, displayName: "Inspiration" },
                generalRunes: [8112, 8143, 8140, 8106, 8304, 8347].map(
                    (id) => ({ id, displayName: "" }),
                ),
                statRunes: [{ id: 5008 }, { id: 5008 }, { id: 5011 }],
            },
        },
        allPlayers: champs.map((name, i) => ({
            riotId: i === 2 ? "Mock#EUW" : `Player${i}#EUW`,
            summonerName: i === 2 ? "Mock" : `Player${i}`,
            championName: name,
            team: i < 5 ? "ORDER" : "CHAOS",
            position: ["TOP", "JUNGLE", "MIDDLE", "BOTTOM", "UTILITY"][i % 5],
            level: 10 + (i % 3),
            isDead: false,
            items: (items[name] ?? [1055]).map((itemID, slot) => ({
                itemID,
                count: 1,
                slot,
            })),
            scores: { kills: 3, deaths: 2, assists: 4, creepScore: 120 },
        })),
        events: {
            Events: [
                { EventID: 0, EventName: "GameStart", EventTime: 0 },
                {
                    EventID: 1,
                    EventName: "ChampionKill",
                    EventTime: 830,
                    KillerName: "Mock",
                    VictimName: "Player7",
                    Assisters: [],
                },
                {
                    EventID: 2,
                    EventName: "DragonKill",
                    EventTime: 590,
                    DragonType: "Fire",
                    Stolen: "False",
                    KillerName: "Player1",
                    Assisters: ["Mock"],
                },
            ],
        },
        gameData: {
            gameTime: 845,
            gameMode: "CLASSIC",
            mapNumber: 11,
            // `&terrain=Ocean` shows the timer icon of another dragon.
            mapTerrain:
                new URLSearchParams(location.search).get("terrain") ??
                "Default",
        },
    };
}

/** Ranks, names and histories of the sample players, by their mock number. */
function playerData(path: string) {
    const n = Number(/mock-(\d+)/.exec(path)?.[1] ?? 0);
    if (path.startsWith("lol-summoner/"))
        return {
            gameName: n === LOCAL_CELL ? "Mock" : `Sample player ${n}`,
            tagLine: "EUW",
            summonerLevel: 60 + n * 37,
            privacy: n === 7 ? "PRIVATE" : "PUBLIC",
        };
    if (path.startsWith("lol-ranked/")) {
        const tiers = ["GOLD", "PLATINUM", "EMERALD", "MASTER"];
        const tier = n === 4 ? "NONE" : tiers[n % 4]!;
        return {
            queueMap: {
                RANKED_SOLO_5x5: {
                    tier,
                    division:
                        tier === "MASTER" || tier === "NONE"
                            ? "NA"
                            : ["I", "II", "III", "IV"][(n * 3) % 4],
                    leaguePoints: (n * 23) % 100,
                    wins: 40 + n * 9,
                    // Real clients report 0 for other players.
                    losses: n === LOCAL_CELL ? 51 : 0,
                },
            },
        };
    }
    if (path.startsWith("lol-champion-mastery/"))
        return [
            {
                championId: [...ALLY, ...ENEMY][n],
                championLevel: 4 + n * 3,
                championPoints: 18_400 * (n * n + 1),
                lastPlayTime: Date.now(),
            },
        ];
    // The client does not answer for one player.
    if (n === 6) throw new Error("mock: no match history");
    const beg = Number(/begIndex=(\d+)/.exec(path)?.[1] ?? 0);
    const main = [...ALLY, ...ENEMY][n]!;
    return {
        games: {
            games: Array.from({ length: 20 }, (_, k) => {
                const i = beg + k;
                return {
                    gameId: 6_000_000_000 - i,
                    gameCreation: Date.now() - i * 7_200_000,
                    gameDuration: 1800,
                    queueId: 420,
                    mapId: 11,
                    participants: [
                        {
                            participantId: 1,
                            teamId: 100,
                            championId:
                                n !== 8 && i % (2 + (n % 4)) === 0 ? main : 51,
                            stats: {
                                win: (i * 7 + n * 3) % 11 < 6,
                                kills: (i * 5 + n) % 12,
                                deaths: (i * 3 + n) % 8,
                                assists: (i * 7 + n) % 14,
                            },
                        },
                    ],
                };
            }),
        },
    };
}

/** Riot's web API does report the losses of other players. */
function riotRanks(puuid: string) {
    const { queueMap } = playerData(`lol-ranked/${puuid}`) as {
        queueMap: { RANKED_SOLO_5x5: { wins: number } };
    };
    const solo = queueMap.RANKED_SOLO_5x5;
    return { queueMap: { RANKED_SOLO_5x5: { ...solo, losses: 51 } } };
}

/** Scene "players": the running game of the ten sample players. */
function playersSession() {
    const team = (champions: number[], first: number) =>
        champions.map((championId, i) => ({
            championId,
            puuid: `mock-${first + i}`,
            // Bottom and support queued together, on both sides.
            teamParticipantId: first + Math.min(i, 3) + 1,
            selectedPosition: POSITIONS[i]!.toUpperCase(),
        }));
    return {
        phase: "InProgress",
        gameData: {
            gameId: GAME_ID,
            isCustomGame: false,
            queue: { id: 420, mapId: 11 },
            teamOne: team(ALLY, 0),
            teamTwo: team(ENEMY, 5),
        },
        map: { id: 11 },
    };
}

function handle(cmd: string, args: Record<string, unknown>) {
    const scene = sceneName() === "myturn" ? "champselect" : sceneName();
    switch (cmd) {
        case "get_champ_select_session":
            if (inAbyss(scene)) return abyssSession();
            return scene === "champselect" ? champSelectSession() : null;
        case "get_gameflow_phase":
            if (scene === "players" || scene === "loading") return "InProgress";
            return scene === "champselect" || inAbyss(scene)
                ? "ChampSelect"
                : "None";
        case "get_current_summoner":
            return {
                accountId: "1",
                displayName: "Mock",
                internalName: "Mock",
                summonerId: 1002,
                summonerLevel: 214,
                puuid: "mock-2",
                profileIconId: 29,
            };
        case "get_grid_champions":
            return null;
        case "get_pickable_champion_ids":
            return null;
        case "lcu_ws_status":
            return false;
        case "opgg_aram":
            return fetchJson(
                args.champion
                    ? `${ARAM_DATA}/${args.champion}/none?version=${args.patch}`
                    : ARAM_DATA,
            );
        case "opgg_aram_patches":
            return fetchJson(`${ARAM_DATA}/versions`);
        case "mayhem_latest":
            return fetchJson(`${MAYHEM_DATA}/main/latest.json`);
        case "mayhem_table":
            return fetchJson(
                `${MAYHEM_DATA}/data-v${args.seq}/patches/${args.patch}/normal/${args.table}.json`,
            );
        case "lcu_get":
            if (inAbyss(scene)) {
                const path = String(args.path);
                if (path === "lol-gameflow/v1/session")
                    return {
                        phase: "ChampSelect",
                        gameData: {
                            gameId: GAME_ID,
                            isCustomGame: false,
                            queue: {
                                id: scene === "aram" ? 450 : 2400,
                                mapId: 12,
                            },
                        },
                        map: { id: 12 },
                    };
                if (path.endsWith("subset-champion-list")) return [222, 10];
                return null;
            }
            if (String(args.path).includes("mock-"))
                return playerData(String(args.path));
            if (
                scene === "players" &&
                String(args.path) === "lol-gameflow/v1/session"
            )
                return playersSession();
            if (String(args.path) === "lol-game-settings/v1/game-settings")
                return { HUD: { MinimapScale: 1.53 } };
            return scene === "ingame" &&
                String(args.path) === "lol-gameflow/v1/session"
                ? {
                      phase: "InProgress",
                      gameData: {
                          gameId: GAME_ID,
                          isCustomGame: false,
                          queue: offersAugments()
                              ? { id: 2400, mapId: 12 }
                              : { id: 420, mapId: 11 },
                      },
                  }
                : null;
        case "mayhem_read_titles":
            return offersAugments() ? augmentTitles() : null;
        case "scoreboard_find":
            return { x: 0.5, y: 0.282, row: 0.07 };
        case "overlay_status":
            // Tab held, so every overlay panel shows.
            // On the loading screen Tab would hide the board.
            return {
                visible: scene === "ingame" || scene === "loading",
                tab: scene === "ingame",
            };
        // `&riot` stands in for a saved Riot key.
        case "riot_key_saved":
            return new URLSearchParams(location.search).has("riot");
        case "riot_live_game": {
            const { teamOne, teamTwo } = playersSession().gameData;
            return {
                gameId: args.gameId,
                players: [...teamOne, ...teamTwo].map((p, n) => ({
                    championId: p.championId,
                    teamId: n < 5 ? 100 : 200,
                    isMe: n === LOCAL_CELL,
                    hidden: n === 1,
                    ranked: n === 1 ? null : riotRanks(p.puuid),
                })),
            };
        }
        case "opgg_matchup":
            return JSON.stringify({
                position: args.position,
                data: {
                    opponent_champion_tip:
                        "Sample tip: step back while the enemy's main ability is up.",
                    lane_advantage_champion: "Syndra",
                    lane_solo_kill_advantage_champion: "EVEN",
                    recommended_play_style: "defensive",
                },
            });
        case "lcu_request":
            return null;
        case "coachless_status":
            return {
                loggedIn: true,
                subscribed: false,
                expiresAt: Math.floor(Date.now() / 1000) + 3600,
            };
        case "coachless_request":
            return coachless(
                String(args.path),
                (args.body as Record<string, unknown> | null) ?? null,
            );
        case "live_client_get": {
            if (scene !== "ingame") return null;
            const game = liveGame();
            const path = String(args.path);
            if (path.endsWith("allgamedata")) return game;
            if (path.endsWith("activeplayer")) return game.activePlayer;
            if (path.endsWith("playerlist")) return game.allPlayers;
            return null;
        }
        case "local_store_read": {
            const name = String(args.name);
            if (name === `snapshots/${GAME_ID}`) return snapshot();
            const [folder, id] = name.split("/");
            if (folder === "decisions") return decision(Number(id));
            if (folder === "snapshots" && Number(id) >= LATEST_GAME_ID - 1)
                return decisionSnapshot(Number(id));
            return (
                gameRecords().find((r) => `games/${r.gameId}` === name) ?? null
            );
        }
        case "local_store_list": {
            const prefix = String(args.prefix);
            if (prefix.startsWith("snapshots")) return [`snapshots/${GAME_ID}`];
            if (prefix.startsWith("games"))
                return gameRecords().map((r) => `games/${r.gameId}`);
            return [];
        }
        case "local_store_write":
            return null;
        default:
            // Event listeners and plugins (updater, window state, webviews)
            // are unavailable, like a backend that is still starting.
            if (cmd.startsWith("plugin:event|")) {
                throw new Error("events are not mocked");
            }
            return null;
    }
}

/**
 * Scene "loading" (overlay page): stands in for the main window and sends the
 * board of the ten sample players. One player is hidden, one still loads.
 */
async function sendLoadingBoard() {
    const session = playersSession();
    const names = liveGame().allPlayers.map((p) => p.championName);
    const champions = [...ALLY, ...ENEMY];
    const seen = seenPlayers({
        phase: session.phase,
        ownPuuid: `mock-${LOCAL_CELL}`,
        champSelect: undefined,
        gameflow: session,
    });
    seen!.opponent[3]!.puuid = null;
    const board = buildLoadingBoard({
        seen,
        gameId: GAME_ID,
        mapId: 11,
        queue: "solo",
        championName: (id) => names[champions.indexOf(id)],
        facts: ({ puuid }) => {
            if (!puuid) return undefined;
            if (puuid === "mock-9") return undefined;
            const read = <T>(path: string) => {
                try {
                    return playerData(path) as T;
                } catch {
                    return null;
                }
            };
            const profile = read<{ summonerLevel: number; privacy: string }>(
                `lol-summoner/${puuid}`,
            )!;
            const history = read<{ games: { games: never[] } }>(
                `history/${puuid}?begIndex=0`,
            );
            return {
                level: profile.summonerLevel,
                isPrivate: profile.privacy === "PRIVATE",
                ranked: read(`lol-ranked/${puuid}`),
                mastery: read(`lol-champion-mastery/${puuid}`),
                games: history && playerGames(history.games.games, puuid),
            };
        },
        plan: { winrate: 0.53, early: 0.56, late: 0.49, timing: "early" },
        lane: {
            champion: "Ahri",
            opponent: "Syndra",
            advantage: "Syndra",
            playStyle: "defensive",
            tip: "Sample tip: step back while the enemy's main ability is up.",
        },
    });
    await listen(LOADING_BOARD_REQUEST_EVENT, () =>
        emit(LOADING_BOARD_EVENT, board),
    );
}

export async function installDesktopMocks() {
    (window as unknown as { isTauri: boolean }).isTauri = true;
    if (sceneName() !== "replay") {
        mockIPC(
            (cmd, args) => handle(cmd, (args ?? {}) as Record<string, unknown>),
            // The overlay reads its state only after its listeners are set.
            {
                shouldMockEvents:
                    sceneName() === "ingame" || sceneName() === "loading",
            },
        );
        if (sceneName() === "loading") await sendLoadingBoard();
        return;
    }
    // `?mock=replay`: a recorded champion select drives the client state;
    // everything else (Coachless, local store) keeps the sample data.
    // Events are mocked so the replay can push LCU events.
    const replay: { handle?: Awaited<ReturnType<typeof startReplay>> } = {};
    mockIPC(
        (cmd, args) => {
            const a = (args ?? {}) as Record<string, unknown>;
            const answer = replay.handle?.(cmd, a);
            if (answer) return answer.value;
            // Before the recording loads, report no champion select.
            if (!replay.handle && cmd === "get_champ_select_session")
                return null;
            return handle(cmd, a);
        },
        { shouldMockEvents: true },
    );
    replay.handle = await startReplay();
}
