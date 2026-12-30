import { describe, expect, test } from "bun:test";
import { ROLES, Role } from "../models/Role";
import { STRONG_HEALERS } from "../overlay/enemy-fit-items";
import { buildItemSet, recommendedItemPath } from "./apply";
import { LISTED_CHAMPIONS } from "./champion-threats";
import { championTraits } from "./champion-traits";
import { enemyProfile } from "./enemy-fit";
import { draftFit, itemFit, skippedItems } from "./item-fit";
import type { ItemStage, ItemWpaByStage, RankedWpa } from "./wpa";

type Damage = "AD" | "AP";
/** Key, main damage type and whether Data Dragon calls it a tank. */
const C = {
    Ahri: ["103", "AP"],
    Amumu: ["32", "AP", true],
    Azir: ["268", "AP"],
    Braum: ["201", "AP", true],
    Brand: ["63", "AP"],
    Caitlyn: ["51", "AD"],
    Darius: ["122", "AD"],
    DrMundo: ["36", "AD", true],
    Ezreal: ["81", "AD"],
    Galio: ["3", "AP"],
    Garen: ["86", "AD"],
    Gnar: ["150", "AD"],
    Jhin: ["202", "AD"],
    Jinx: ["222", "AD"],
    Karthus: ["30", "AP"],
    Kayle: ["10", "AP"],
    LeeSin: ["64", "AD"],
    Lucian: ["236", "AD"],
    Lulu: ["117", "AP"],
    Malphite: ["54", "AP", true],
    Nami: ["267", "AP"],
    Orianna: ["61", "AP"],
    Pantheon: ["80", "AD"],
    Rumble: ["68", "AP"],
    Syndra: ["134", "AP"],
    Talon: ["91", "AD"],
    Xerath: ["101", "AP"],
    Yasuo: ["157", "AD"],
    Zed: ["238", "AD"],
    Ziggs: ["115", "AP"],
    Unknown: ["99999", "AP"],
} as const satisfies Record<string, readonly [string, Damage, boolean?]>;
type Name = keyof typeof C;
const byKey = new Map(Object.values(C).map((c) => [c[0] as string, c]));

const damageOf = (key: string) =>
    byKey.get(key)?.[1] === "AD"
        ? { physical: 90, magic: 5, true: 5 }
        : { physical: 5, magic: 90, true: 5 };
const tagsOf = (key: string) => (byKey.get(key)?.[2] ? ["Tank"] : ["Mage"]);

/** Teams are listed from top to support; "" is a pick not made yet. */
const comp = (names: (Name | "")[]) =>
    new Map(
        ROLES.flatMap((role) => {
            const name = names[role];
            return name ? [[role, C[name][0] as string] as const] : [];
        }),
    );

function draft(role: Role, own: (Name | "")[], enemy: (Name | "")[]) {
    const enemyTeam = comp(enemy);
    const damage = { physical: 0, magic: 0, true: 0 };
    for (const key of enemyTeam.values()) {
        const d = damageOf(key);
        damage.physical += d.physical;
        damage.magic += d.magic;
        damage.true += d.true;
    }
    return draftFit({
        championKey: C[own[role] as Name][0],
        role,
        ownTeam: comp(own),
        enemyTeam,
        enemyDamage: enemyProfile(damage, [...enemyTeam.values()].map(tagsOf)),
        damageOf,
        tagsOf,
    });
}

const ITEM = {
    ardent: [3504],
    bandlepipes: [2524, "Armor", "SpellBlock"],
    staff: [6616],
    abyssal: [8020, "SpellBlock"],
    bloodletters: [8010],
    mikaels: [3222],
    mortal: [3033],
    morello: [3165],
    thornmail: [3075, "Armor"],
    serpents: [6695],
    randuins: [3143, "Armor"],
    frozenHeart: [3110, "Armor"],
    sunfire: [3068, "Armor"],
    deathsDance: [6333, "Armor"],
    guardianAngel: [3026, "Armor"],
    zhonyas: [3157, "Armor"],
    kaenic: [2504, "SpellBlock"],
    forceOfNature: [4401, "SpellBlock"],
    jaksho: [6665, "Armor", "SpellBlock"],
    steelcaps: [3047, "Boots", "Armor"],
    mercurys: [3111, "Boots", "SpellBlock"],
    infinityEdge: [3031],
} as const satisfies Record<string, readonly [number, ...string[]]>;

const verdict = (
    item: keyof typeof ITEM,
    d: ReturnType<typeof draft>,
    stage: ItemStage = "third",
) => {
    const [id, ...tags] = ITEM[item];
    const fit = itemFit(id, tags, d, stage);
    return fit?.verdict === "good" ? fit.label : fit?.verdict;
};

