// What each champion gives or takes from situational items, for Item Fit.
// Kept by hand (patch 16.24, from published guides and build statistics)
// because damage type alone misleads: Kayle and Azir deal magic damage and use
// attack speed, Jhin deals physical damage and cannot. Champions that are not
// here have none of these traits. Whether a champion is known at all is
// decided by the list in `champion-threats.ts`.
import { championThreat } from "./champion-threats";

export type ChampionTraits = {
    /**
     * What attack speed from an ally is worth in the usual build:
     * 3 builds around it, 2 uses it well, 1 a little, 0 nothing.
     */
    attackSpeed: 0 | 1 | 2 | 3;
    /** Usually builds critical strike items. */
    crit: boolean;
    /** 2: healing is central to the champion, 1: a part of it, 0: little. */
    healing: 0 | 1 | 2;
    /** Regular, large shields on the champion or on allies. */
    shields: boolean;
};

const NO_TRAITS: ChampionTraits = {
    attackSpeed: 0,
    crit: false,
    healing: 0,
    shields: false,
};

/** By Data Dragon numeric key. */
const TRAITS: Record<string, Partial<ChampionTraits>> = {
    // Aatrox
    266: { healing: 2 },
    // Akshan
    166: { attackSpeed: 2, crit: true },
    // Aphelios
    523: { attackSpeed: 3, crit: true },
    // Ashe
    22: { attackSpeed: 3, crit: true },
    // Azir
    268: { attackSpeed: 2 },
    // Bel'Veth
    200: { attackSpeed: 3, healing: 1 },
    // Briar
    233: { attackSpeed: 1, healing: 2 },
    // Caitlyn
    51: { attackSpeed: 2, crit: true },
    // Camille
    164: { attackSpeed: 1 },
    // Corki
    42: { attackSpeed: 1, crit: true },
    // Diana
    131: { attackSpeed: 2 },
    // Dr. Mundo
    36: { healing: 2 },
    // Draven
    119: { attackSpeed: 2, crit: true },
    // Ekko
    245: { attackSpeed: 1 },
    // Ezreal
    81: { attackSpeed: 1 },
    // Fiddlesticks
    9: { healing: 1 },
    // Fiora
    114: { attackSpeed: 1 },
    // Gangplank
    41: { crit: true },
    // Gnar
    150: { attackSpeed: 1 },
    // Graves
    104: { crit: true },
    // Gwen
    887: { attackSpeed: 2, healing: 1 },
    // Illaoi
    420: { healing: 1 },
    // Irelia
    39: { attackSpeed: 2 },
    // Ivern
    427: { shields: true },
    // Janna
    40: { shields: true },
    // Jax
    24: { attackSpeed: 2 },
    // Jhin
    202: { crit: true },
    // Jinx
    222: { attackSpeed: 3, crit: true },
    // Kai'Sa
    145: { attackSpeed: 3 },
    // Kalista
    429: { attackSpeed: 3 },
    // Karma
    43: { shields: true },
    // Katarina
    55: { attackSpeed: 1 },
    // Kayle
    10: { attackSpeed: 3 },
    // Kayn
    141: { healing: 1 },
    // Kindred
    203: { attackSpeed: 2, crit: true },
    // Kog'Maw
    96: { attackSpeed: 3 },
    // Lucian
    236: { attackSpeed: 1, crit: true },
    // Lulu
    117: { shields: true },
    // Maokai
    57: { healing: 1 },
    // Master Yi
    11: { attackSpeed: 3, crit: true, healing: 1 },
    // Milio
    902: { healing: 1, shields: true },
    // Miss Fortune
    21: { crit: true },
    // Mordekaiser
    82: { shields: true },
    // Nami
    267: { healing: 1 },
    // Nidalee
    76: { healing: 1 },
    // Nilah
    895: { attackSpeed: 2, crit: true },
    // Nocturne
    56: { attackSpeed: 1 },
    // Olaf
    2: { healing: 1 },
    // Quinn
    133: { attackSpeed: 1, crit: true },
    // Samira
    360: { attackSpeed: 1, crit: true },
    // Senna
    235: { attackSpeed: 1, crit: true },
    // Seraphine
    147: { healing: 1, shields: true },
    // Sett
    875: { shields: true },
    // Shen
    98: { shields: true },
    // Shyvana
    102: { attackSpeed: 1 },
    // Sivir
    15: { attackSpeed: 3, crit: true },
    // Smolder
    901: { crit: true },
    // Sona
    37: { healing: 1, shields: true },
    // Soraka
    16: { healing: 2 },
    // Swain
    50: { healing: 2 },
    // Sylas
    517: { healing: 1 },
    // Tahm Kench
    223: { shields: true },
    // Taric
    44: { healing: 1 },
    // Teemo
    17: { attackSpeed: 2 },
    // Tristana
    18: { attackSpeed: 2, crit: true },
    // Trundle
    48: { attackSpeed: 1, healing: 1 },
    // Tryndamere
    23: { attackSpeed: 2, crit: true },
    // Twitch
    29: { attackSpeed: 3, crit: true },
    // Udyr
    77: { attackSpeed: 1 },
    // Varus
    110: { attackSpeed: 2, crit: true },
    // Vayne
    67: { attackSpeed: 3 },
    // Viego
    234: { attackSpeed: 2, crit: true },
    // Vladimir
    8: { healing: 2 },
    // Volibear
    106: { attackSpeed: 1, healing: 1 },
    // Warwick
    19: { attackSpeed: 1, healing: 2 },
    // Xayah
    498: { attackSpeed: 2, crit: true },
    // Xin Zhao
    5: { attackSpeed: 1 },
    // Yasuo
    157: { attackSpeed: 2, crit: true },
    // Yone
    777: { attackSpeed: 2, crit: true },
    // Yunara
    804: { attackSpeed: 3, crit: true },
    // Yuumi
    350: { healing: 2, shields: true },
    // Zac
    154: { healing: 1 },
    // Zeri
    221: { attackSpeed: 2, crit: true },
};

/** Undefined for a champion that is not in the lists yet. */
export function championTraits(key: string): ChampionTraits | undefined {
    return championThreat(key) && { ...NO_TRAITS, ...TRAITS[key] };
}
