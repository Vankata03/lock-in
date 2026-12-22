// Lane tips for the Matchup view, written for this app from two public
// YouTube guides by TheRealRaven (see TIP_SOURCES). They are short summaries
// in our own words, not transcripts. Cooldowns and ranges are the ones the
// guides give for early December 2026; balance patches can change them.
//
// Keys are normalized champion names (`normalizeChampionName`).
import { normalizeChampionName } from "../overlay/enemy-fit-items";

export const TIP_SOURCES = {
    carries: {
        label: "TheRealRaven, How to Beat Every ADC In League",
        url: "https://www.youtube.com/watch?v=37ynidQoMUM",
    },
    supports: {
        label: "TheRealRaven, The Only Support Matchup Guide You'll Ever Need",
        url: "https://www.youtube.com/watch?v=D7DemQewZqM",
    },
} as const;

export type TipSource = keyof typeof TIP_SOURCES;

/** How to play against each bot lane carry. */
export const CARRY_TIPS: Record<string, readonly string[]> = {
    aphelios: [
        "He has no gun abilities at level 1, so trade before he reaches level 2.",
        "Red plus white guns win long fights. Back off until one of them runs out of ammo.",
        "The purple gun slows you even from his off hand, and that slow can turn into a root.",
    ],
    ashe: [
        "Stand behind minions while Volley (W) is up. It has an 18 s cooldown at level 1, so step in right after it.",
        "She has no dash, and no stun before level 6.",
        "Her arrow's explosion also hits people next to you, so do not stand on top of your support. The stun is shorter when she fires from close range.",
    ],
    caitlyn: [
        "Attacks from inside a brush charge Headshot twice as fast. Do not trade while she stands in one.",
        "Her net (E, 16 s) is her only escape. Go in once it is used.",
        "A trap roots for 1.5 s and lets her Headshot from twice the range, so never walk back over one.",
    ],
    corki: [
        "Walk out of the cone in front of him (E). It shreds armor and magic resist for 4 s and then has a 12 s cooldown: fight then.",
        "Every third rocket of his ultimate is the big one. Save your sidestep for it.",
    ],
    draven: [
        "His axes land on a marker you can see. Aim skill shots there, because he has to walk to it.",
        "Hold your dash while Stand Aside (E) is up. It knocks you out of the dash.",
        "Early Plated Steelcaps take a lot out of his trades.",
    ],
    ezreal: [
        "Stay behind minions so Mystic Shot (Q) cannot reach you.",
        "Arcane Shift (E) has a 26 s cooldown at rank 1, but every Q that lands shortens it. Punish right after he uses it.",
    ],
    hwei: [
        "He is very weak at levels 1 to 3, so take the lane then. Abilities under one key share a cooldown of about 12 s.",
        "When you are low, stand near minions. His finisher does extra damage to isolated or immobile targets.",
    ],
    jhin: [
        "Count his four shots and trade during the 2.5 s reload.",
        "Deadly Flourish (W) roots only when his mark is above you. Without the mark you can take it.",
        "From level 6, do not stay in a long lane with low health and no dash.",
    ],
    jinx: [
        "She is usually behind in lane, so push your lead early.",
        "Her traps (E) need about half a second to arm. Keep walking through instead of stopping.",
        "Back off after she gets a takedown: her passive speed wins the next fight.",
    ],
    kaisa: [
        "Stay near minions. Icathian Rain (Q) splits its missiles between all targets.",
        "She trades poorly early. Short fights at range are good for you.",
        "She can ult to anyone who got a plasma stack in the last 4 s, and her support's crowd control adds stacks too.",
    ],
    kalista: [
        "She depends on her support. Trade when they are apart.",
        "Do not stand behind a minion full of spears. Pierce (Q) passes the spears on and Rend (E) pulls them out.",
        "Running lets her hop after you. Turn and fight up close instead.",
    ],
    karthus: [
        "Wall of Pain (W, 15 s) is his only crowd control.",
        "Never trade one for one. He keeps casting for about 7 s after he dies.",
        "He is dangerous at levels 1 to 3 next to an engage support with Exhaust.",
    ],
    kogmaw: [
        "He is very weak early. Push and trade.",
        "Bio-Arcane Barrage (W) gives him range for 8 s. Back off until it ends, then trade.",
        "His ultimate does about double damage once you are under 40% health.",
    ],
    lucian: [
        "With Nami or Milio, step back while he has their buff and come forward when it is gone.",
        "Relentless Pursuit (E) has a 16 s cooldown early. That is your window.",
        "He cannot dash while Piercing Light (Q) is casting, which is a good moment to engage.",
    ],
    lux: [
        "Keep two minions between you and her. Light Binding (Q) stops on the second target.",
        "She sets up Q with the slow from E. Trade after E is used.",
    ],
    mel: [
        "Her damage builds up on you and then executes. Back off for about 5 s to clear it.",
        "Her shield (W) destroys or returns projectiles. Hold your main ability until it is down.",
        "The root (E, 11 s) is much shorter up close.",
    ],
    missfortune: [
        "Do not stand behind the minion she is about to kill. Double Up (Q) bounces to you.",
        "Her strong hit applies only to a new target, so long trades suit you better than short ones.",
        "Walk sideways out of Bullet Time (R), not straight back.",
    ],
    nilah: [
        "Her W makes basic attacks miss for 2.25 s. Use abilities or walk away.",
        "Fight after both E dashes are used.",
        "Her ultimate spins for 1 s before it pulls you in. Save your dash for it.",
    ],
    samira: [
        "She loses early poke trades, so make her pay for every last hit.",
        "Blade Whirl (W) blocks projectiles only.",
        "Only hard crowd control stops her ultimate. Save yours for it.",
    ],
    sivir: [
        "Bait Spell Shield (E, 24 s) with a cheap ability before you use an important one.",
        "Ricochet (W) bounces off the wave, so do not trade next to your minions.",
    ],
    smolder: [
        "He is very weak before 25 stacks. Take the lane before that.",
        "After 25 stacks his Q splashes. Step away from the minion he is aiming at.",
        "His flight (E) has a 24 s cooldown.",
    ],
    swain: [
        "From level 6, avoid long fights: walk out of his ultimate's range.",
        "Nevermove (E, 12 s) explodes on its way back, on minions too, so do not stand beside your wave.",
    ],
    syndra: [
        "Scatter the Weak (E, about 18 s) is her only stun. Trade while it is down.",
        "Spheres stay for 6 s. Do not stand in line with her and a sphere.",
    ],
    tristana: [
        "Stay away from low-health minions. They explode when she kills them.",
        "She is short on range early, so poke her.",
        "Landing her jump adds a charge to the bomb. Stop the jump or dash away before it goes off.",
    ],
    twitch: [
        "Do not face-check unwarded brush, above all at level 1.",
        "When he comes out of stealth, back off for about 6 s, then trade while Ambush (Q) is on cooldown.",
    ],
    varus: [
        "Last-hit from the side of the wave so you have room to dodge Piercing Arrow (Q). He pokes you on every last hit.",
        "Hail of Arrows (E, 18 s) is his only slow before level 6.",
        "That area also cuts healing, so leave it before you heal.",
    ],
    vayne: [
        "Her wave clear is weak. Push her under her turret.",
        "Stay away from walls from level 2.",
        "She can Condemn and then Flash to change the angle, so a wall behind you to the side counts as well.",
    ],
    velkoz: [
        "Tectonic Disruption (E, 12 s) is his only stun. Go in after it.",
        "Back off at two passive stacks. The third one does the true damage.",
        "When his Q slows you, move sideways.",
    ],
    viktor: [
        "He is weak at levels 1 to 3 and only wins short trades. Keep fighting after his shield and charged attack.",
        "Gravity Field (W) needs well over a second to stun. Walk out at once.",
    ],
    xayah: [
        "She has no root at level 1. Trade hard then.",
        "The root needs three feathers. Q leaves two and her next attack adds the third, so step sideways after Q.",
        "Her ultimate makes her untargetable for 1.5 s. Make her use it before your big abilities.",
    ],
    yasuo: [
        "He is weak at level 1, but respect the level 2 and 3 all-in next to a knock-up support.",
        "Wind Wall (W) has a long cooldown. Save key skill shots until it is gone.",
        "Keep the wave close to your turret.",
    ],
    yunara: [
        "Do not trade at levels 1 and 2 while her Q is charged.",
        "Her Q lasts 5 s. She is weak right after it, above all at levels 3 to 5.",
        "Her ultimate refreshes E and W, so expect both twice.",
    ],
    zeri: [
        "She wants short trades before level 6. When she dashes in, stay and fight longer.",
        "Without her dash (E), Q hits only the first target, so minions protect you.",
        "Her dash travels far only along walls. Start fights in the open.",
    ],
    ziggs: [
        "Stay away from the minions he is hitting. Most of his damage is splash.",
        "Satchel Charge (W) is his only escape. Root or stun him first, then use your burst.",
        "Engage supports beat him at levels 2 to 5.",
    ],
};