const MIXED: Name[] = ["Darius", "LeeSin", "Ahri", "Jinx", "Nami"];
const ALL_AP: Name[] = ["Rumble", "Karthus", "Orianna", "Ziggs", "Xerath"];
const ALL_AD: Name[] = ["Darius", "LeeSin", "Zed", "Caitlyn", "Pantheon"];

describe("champion traits", () => {
    test("every trait belongs to a listed champion", () => {
        expect(championTraits("99999")).toBeUndefined();
        for (const key of LISTED_CHAMPIONS)
            expect(championTraits(key)).toBeDefined();
    });

    test("damage type does not decide attack speed", () => {
        expect(championTraits(C.Kayle[0])?.attackSpeed).toBe(3);
        expect(championTraits(C.Azir[0])?.attackSpeed).toBe(2);
        expect(championTraits(C.Jhin[0])?.attackSpeed).toBe(0);
    });

    test("covers the healers the overlay knows", () => {
        const heals = LISTED_CHAMPIONS.filter(
            (key) => championTraits(key)!.healing > 0,
        );
        expect(heals.length).toBeGreaterThanOrEqual(STRONG_HEALERS.length);
    });
});

describe("items that depend on allies", () => {
    const lulu = (...allies: (Name | "")[]) =>
        draft(Role.Support, [...allies, "Lulu"], MIXED);

    const cases: [string, (Name | "")[], string | undefined][] = [
        ["AP bot, AP team", ["Rumble", "Karthus", "Ahri", "Ziggs"], "skip"],
        ["Jhin and mages", ["Rumble", "Karthus", "Ahri", "Jhin"], "skip"],
        ["one weak user", ["Rumble", "Karthus", "Ahri", "Ezreal"], "skip"],
        ["Jinx", ["Rumble", "Karthus", "Ahri", "Jinx"], "AS allies"],
        [
            "AP team with Kayle",
            ["Kayle", "Karthus", "Ahri", "Ziggs"],
            "AS allies",
        ],
        ["Azir alone", ["Rumble", "Karthus", "Azir", "Ziggs"], undefined],
        [
            "Azir and Caitlyn",
            ["Rumble", "Karthus", "Azir", "Caitlyn"],
            "AS allies",
        ],
        ["ADC not picked", ["Rumble", "Karthus", "Ahri", ""], undefined],
        [
            "champion not listed",
            ["Rumble", "Karthus", "Ahri", "Unknown"],
            undefined,
        ],
    ];
    test.each(cases)("Ardent Censer: %s", (_, allies, expected) => {
        expect(verdict("ardent", lulu(...allies))).toBe(expected as never);
    });

    test("Bandlepipes follows the same rule, except on Braum", () => {
        const mages: Name[] = ["Rumble", "Karthus", "Ahri", "Ziggs"];
        const pipes = (support: Name) =>
            verdict(
                "bandlepipes",
                draft(Role.Support, [...mages, support], MIXED),
            );
        expect(pipes("Amumu")).toBe("skip");
        expect(pipes("Braum")).toBeUndefined();
    });

    test("Staff of Flowing Water is labelled for an AP bot, never skipped", () => {
        const allies: Name[] = ["Darius", "LeeSin", "Zed"];
        expect(verdict("staff", lulu(...allies, "Ziggs"))).toBe("AP carry");
        expect(verdict("staff", lulu(...allies, "Jinx"))).toBeUndefined();
    });

    test("magic damage items look at other magic dealers, not tanks", () => {
        const amumu = (top: Name, mid: Name) =>
            draft(Role.Jungle, [top, "Amumu", mid, "Jinx", "Pantheon"], ALL_AP);
        expect(verdict("abyssal", amumu("Malphite", "Zed"))).toBe("skip");
        expect(verdict("abyssal", amumu("Garen", "Ahri"))).toBeUndefined();
        expect(verdict("abyssal", amumu("Rumble", "Ahri"))).toBe("AP allies");
        expect(verdict("bloodletters", amumu("Garen", "Zed"))).toBeUndefined();
        const galio = draft(
            Role.Middle,
            ["Garen", "LeeSin", "Galio", "Jinx", "Pantheon"],
            ALL_AP,
        );
        expect(verdict("abyssal", galio)).toBeUndefined();
    });
});

