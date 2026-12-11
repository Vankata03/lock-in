// A scripted sequence of raw Live Client `allgamedata` responses, hand-written
// from the community Live Client Data docs (field names not checked against a
// live game). Raw shapes include fields the sanitizer must strip (respawnTimer,
// summonerSpells), so tests also cover that nothing hidden leaks through.
//
// Story: the Player (Miss Fortune, ORDER) has 900 gold, dies, an enemy
// finishes Thornmail, the Player buys a Pickaxe in base, then reaches the
// price of Kraken Slayer while a second enemy finishes Randuin's Omen.

type RawItem = { itemID: number; slot: number; count?: number };

const item = (itemID: number, slot: number, count = 1) => ({
    itemID,
    slot,
    count,
    canUse: false,
    consumable: itemID === 2003,
    displayName: `Item ${itemID}`,
    price: 0,
    rawDescription: "x",
    rawDisplayName: "y",
});

const player = (
    championName: string,
    riotId: string,
    team: "ORDER" | "CHAOS",
    position: string,
    items: RawItem[],
    opts: { isDead?: boolean; level?: number; kills?: number } = {},
) => ({
    championName,
    isBot: false,
    isDead: opts.isDead ?? false,
    items: items.map((i) => item(i.itemID, i.slot, i.count)),
    level: opts.level ?? 9,
    position,
    rawChampionName: `game_character_displayname_${championName}`,
    respawnTimer: opts.isDead ? 23.5 : 0,
    riotId,
    riotIdGameName: riotId.split("#")[0],
    riotIdTagLine: riotId.split("#")[1],
    runes: {
        keystone: { displayName: "Conqueror", id: 8010 },
        primaryRuneTree: { displayName: "Precision", id: 8000 },
        secondaryRuneTree: { displayName: "Resolve", id: 8400 },
    },
    scores: {
        assists: 2,
        creepScore: 80,
        deaths: 1,
        kills: opts.kills ?? 1,
        wardScore: 5,
    },
    skinID: 0,
    summonerName: riotId,
    summonerSpells: {
        summonerSpellOne: { displayName: "Flash" },
        summonerSpellTwo: { displayName: "Heal" },
    },
    team,
});

const slots = (...ids: number[]) =>
    ids.map((itemID, slot) => ({ itemID, slot }));

type Step = {
    gameTime: number;
    gold: number;
    myItems: number[];
    myDead?: boolean;
    malphite: number[];
    sejuani: number[];
};

/** Runes the Player actually took: Lethal Tempo instead of the saved Press the Attack. */
const fullRunes = {
    generalRunes: [
        { displayName: "Lethal Tempo", id: 8008, rawDescription: "x" },
        { displayName: "Triumph", id: 9111, rawDescription: "x" },
        { displayName: "Legend: Alacrity", id: 9104, rawDescription: "x" },
        { displayName: "Coup de Grace", id: 8014, rawDescription: "x" },
        { displayName: "Biscuit Delivery", id: 8345, rawDescription: "x" },
        { displayName: "Cosmic Insight", id: 8347, rawDescription: "x" },
    ],
    keystone: { displayName: "Lethal Tempo", id: 8008, rawDescription: "x" },
    primaryRuneTree: { displayName: "Precision", id: 8000 },
    secondaryRuneTree: { displayName: "Inspiration", id: 8300 },
    statRunes: [
        { id: 5005, rawDescription: "+10% Attack Speed" },
        { id: 5008, rawDescription: "+9 Adaptive Force" },
        { id: 5011, rawDescription: "+65 Health" },
    ],
};

