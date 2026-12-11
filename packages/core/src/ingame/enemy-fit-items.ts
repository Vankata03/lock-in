// In-game Enemy Fit: profiles the enemy team from the items they actually
// hold (scoreboard data) plus their champions, and labels the items of the
// recommended path. Labels only: no WPA number changes and the path order is
// never changed.
import {
    EnemyProfile,
    FitBadge,
    HEAVY_DAMAGE_SHARE,
    MANY_TANKS,
    enemyProfile,
    fitBadges,
    itemTraitsFromDdragon,
} from "../coachless/enemy-fit";
import { ItemBook } from "./items";

export type InGameFitLabel =
    | FitBadge
    | "vs armor stack"
    | "vs MR stack"
    | "anti-heal";

/** One entry of Data Dragon's `champion.json` `data`, only the fields used here. */
export type DdragonChampion = {
    id: string;
    key: string;
    name: string;
    tags?: string[];
    /** Data Dragon's 0-10 ratings; `attack` and `magic` stand in for damage type. */
    info?: { attack?: number; magic?: number };
};

export type ChampionInfo = {
    id: string;
    key: string;
    name: string;
    tags: string[];
    attack: number;
    magic: number;
};

/** Keyed by normalized display name and by normalized Data Dragon id. */
export type ChampionBook = Record<string, ChampionInfo>;

