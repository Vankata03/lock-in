// Item Fit: whether a situational item suits this draft. Coachless's WPA is an
// average over all games, so it cannot see that nobody on the team uses the
// attack speed from Ardent Censer. An item whose main effect has no target is
// skipped and the next best by WPA takes its place; WPA numbers never change.
//
// Skips need the whole team in question to be known. Labels do not, because
// they change nothing. The rules come from published guides and arithmetic;
// no source splits item win rates by team composition.
import { Role } from "../models/Role";
import { type ChampionThreat, championThreat } from "./champion-threats";
import { type ChampionTraits, championTraits } from "./champion-traits";
import type { EnemyProfile } from "./enemy-fit";
import { pickBest } from "./runes";
import type { ItemStage, RankedWpa } from "./wpa";

/** Armor is skipped when at most this share of enemy damage is physical. */
export const LOW_PHYSICAL_SHARE = 0.35;
/** Death's Dance also gives damage and healing, so it is skipped later. */
export const VERY_LOW_PHYSICAL_SHARE = 0.2;
/**
 * Magic resist is skipped when at most this share is magic. Lower than for
 * armor, because champions have less magic resist of their own.
 */
export const LOW_MAGIC_SHARE = 0.25;
/** A champion counts as a magic damage dealer from this share of its damage. */
const MOSTLY = 0.5;
/** Strong cleansable crowd control from this many enemies calls for tenacity. */
export const MANY_STRONG_CC = 2;
/** All-in physical threats that call for Guardian Angel or Zhonya's. */
const MANY_PHYSICAL_DIVERS = 3;
/**
 * A resist still protects a little, so it is only skipped when that costs at
 * most this many WPA points.
 */
export const MAX_RESIST_COST = 1;

export type ItemFitLabel =
    | "AS allies"
    | "AP carry"
    | "AP allies"
    | "anti-heal"
    | "vs shields"
    | "vs crit"
    | "vs attacks"
    | "vs CC"
    | "vs AP"
    | "vs dive";

export type ItemFit =
    | {
          verdict: "skip";
          reason: string;
          /** Most WPA the skip may give up. No limit when absent. */
          maxCost?: number;
      }
    | { verdict: "good"; label: ItemFitLabel };

type Member = {
    key: string;
    role: Role;
    traits: ChampionTraits;
    threat: ChampionThreat;
    magicShare: number;
    physicalShare: number;
    tank: boolean;
};

export type DraftFit = {
    /** The champion the build is for. */
    championKey: string;
    role: Role;
    allies: Member[];
    alliesKnown: boolean;
    enemies: Member[];
    enemiesKnown: boolean;
    enemyDamage: EnemyProfile;
};

type DamageSplit = { physical: number; magic: number; true: number };

/**
 * The draft as the item rules see it. `ownTeam` includes the champion itself,
 * which is not counted among its allies.
 */
export function draftFit(input: {
    championKey: string;
    role: Role;
    ownTeam: ReadonlyMap<Role, string>;
    enemyTeam: ReadonlyMap<Role, string>;
    enemyDamage: EnemyProfile;
    damageOf: (key: string, role: Role) => DamageSplit | undefined;
    /** Data Dragon classes of a champion. */
    tagsOf: (key: string) => string[];
}): DraftFit {
    const members = (team: ReadonlyMap<Role, string>) =>
        [...team].flatMap(([role, key]): Member[] => {
            const traits = championTraits(key);
            const threat = championThreat(key);
            const damage = input.damageOf(key, role);
            const total = damage
                ? damage.physical + damage.magic + damage.true
                : 0;
            // A champion we know too little about keeps its team incomplete.
            if (!traits || !threat || !damage || total <= 0) return [];
            return [
                {
                    key,
                    role,
                    traits,
                    threat,
                    magicShare: damage.magic / total,
                    physicalShare: damage.physical / total,
                    tank: input.tagsOf(key)[0] === "Tank",
                },
            ];
        });
    const allies = members(input.ownTeam).filter(
        (m) => m.key !== input.championKey,
    );
    const enemies = members(input.enemyTeam);
    return {
        championKey: input.championKey,
        role: input.role,
        allies,
        alliesKnown: allies.length === 4,
        enemies,
        enemiesKnown: enemies.length === 5,
        enemyDamage: input.enemyDamage,
    };
}