describe("items that depend on enemies", () => {
    const garen = (...enemy: (Name | "")[]) =>
        draft(Role.Top, ["Garen", "LeeSin", "Ahri", "Jinx", "Lulu"], enemy);

    test("anti-heal needs one main healer or two partial ones", () => {
        const none = garen("Darius", "LeeSin", "Ahri", "Jinx", "Pantheon");
        const nami = garen(...MIXED);
        const mundo = garen("DrMundo", "LeeSin", "Ahri", "Jinx", "Pantheon");
        for (const item of ["mortal", "morello"] as const) {
            expect(verdict(item, none)).toBe("skip");
            expect(verdict(item, nami)).toBe("skip");
            expect(verdict(item, mundo)).toBe("anti-heal");
        }
    });

    test("Serpent's Fang needs shields", () => {
        expect(verdict("serpents", garen(...MIXED))).toBe("skip");
        expect(
            verdict(
                "serpents",
                garen("Darius", "LeeSin", "Ahri", "Jinx", "Lulu"),
            ),
        ).toBe("vs shields");
    });

    test("Randuin's Omen needs critical strike, except on Gnar", () => {
        const noCrit: Name[] = [
            "Darius",
            "LeeSin",
            "Zed",
            "Ezreal",
            "Pantheon",
        ];
        expect(verdict("randuins", garen(...noCrit))).toBe("skip");
        expect(verdict("randuins", garen(...MIXED))).toBeUndefined();
        expect(
            verdict(
                "randuins",
                garen("Darius", "LeeSin", "Yasuo", "Jinx", "Nami"),
            ),
        ).toBe("vs crit");
        const gnar = draft(
            Role.Top,
            ["Gnar", "LeeSin", "Ahri", "Jinx", "Lulu"],
            noCrit,
        );
        expect(verdict("randuins", gnar)).toBeUndefined();
    });

    test("Thornmail needs someone who attacks", () => {
        expect(
            verdict(
                "thornmail",
                garen("Darius", "LeeSin", "Zed", "Ezreal", "Pantheon"),
            ),
        ).toBe("skip");
        expect(verdict("thornmail", garen(...ALL_AD))).toBeUndefined();
    });

    test("Mikael's Blessing needs crowd control it can remove", () => {
        const lulu = (enemy: Name[]) =>
            draft(
                Role.Support,
                ["Garen", "LeeSin", "Ahri", "Jinx", "Lulu"],
                enemy,
            );
        expect(
            verdict(
                "mikaels",
                lulu(["Darius", "LeeSin", "Zed", "Ezreal", "Nami"]),
            ),
        ).toBe("skip");
        expect(
            verdict(
                "mikaels",
                lulu(["Darius", "Amumu", "Ahri", "Ezreal", "Nami"]),
            ),
        ).toBe("vs CC");
    });

    test("labels for dive and attack speed", () => {
        const dive = garen("Darius", "LeeSin", "Talon", "Jinx", "Nami");
        expect(verdict("guardianAngel", dive)).toBe("vs dive");
        expect(verdict("zhonyas", dive)).toBe("vs dive");
        expect(verdict("guardianAngel", garen(...ALL_AP))).toBeUndefined();
        expect(
            verdict(
                "frozenHeart",
                garen("Darius", "LeeSin", "Yasuo", "Jinx", "Nami"),
            ),
        ).toBe("vs attacks");
    });

    test("nothing is skipped until all five enemies are known", () => {
        const partial = garen("Rumble", "Karthus", "Orianna", "Ziggs", "");
        for (const item of [
            "mortal",
            "serpents",
            "sunfire",
            "randuins",
        ] as const)
            expect(verdict(item, partial)).toBeUndefined();
    });

    test("an item without a rule is left alone", () => {
        for (const enemy of [ALL_AP, ALL_AD, MIXED])
            expect(verdict("infinityEdge", garen(...enemy))).toBeUndefined();
    });
});

