// Trimmed Data Dragon shapes (hand-written, same fields as the real files).
import type {
    DdragonChampionDetailFile,
    DdragonChampionFile,
    DdragonItemFile,
    DdragonRuneTree,
} from "../diff";

export const VERSIONS = ["16.24.1", "16.23.1", "16.22.1", "16.21.1"];

export const ITEMS_OLD: DdragonItemFile = {
    data: {
        "3031": {
            gold: { total: 3450 },
            stats: { FlatPhysicalDamageMod: 65, FlatCritChanceMod: 0.25 },
            description: "<mainText><stats>65 Attack Damage</stats></mainText>",
        },
        "6672": {
            gold: { total: 3000 },
            stats: { FlatPhysicalDamageMod: 40 },
            description: "<mainText>Bring It Down</mainText>",
        },
        "1055": {
            gold: { total: 450 },
            stats: { FlatHPPoolMod: 80, FlatPhysicalDamageMod: 8 },
            description: "<mainText>Doran's Blade</mainText>",
        },
        "3006": {
            gold: { total: 1100 },
            stats: { PercentAttackSpeedMod: 0.25 },
            description: "<mainText>Berserker's Greaves</mainText>",
        },
    },
};

export const ITEMS_NEW: DdragonItemFile = {
    data: {
        // Gold cost change only.
        "3031": {
            gold: { total: 3500 },
            stats: { FlatCritChanceMod: 0.25, FlatPhysicalDamageMod: 65 },
            description: "<mainText><stats>65 Attack Damage</stats></mainText>",
        },
        // Stat change only.
        "6672": {
            gold: { total: 3000 },
            stats: { FlatPhysicalDamageMod: 45 },
            description: "<mainText>Bring It Down</mainText>",
        },
        // Unchanged apart from whitespace in the description.
        "1055": {
            gold: { total: 450 },
            stats: { FlatHPPoolMod: 80, FlatPhysicalDamageMod: 8 },
            description: "<mainText>Doran's  Blade</mainText>",
        },
        // Description (passive) change only.
        "3006": {
            gold: { total: 1100 },
            stats: { PercentAttackSpeedMod: 0.25 },
            description:
                "<mainText>Berserker's Greaves, now with 5% move speed</mainText>",
        },
        // New item: no WPA in the older data, skipped.
        "9999": { gold: { total: 1 }, stats: {}, description: "" },
    },
};

export const RUNES_OLD: DdragonRuneTree[] = [
    {
        id: 8000,
        slots: [
            {
                runes: [
                    { id: 8005, longDesc: "Press the Attack: 40-180 damage" },
                    { id: 8008, longDesc: "Lethal Tempo: 6% attack speed" },
                ],
            },
            { runes: [{ id: 9111, longDesc: "Triumph: heal 10%" }] },
        ],
    },
];

export const RUNES_NEW: DdragonRuneTree[] = [
    {
        id: 8000,
        slots: [
            {
                runes: [
                    { id: 8005, longDesc: "Press the Attack: 40-180 damage" },
                    { id: 8008, longDesc: "Lethal Tempo: 7% attack speed" },
                ],
            },
            {
                runes: [
                    { id: 9111, longDesc: "Triumph:  heal 10%" },
                    { id: 9999, longDesc: "New rune" },
                ],
            },
        ],
    },
];

export const CHAMPIONS_OLD: DdragonChampionFile = {
    data: {
        Ashe: { id: "Ashe", key: "22", stats: { hp: 610, attackdamage: 59 } },
        Jinx: { id: "Jinx", key: "222", stats: { hp: 630, attackdamage: 59 } },
        Caitlyn: {
            id: "Caitlyn",
            key: "51",
            stats: { hp: 580, attackdamage: 60 },
        },
    },
};

export const CHAMPIONS_NEW: DdragonChampionFile = {
    data: {
        Ashe: { id: "Ashe", key: "22", stats: { attackdamage: 59, hp: 610 } },
        Jinx: { id: "Jinx", key: "222", stats: { hp: 630, attackdamage: 61 } },
        Caitlyn: {
            id: "Caitlyn",
            key: "51",
            stats: { hp: 580, attackdamage: 60 },
        },
        Mel: { id: "Mel", key: "800", stats: { hp: 1 } },
    },
};

export function caitlynDetail(
    qCooldown: number[],
    tooltip = "Fires a piltover peacemaker",
): DdragonChampionDetailFile {
    return {
        data: {
            Caitlyn: {
                key: "51",
                spells: [
                    {
                        id: "CaitlynQ",
                        cooldown: qCooldown,
                        cost: [50, 60, 70, 80, 90],
                        effect: [null, [50, 90, 130, 170, 210]],
                        tooltip,
                    },
                    {
                        id: "CaitlynW",
                        cooldown: [0.5],
                        cost: [20],
                        effect: [null],
                        tooltip: "Trap",
                    },
                ],
            },
        },
    };
}