const ARDENT_CENSER = 3504;
const BANDLEPIPES = 2524;
const STAFF_OF_FLOWING_WATER = 6616;
const ABYSSAL_MASK = 8020;
const BLOODLETTERS_CURSE = 8010;
const MIKAELS_BLESSING = 3222;
const MORTAL_REMINDER = 3033;
const MORELLONOMICON = 3165;
const CHEMPUNK_CHAINSWORD = 6609;
const THORNMAIL = 3075;
const SERPENTS_FANG = 6695;
const RANDUINS_OMEN = 3143;
const FROZEN_HEART = 3110;
const FORCE_OF_NATURE = 4401;
const DEATHS_DANCE = 6333;
const GUARDIAN_ANGEL = 3026;
const ZHONYAS_HOURGLASS = 3157;
const KNIGHTS_VOW = 3109;
const MERCURIAL_SCIMITAR = 3139;
const MERCURYS_TREADS = 3111;
/** Mercury's Treads after their upgrade. */
const CHAINLACED_CRUSHERS = 3173;

const BRAUM = "201";
const GALIO = "3";
const GNAR = "150";
const KASSADIN = "38";

/** Bought for their active or passive more than for the resist. */
const RESIST_IS_SECONDARY: ReadonlySet<number> = new Set([
    GUARDIAN_ANGEL,
    ZHONYAS_HOURGLASS,
    KNIGHTS_VOW,
    MERCURIAL_SCIMITAR,
]);

const count = <T>(list: T[], test: (item: T) => boolean) =>
    list.filter(test).length;
const enemies = (n: number) => `${n} ${n === 1 ? "enemy" : "enemies"}`;
const pct = (share: number) => `${Math.round(share * 100)}%`;

const attackSpeedUsers = (team: Member[]) =>
    count(team, (m) => m.traits.attackSpeed >= 2);
/** Nobody uses attack speed well, and at most one champion uses it a little. */
const noAttackSpeedUse = (team: Member[]) =>
    attackSpeedUsers(team) === 0 &&
    count(team, (m) => m.traits.attackSpeed === 1) < 2;
const isMagicDealer = (m: Member) => !m.tank && m.magicShare >= MOSTLY;
const isAttacker = (m: Member) => m.traits.attackSpeed >= 2 || m.traits.crit;
const isPhysicalDiver = (m: Member) =>
    m.threat.damage === "all-in" && m.physicalShare >= MOSTLY;

const skip = (reason: string, maxCost?: number): ItemFit => ({
    verdict: "skip",
    reason,
    ...(maxCost === undefined ? {} : { maxCost }),
});
const good = (label: ItemFitLabel): ItemFit => ({ verdict: "good", label });

/** Rules for single items. An item without an entry has no rule of its own. */
function namedItemFit(id: number, draft: DraftFit): ItemFit | undefined {
    const { allies, enemies: foes } = draft;
    const healing = foes.reduce((sum, m) => sum + m.traits.healing, 0);
    const strongCc = count(foes, (m) => m.threat.cc === "strong");

    switch (id) {
        case ARDENT_CENSER:
        case BANDLEPIPES:
            if (
                attackSpeedUsers(allies) >= 2 ||
                allies.some((m) => m.traits.attackSpeed === 3)
            )
                return good("AS allies");
            // Bandlepipes helps allies set off Braum's own passive.
            if (id === BANDLEPIPES && draft.championKey === BRAUM) return;
            if (draft.alliesKnown && noAttackSpeedUse(allies))
                return skip("no ally makes good use of attack speed");
            return;
        case STAFF_OF_FLOWING_WATER:
            // Its own user keeps the ability power, so it is never skipped.
            return allies.some(
                (m) => m.role === Role.Bottom && isMagicDealer(m),
            )
                ? good("AP carry")
                : undefined;
        case ABYSSAL_MASK: {
            const magic = count(allies, isMagicDealer);
            if (magic >= 2) return good("AP allies");
            const ownDamage =
                draft.championKey === GALIO || draft.championKey === KASSADIN;
            if (draft.alliesKnown && magic === 0 && !ownDamage)
                return skip("no ally deals mostly magic damage");
            return;
        }
        case BLOODLETTERS_CURSE:
            return count(allies, isMagicDealer) >= 2
                ? good("AP allies")
                : undefined;
        case MORTAL_REMINDER:
        case MORELLONOMICON:
        case CHEMPUNK_CHAINSWORD:
            if (healing >= 2) return good("anti-heal");
            if (draft.enemiesKnown)
                return skip("the enemy team has little healing to cut");
            return;
        case THORNMAIL:
            if (healing >= 2 && count(foes, isAttacker) >= 2)
                return good("anti-heal");
            if (draft.enemiesKnown && !foes.some(isAttacker))
                return skip("no enemy relies on basic attacks");
            return;
        case SERPENTS_FANG:
            if (foes.some((m) => m.traits.shields)) return good("vs shields");
            if (draft.enemiesKnown)
                return skip("no enemy relies on large shields");
            return;
        case MIKAELS_BLESSING:
            if (strongCc >= MANY_STRONG_CC) return good("vs CC");
            if (draft.enemiesKnown && foes.every((m) => m.threat.cc === "none"))
                return skip("no enemy has crowd control it can remove");
            return;
        case RANDUINS_OMEN:
            if (count(foes, (m) => m.traits.crit) >= 2) return good("vs crit");
            if (
                draft.enemiesKnown &&
                draft.championKey !== GNAR &&
                !foes.some((m) => m.traits.crit)
            )
                return skip("no enemy usually builds critical strike");
            return;
        case FROZEN_HEART:
            return attackSpeedUsers(foes) >= 2 ? good("vs attacks") : undefined;
        case FORCE_OF_NATURE:
            return count(foes, isMagicDealer) >= 2 ? good("vs AP") : undefined;
        case GUARDIAN_ANGEL:
        case ZHONYAS_HOURGLASS:
            return count(foes, isPhysicalDiver) >= MANY_PHYSICAL_DIVERS
                ? good("vs dive")
                : undefined;
        case MERCURYS_TREADS:
        case CHAINLACED_CRUSHERS:
            return strongCc >= MANY_STRONG_CC ? good("vs CC") : undefined;
        default:
            return;
    }
}