/** "Dr. Mundo" → "drmundo", "Kai'Sa" → "kaisa". */
export function normalizeChampionName(name: string) {
    return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function championBookFromDdragon(
    data: Record<string, DdragonChampion>,
): ChampionBook {
    const book: ChampionBook = {};
    for (const c of Object.values(data)) {
        if (typeof c !== "object" || !c?.id || !c.name) continue;
        const info: ChampionInfo = {
            id: c.id,
            key: c.key,
            name: c.name,
            tags: c.tags ?? [],
            attack: c.info?.attack ?? 0,
            magic: c.info?.magic ?? 0,
        };
        book[normalizeChampionName(c.name)] = info;
        book[normalizeChampionName(c.id)] = info;
    }
    return book;
}

/**
 * Hand-written list of champions with strong healing or sustain, matched
 * against normalized champion names (and Data Dragon ids, e.g. "drmundo").
 * Chosen from common anti-heal advice; it is a judgement call, not data,
 * and needs a review each season.
 */
export const STRONG_HEALERS: readonly string[] = [
    "aatrox",
    "belveth",
    "briar",
    "drmundo",
    "fiddlesticks",
    "gwen",
    "illaoi",
    "maokai",
    "milio",
    "nami",
    "olaf",
    "seraphine",
    "sona",
    "soraka",
    "swain",
    "sylas",
    "trundle",
    "vladimir",
    "volibear",
    "warwick",
    "yuumi",
    "zac",
];

/** An item counts toward an armor or MR stack from this price up (Chain Vest yes, Cloth Armor no). */
export const STACK_ITEM_MIN_GOLD = 700;
/** An enemy is stacking a resist once they hold this many items with it. */
export const STACKER_MIN_ITEMS = 2;
/** The team is stacking a resist once this many enemies are. */
export const STACK_MIN_ENEMIES = 2;
/** Lifesteal or omnivamp items from this price up count as heal sources. */
export const HEAL_ITEM_MIN_GOLD = 1000;
/** Heal items across the enemy team that call for anti-heal without a healer champion. */
export const HEAL_ITEMS_FOR_ANTI_HEAL = 2;

export type EnemyInput = {
    /** Live Client `championName` (display name). */
    championName: string;
    items: number[];
};

export type InGameEnemyFit = {
    /** Draft-based profile (damage type, tanks) from the enemy champions. */
    draft: EnemyProfile | null;
    /** Enemies holding STACKER_MIN_ITEMS or more armor items. */
    armorStackers: number;
    mrStackers: number;
    armorStack: boolean;
    mrStack: boolean;
    /** Enemy champions on STRONG_HEALERS, by Live Client name. */
    healerChampions: string[];
    /** Lifesteal / omnivamp items across the enemy team. */
    healItems: number;
    antiHeal: boolean;
};

/**
 * Damage split approximated from Data Dragon's `info.attack` and
 * `info.magic` ratings, since the in-game window has no DraftGap dataset.
 * Null when no enemy champion is known.
 */
export function draftProfileFromChampions(
    championNames: string[],
    champions: ChampionBook,
): EnemyProfile | null {
    const known = championNames
        .map((n) => champions[normalizeChampionName(n)])
        .filter((c): c is ChampionInfo => c !== undefined);
    if (known.length === 0) return null;
    const damage = { physical: 0, magic: 0, true: 0 };
    for (const c of known) {
        damage.physical += c.attack;
        damage.magic += c.magic;
    }
    return enemyProfile(
        damage,
        known.map((c) => c.tags),
    );
}

const countWithTag = (
    items: number[],
    book: ItemBook,
    tags: string[],
    minGold: number,
) =>
    items.filter((id) => {
        const item = book[id];
        return (
            item !== undefined &&
            item.gold.total >= minGold &&
            tags.some((t) => item.tags.includes(t))
        );
    }).length;

export function enemyFitFromItems(
    enemies: EnemyInput[],
    book: ItemBook,
    champions: ChampionBook | null,
): InGameEnemyFit {
    const armorStackers = enemies.filter(
        (e) =>
            countWithTag(e.items, book, ["Armor"], STACK_ITEM_MIN_GOLD) >=
            STACKER_MIN_ITEMS,
    ).length;
    const mrStackers = enemies.filter(
        (e) =>
            countWithTag(e.items, book, ["SpellBlock"], STACK_ITEM_MIN_GOLD) >=
            STACKER_MIN_ITEMS,
    ).length;
    const healerChampions = enemies
        .map((e) => e.championName)
        .filter((n) => STRONG_HEALERS.includes(normalizeChampionName(n)));
    const healItems = enemies.reduce(
        (sum, e) =>
            sum +
            countWithTag(
                e.items,
                book,
                ["LifeSteal", "SpellVamp"],
                HEAL_ITEM_MIN_GOLD,
            ),
        0,
    );
    return {
        draft: champions
            ? draftProfileFromChampions(
                  enemies.map((e) => e.championName),
                  champions,
              )
            : null,
        armorStackers,
        mrStackers,
        armorStack: armorStackers >= STACK_MIN_ENEMIES,
        mrStack: mrStackers >= STACK_MIN_ENEMIES,
        healerChampions,
        healItems,
        antiHeal:
            healerChampions.length > 0 || healItems >= HEAL_ITEMS_FOR_ANTI_HEAL,
    };
}

/** Labels for one item of the recommended path. */
export function itemFitLabels(
    itemId: number,
    book: ItemBook,
    fit: InGameEnemyFit,
): InGameFitLabel[] {
    const item = book[itemId];
    if (!item) return [];
    const traits = itemTraitsFromDdragon(item);
    const labels: InGameFitLabel[] = fit.draft
        ? fitBadges(traits, fit.draft)
        : [];
    if (traits.armorPen && fit.armorStack) labels.push("vs armor stack");
    if (traits.magicPen && fit.mrStack) labels.push("vs MR stack");
    if (traits.antiHeal && fit.antiHeal) labels.push("anti-heal");
    return labels;
}

/** What the enemy team currently calls for, independent of any item. */
export function teamFitLabels(fit: InGameEnemyFit): InGameFitLabel[] {
    const labels: InGameFitLabel[] = [];
    const draft = fit.draft;
    if (draft && draft.known > 0) {
        if (draft.physicalShare >= HEAVY_DAMAGE_SHARE) labels.push("vs AD");
        if (draft.magicShare >= HEAVY_DAMAGE_SHARE) labels.push("vs AP");
        if (draft.tanks >= MANY_TANKS) labels.push("vs tanks");
    }
    if (fit.armorStack) labels.push("vs armor stack");
    if (fit.mrStack) labels.push("vs MR stack");
    if (fit.antiHeal) labels.push("anti-heal");
    return labels;
}