function allGameData(s: Step) {
    return {
        activePlayer: {
            abilities: {
                Q: { abilityLevel: 3, id: "MissFortuneRicochetShot" },
            },
            championStats: { attackDamage: 110, currentHealth: 900 },
            currentGold: s.gold,
            fullRunes,
            level: 9,
            riotId: "Player#EUNE",
            riotIdGameName: "Player",
            riotIdTagLine: "EUNE",
            summonerName: "Player#EUNE",
            teamRelativeColors: true,
        },
        allPlayers: [
            player("Garen", "Ally1#EUNE", "ORDER", "TOP", slots(1055, 3047)),
            player("Lee Sin", "Ally2#EUNE", "ORDER", "JUNGLE", slots(1036)),
            player("Orianna", "Ally3#EUNE", "ORDER", "MIDDLE", slots(1033)),
            player(
                "Miss Fortune",
                "Player#EUNE",
                "ORDER",
                "BOTTOM",
                slots(...s.myItems),
                { isDead: s.myDead },
            ),
            player("Thresh", "Ally5#EUNE", "ORDER", "UTILITY", slots(3340)),
            player(
                "Malphite",
                "Enemy1#EUNE",
                "CHAOS",
                "TOP",
                slots(...s.malphite),
            ),
            player(
                "Sejuani",
                "Enemy2#EUNE",
                "CHAOS",
                "JUNGLE",
                slots(...s.sejuani),
            ),
            player("Ahri", "Enemy3#EUNE", "CHAOS", "MIDDLE", slots(1033, 2003)),
            player(
                "Jinx",
                "Enemy4#EUNE",
                "CHAOS",
                "BOTTOM",
                slots(1055, 1042),
                {
                    isDead: true,
                },
            ),
            player("Soraka", "Enemy5#EUNE", "CHAOS", "UTILITY", slots(3340)),
        ],
        events: {
            Events: [{ EventID: 0, EventName: "GameStart", EventTime: 0.05 }],
        },
        gameData: {
            gameMode: "CLASSIC",
            gameTime: s.gameTime,
            mapName: "Map11",
            mapNumber: 11,
            mapTerrain: "Default",
        },
    };
}

export const LIVE_SEQUENCE = [
    // 0: start. Holding a Long Sword, 900 gold.
    allGameData({
        gameTime: 600,
        gold: 900,
        myItems: [1055, 1036, 2003],
        malphite: [3047, 3076],
        sejuani: [3047, 1029, 1011],
    }),
    // 1: nothing happens.
    allGameData({
        gameTime: 601,
        gold: 903,
        myItems: [1055, 1036, 2003],
        malphite: [3047, 3076],
        sejuani: [3047, 1029, 1011],
    }),
    // 2: the Player dies -> death.
    allGameData({
        gameTime: 640,
        gold: 1150,
        myItems: [1055, 1036, 2003],
        myDead: true,
        malphite: [3047, 3076],
        sejuani: [3047, 1029, 1011],
    }),
    // 3: Malphite turns Bramble Vest into Thornmail -> enemyItem.
    allGameData({
        gameTime: 655,
        gold: 1190,
        myItems: [1055, 1036, 2003],
        myDead: true,
        malphite: [3047, 3075],
        sejuani: [3047, 1029, 1011],
    }),
    // 4: the Player buys a Pickaxe in base -> purchase.
    allGameData({
        gameTime: 665,
        gold: 340,
        myItems: [1055, 1036, 1037, 2003],
        malphite: [3047, 3075],
        sejuani: [3047, 1029, 1011],
    }),
    // 5: gold rises, still short of Kraken Slayer.
    allGameData({
        gameTime: 760,
        gold: 1600,
        myItems: [1055, 1036, 1037, 2003],
        malphite: [3047, 3075],
        sejuani: [3047, 1029, 1011],
    }),
    // 6: gold reaches 2225 (Kraken Slayer minus the Pickaxe) -> gold;
    //    Sejuani finishes Randuin's Omen -> enemyItem; two armor stackers.
    allGameData({
        gameTime: 820,
        gold: 2260,
        myItems: [1055, 1036, 1037, 2003],
        malphite: [3047, 3075],
        sejuani: [3047, 3143],
    }),
];