/** Armor against little physical damage, or magic resist against little magic. */
function resistFit(
    id: number,
    tags: string[],
    draft: DraftFit,
    stage: ItemStage,
): ItemFit | undefined {
    const armor = tags.includes("Armor");
    const magicResist = tags.includes("SpellBlock");
    if (armor === magicResist || RESIST_IS_SECONDARY.has(id)) return;
    if (!draft.enemiesKnown) return;

    // Early resists are bought for the lane, not for the whole team.
    const opponent =
        stage === "first" || stage === "boots"
            ? draft.enemies.find((m) => m.role === draft.role)
            : undefined;
    if (armor) {
        if (opponent && opponent.physicalShare >= MOSTLY) return;
        const share = draft.enemyDamage.physicalShare;
        const limit =
            id === DEATHS_DANCE ? VERY_LOW_PHYSICAL_SHARE : LOW_PHYSICAL_SHARE;
        return share <= limit
            ? skip(
                  `only ${pct(share)} of the enemy damage is physical`,
                  MAX_RESIST_COST,
              )
            : undefined;
    }
    if (opponent && opponent.magicShare >= MOSTLY) return;
    const share = draft.enemyDamage.magicShare;
    if (share > LOW_MAGIC_SHARE) return;
    const cc = count(draft.enemies, (m) => m.threat.cc === "strong");
    const tenacity = id === MERCURYS_TREADS || id === CHAINLACED_CRUSHERS;
    return skip(
        `only ${pct(share)} of the enemy damage is magic${tenacity ? `, and ${cc === 0 ? "no enemy has" : `${enemies(cc)} ${cc === 1 ? "has" : "have"}`} strong crowd control` : ""}`,
        MAX_RESIST_COST,
    );
}

/**
 * How item `id` (the game's id) suits the draft when bought at `stage`.
 * Undefined when no rule applies. `tags` are its Data Dragon tags.
 */
export function itemFit(
    id: number,
    tags: string[],
    draft: DraftFit,
    stage: ItemStage,
): ItemFit | undefined {
    const named = namedItemFit(id, draft);
    if (named?.verdict === "skip") return named;
    // Tenacity is reason enough to buy Mercury's Treads into physical damage.
    if (named?.label === "vs CC") return named;
    return resistFit(id, tags, draft, stage) ?? named;
}

export type ItemSkip = { reason: string; maxCost?: number };
/** Why an item should be skipped at a stage; undefined when it should not. */
export type SkipsItem = (id: number, stage: ItemStage) => ItemSkip | undefined;

/**
 * The items of one stage that are passed over, with the reason. Nothing is
 * skipped without a reliable item to take its place, nor when that item's WPA
 * is lower by more than the rule allows.
 */
export function skippedItems(
    stats: RankedWpa[],
    stage: ItemStage,
    skips: SkipsItem,
): Map<number, string> {
    const flagged = new Map(
        stats.flatMap((s) => {
            const found = skips(s.id, stage);
            return found ? [[s.id, { ...found, wpa: s.wpa }] as const] : [];
        }),
    );
    const next = pickBest(stats.filter((s) => !flagged.has(s.id)));
    if (!next || next.fallback) return new Map();
    return new Map(
        [...flagged]
            .filter(
                ([, f]) =>
                    f.maxCost === undefined ||
                    f.wpa - next.stat.wpa <= f.maxCost,
            )
            .map(([id, f]) => [id, f.reason]),
    );
}