export type SupportType =
    | "enchanter"
    | "engage"
    | "warden"
    | "hook"
    | "mage"
    | "offRole";

export const SUPPORT_TYPE_LABEL: Record<SupportType, string> = {
    enchanter: "Enchanter",
    engage: "Engage",
    warden: "Warden",
    hook: "Hook",
    mage: "Mage",
    offRole: "Fighter support",
};

/** What to expect from each kind of support. */
export const SUPPORT_TYPE_TIPS: Record<SupportType, readonly string[]> = {
    enchanter: [
        "They keep their carry alive and win long fights. Force the shield or heal first, then commit.",
    ],
    engage: [
        "They want the level 2 all-in, which comes on the ninth minion. Reach it first or step back.",
        "Fight right after their engage misses.",
    ],
    warden: [
        "They lose lane and win long games. Press early.",
        "Each one has an ability that cancels your first move. Bait it before you commit.",
    ],
    hook: [
        "Stand behind minions. The hook stops on the first unit it hits.",
        "A missed hook is your window to trade.",
    ],
    mage: [
        "They win by poke and have no escape, so an engage beats them.",
        "Do not stand in line with your support. One skill shot then hits both of you.",
    ],
    offRole: [
        "They are strongest at level 2. Do not fight them there.",
        "Stay behind your minions. They often win lane and still lose the game later.",
    ],
};

