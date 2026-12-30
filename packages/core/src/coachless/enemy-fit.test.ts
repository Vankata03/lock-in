import { describe, expect, test } from "bun:test";
import { enemyProfile, fitBadges, itemTraitsFromDdragon } from "./enemy-fit";

const thornmail = itemTraitsFromDdragon({ tags: ["Health", "Armor"] });
const mercs = itemTraitsFromDdragon({
    tags: ["Boots", "SpellBlock", "Tenacity"],
});
const ldr = itemTraitsFromDdragon({
    tags: ["Damage", "CriticalStrike", "ArmorPenetration"],
});
const morello = itemTraitsFromDdragon({
    tags: ["SpellDamage"],
    description:
        "<passive>Affliction</passive>: inflict <status>Grievous Wounds</status>",
});

describe("itemTraitsFromDdragon", () => {
    test("reads tags and anti-heal", () => {
        expect(thornmail.armor).toBe(true);
        expect(mercs.magicResist).toBe(true);
        expect(ldr.armorPen).toBe(true);
        expect(morello.antiHeal).toBe(true);
        expect(morello.armor).toBe(false);
    });
});

describe("enemyProfile", () => {
    test("splits damage into physical, magic and true shares", () => {
        const profile = enemyProfile({ physical: 120, magic: 62, true: 18 }, [
            ["Fighter"],
        ]);
        expect(profile.physicalShare).toBeCloseTo(0.6);
        expect(profile.magicShare).toBeCloseTo(0.31);
        expect(profile.trueShare).toBeCloseTo(0.09);
    });

    test("no damage data gives zero shares", () => {
        expect(
            enemyProfile({ physical: 0, magic: 0, true: 0 }, []).trueShare,
        ).toBe(0);
    });
});

describe("fitBadges", () => {
    const adTeam = enemyProfile({ physical: 70, magic: 25, true: 5 }, [
        ["Marksman"],
        ["Fighter"],
    ]);
    const apTankTeam = enemyProfile({ physical: 20, magic: 75, true: 5 }, [
        ["Tank"],
        ["Tank", "Fighter"],
        ["Mage"],
    ]);

    test("armor vs AD-heavy team", () => {
        expect(fitBadges(thornmail, adTeam)).toEqual(["vs AD"]);
        expect(fitBadges(mercs, adTeam)).toEqual([]);
    });

    test("MR vs AP-heavy team, pen vs two tanks", () => {
        expect(fitBadges(mercs, apTankTeam)).toEqual(["vs AP"]);
        expect(fitBadges(ldr, apTankTeam)).toEqual(["vs tanks"]);
    });

    test("no enemies known gives no badges", () => {
        expect(
            fitBadges(
                thornmail,
                enemyProfile({ physical: 0, magic: 0, true: 0 }, []),
            ),
        ).toEqual([]);
    });
});

test("flat penetration does not count against tanks", () => {
    const lethality = itemTraitsFromDdragon({
        tags: ["ArmorPenetration"],
        description: "<attention>18</attention> Lethality",
    });
    const flatMagic = itemTraitsFromDdragon({
        tags: ["MagicPenetration"],
        description: "<attention>15</attention> Magic Penetration",
    });
    const percent = itemTraitsFromDdragon({
        tags: ["MagicPenetration"],
        description: "<attention>40%</attention> Magic Penetration",
    });
    expect(lethality.armorPen).toBe(false);
    expect(flatMagic.magicPen).toBe(false);
    expect(percent.magicPen).toBe(true);
});
