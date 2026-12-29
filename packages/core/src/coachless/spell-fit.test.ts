import { describe, expect, test } from "bun:test";
import { ROLES, Role } from "../models/Role";
import { LISTED_CHAMPIONS, championThreat } from "./champion-threats";
import { CLEANSE, EXHAUST, skippedSpells, spellFits } from "./spell-fit";

const AHRI = "103";
const BLITZCRANK = "53";
const EZREAL = "81";
const LEONA = "89";
const MALPHITE = "54";
const MORDEKAISER = "82";
const NAMI = "267";
const VELKOZ = "161";
const VEIGAR = "45";
const YASUO = "157";
const ZED = "238";

/** Champions from top to support; undefined for one not picked yet. */
const team = (...keys: (string | undefined)[]) =>
    new Map(
        ROLES.flatMap((role) =>
            keys[role] === undefined ? [] : [[role, keys[role]] as const],
        ),
    );
const verdicts = (enemy: Map<Role, string>, role: Role = Role.Bottom) =>
    Object.fromEntries(
        spellFits(role, enemy).map((f) => [f.spellId, f.verdict]),
    );

describe("championThreat", () => {
    test("knock-ups, pulls and suppression alone are not cleansable", () => {
        expect(championThreat(MALPHITE)?.cc).toBe("none");
        expect(championThreat(NAMI)?.cc).toBe("none");
        expect(championThreat(LEONA)?.cc).toBe("strong");
    });

    test("the owner's ranged examples count as ranged", () => {
        for (const key of [EZREAL, "110", VEIGAR, VELKOZ])
            expect(championThreat(key)?.damage).toBe("ranged");
    });

    test("unknown champions have no entry", () => {
        expect(championThreat("99999")).toBeUndefined();
        expect(LISTED_CHAMPIONS.length).toBe(173);
    });
});

describe("spellFits", () => {
    test("skips Cleanse with at most one strong champion", () => {
        const one = team(MORDEKAISER, ZED, YASUO, EZREAL, LEONA);
        expect(verdicts(one)[CLEANSE]).toBe("skip");
        const two = team(MORDEKAISER, ZED, AHRI, EZREAL, LEONA);
        expect(verdicts(two)[CLEANSE]).toBe("good");
    });

    test("skips nothing before all five enemies are known", () => {
        const four = team(undefined, MALPHITE, VEIGAR, EZREAL, VELKOZ);
        expect(verdicts(four)).toEqual({ [CLEANSE]: "info" });
        expect(skippedSpells(spellFits(Role.Bottom, four)).size).toBe(0);
    });

    test("a champion missing from the list blocks a skip", () => {
        const unknown = team("99999", MALPHITE, YASUO, EZREAL, VELKOZ);
        expect(skippedSpells(spellFits(Role.Bottom, unknown)).size).toBe(0);
    });

    test("skips Exhaust against a ranged lane with at most one all-in", () => {
        const poke = team(MALPHITE, ZED, BLITZCRANK, EZREAL, VELKOZ);
        expect(verdicts(poke)[EXHAUST]).toBe("skip");
    });

    test("two all-in threats keep Exhaust, three make it a good fit", () => {
        const two = team(MORDEKAISER, ZED, MALPHITE, EZREAL, VELKOZ);
        expect(verdicts(two)[EXHAUST]).toBeUndefined();
        const three = team(MORDEKAISER, ZED, YASUO, EZREAL, VELKOZ);
        expect(verdicts(three)[EXHAUST]).toBe("good");
    });

    test("only for the Player as ADC", () => {
        const enemy = team(MORDEKAISER, ZED, YASUO, EZREAL, LEONA);
        expect(spellFits(Role.Middle, enemy)).toEqual([]);
        expect(spellFits(Role.Bottom, new Map())).toEqual([]);
    });
});