export const SUPPORT_TYPES: Record<string, SupportType> = {
    lulu: "enchanter",
    nami: "enchanter",
    milio: "enchanter",
    janna: "enchanter",
    soraka: "enchanter",
    sona: "enchanter",
    karma: "enchanter",
    renataglasc: "enchanter",
    leona: "engage",
    alistar: "engage",
    rell: "engage",
    rakan: "engage",
    nautilus: "engage",
    maokai: "engage",
    braum: "warden",
    poppy: "warden",
    taric: "warden",
    tahmkench: "warden",
    shen: "warden",
    blitzcrank: "hook",
    thresh: "hook",
    morgana: "hook",
    pyke: "hook",
    lux: "mage",
    velkoz: "mage",
    seraphine: "mage",
    zilean: "mage",
    neeko: "mage",
    pantheon: "offRole",
    camille: "offRole",
    sylas: "offRole",
    elise: "offRole",
};

/** Facts about single supports, shown before the tips for their type. */
export const SUPPORT_TIPS: Record<string, readonly string[]> = {
    bard: [
        "Tempered Fate (R) freezes everyone in it for 2.5 s, his own team too.",
    ],
    blitzcrank: ["The hook reaches about 1,100 units, longer than it looks."],
    braum: ["His shield (E) blocks projectiles for up to 4 s. Wait it out."],
    leona: [
        "Zenith Blade (E) into Shield of Daybreak (Q) holds you for about 1.5 s. Stay out of E range while she can follow up.",
    ],
    morgana: ["Dark Binding (Q) roots for up to 3 s from 1,300 units away."],
    nautilus: [
        "His hook stops on the first unit it hits, so minions protect you.",
    ],
    pyke: ["His ultimate executes. Leave the fight before you get low."],
    yuumi: ["She loses to hooks and hard engage, so force fights early."],
};

export type LaneTips = {
    source: TipSource;
    supportType?: SupportType;
    tips: readonly string[];
};

/**
 * Our tips against `championName` in the bottom lane. Some champions are both
 * carry and support (Lux, Vel'Koz), so the caller says which one they are.
 * Null when there are none.
 */
export function laneTips(
    championName: string,
    as: "carry" | "support",
): LaneTips | null {
    const key = normalizeChampionName(championName);
    const carry = CARRY_TIPS[key];
    if (as === "carry")
        return carry ? { source: "carries", tips: carry } : null;

    const supportType = SUPPORT_TYPES[key];
    const tips = [
        ...(SUPPORT_TIPS[key] ?? []),
        ...(supportType ? SUPPORT_TYPE_TIPS[supportType] : []),
    ];
    if (tips.length > 0) return { source: "supports", supportType, tips };
    return carry ? { source: "carries", tips: carry } : null;
}