describe("resists", () => {
    const garen = (enemy: Name[]) =>
        draft(Role.Top, ["Garen", "LeeSin", "Ahri", "Jinx", "Lulu"], enemy);

    test("armor into magic damage, magic resist into physical damage", () => {
        expect(verdict("sunfire", garen(ALL_AP))).toBe("skip");
        expect(verdict("kaenic", garen(ALL_AP))).toBeUndefined();
        expect(verdict("forceOfNature", garen(ALL_AP))).toBe("vs AP");
        expect(verdict("sunfire", garen(ALL_AD))).toBeUndefined();
        expect(verdict("kaenic", garen(ALL_AD))).toBe("skip");
        expect(verdict("kaenic", garen(MIXED))).toBeUndefined();
    });

    test("items with both resists or another purpose stay", () => {
        expect(verdict("jaksho", garen(ALL_AP))).toBeUndefined();
        expect(verdict("guardianAngel", garen(ALL_AP))).toBeUndefined();
        expect(verdict("zhonyas", garen(ALL_AP))).toBeUndefined();
    });

    test("Death's Dance is skipped later than other armor", () => {
        const oneAd = garen([
            "Darius",
            "Karthus",
            "Orianna",
            "Ziggs",
            "Xerath",
        ]);
        expect(verdict("sunfire", oneAd)).toBe("skip");
        expect(verdict("deathsDance", oneAd)).toBeUndefined();
        expect(verdict("deathsDance", garen(ALL_AP))).toBe("skip");
    });

    test("early resists may match the lane opponent", () => {
        const adLane = garen([
            "Darius",
            "Karthus",
            "Orianna",
            "Ziggs",
            "Xerath",
        ]);
        expect(verdict("sunfire", adLane, "first")).toBeUndefined();
        expect(verdict("steelcaps", adLane, "boots")).toBeUndefined();
        expect(verdict("sunfire", adLane, "second")).toBe("skip");
        expect(verdict("steelcaps", garen(ALL_AP), "boots")).toBe("skip");
    });

    test("Mercury's Treads stay into heavy crowd control", () => {
        const noCc: Name[] = ["Darius", "LeeSin", "Zed", "Ezreal", "Pantheon"];
        expect(verdict("mercurys", garen(noCc), "boots")).toBe("skip");
        const cc: Name[] = ["Darius", "LeeSin", "Jhin", "Lucian", "Pantheon"];
        // One strong champion is not enough, two are.
        expect(verdict("mercurys", garen(cc), "boots")).toBe("skip");
        expect(
            verdict(
                "mercurys",
                garen(["Darius", "Amumu", "Syndra", "Jhin", "Pantheon"]),
                "boots",
            ),
        ).toBe("vs CC");
    });
});

const stat = (
    id: number,
    wpa: number,
    confidence: RankedWpa["confidence"] = "high",
): RankedWpa => ({ id, wpa, occurrence: 5000, confidence });

describe("skippedItems", () => {
    const skips = (id: number) => (id === 1 ? { reason: "no use" } : undefined);

    test("needs a reliable item to take the place", () => {
        expect([
            ...skippedItems([stat(1, 2), stat(2, 1)], "first", skips).keys(),
        ]).toEqual([1]);
        expect(skippedItems([stat(1, 2)], "first", skips).size).toBe(0);
        expect(
            skippedItems(
                [stat(1, 2), { ...stat(2, 1, "low"), occurrence: 100 }],
                "first",
                skips,
            ).size,
        ).toBe(0);
    });

    test("respects the most a skip may cost", () => {
        const capped = (id: number) =>
            id === 1 ? { reason: "no use", maxCost: 1 } : undefined;
        const at = (next: number) =>
            skippedItems([stat(1, 2), stat(2, next)], "first", capped).size;
        expect(at(1.2)).toBe(1);
        expect(at(0.5)).toBe(0);
    });
});

describe("recommendedItemPath with skips", () => {
    const [ARDENT, REDEMPTION, MOONSTONE] = [3504, 3107, 6617];
    const second = [
        stat(ARDENT, 1.3),
        stat(REDEMPTION, 0.4),
        stat(MOONSTONE, 0.2),
    ];
    const skips = (id: number) =>
        id === ARDENT ? { reason: "no ally" } : undefined;

    test("takes the next best and keeps the skipped item's WPA", () => {
        const path = recommendedItemPath({ second }, {}, undefined, skips);
        expect(path.second).toEqual({
            stat: stat(REDEMPTION, 0.4),
            chosen: false,
            skipped: [{ stat: stat(ARDENT, 1.3), reason: "no ally" }],
        });
    });

    test("the player's pick is never skipped", () => {
        const path = recommendedItemPath(
            { second },
            { second: ARDENT },
            undefined,
            skips,
        );
        expect(path.second).toEqual({ stat: stat(ARDENT, 1.3), chosen: true });
    });

    test("a skipped item that would not have been picked is not reported", () => {
        const path = recommendedItemPath(
            { second: [stat(ARDENT, 0.1), stat(REDEMPTION, 0.4)] },
            {},
            undefined,
            skips,
        );
        expect(path.second?.skipped).toBeUndefined();
    });

    test("the item set offers no skipped item as a swap", () => {
        const items: ItemWpaByStage = {
            starter: [],
            first: [],
            boots: [],
            second,
            third: [],
            late: [stat(ARDENT, 1)],
        };
        const set = buildItemSet(
            {
                path: recommendedItemPath(items, {}, undefined, skips),
                items,
                skips,
            },
            { championId: 117, championName: "Lulu", patchLabel: "16.23" },
        );
        const ids = set.blocks.flatMap((b) => b.items.map((i) => i.id));
        expect(ids).toEqual([String(REDEMPTION), String(MOONSTONE)]);
    });
});
