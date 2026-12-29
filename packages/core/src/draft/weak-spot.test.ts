import { describe, expect, test } from "bun:test";
import { championTraits, findWeakSpot } from "./weak-spot";

const damage = (physical: number, magic: number) => ({
    physical,
    magic,
    true: 5,
});
const team = (durability: number[], crowdControl: number[]) =>
    durability.map((d, i) => ({
        durability: d,
        crowdControl: crowdControl[i]!,
    }));
const normal = team([3, 2, 1, 1, 1], [2, 2, 2, 2, 2]);

describe("findWeakSpot", () => {
    test("an ordinary team has none", () => {
        expect(findWeakSpot(damage(50, 45), normal)).toBeUndefined();
    });

    test("one-sided damage comes first", () => {
        expect(
            findWeakSpot(
                damage(80, 15),
                team([1, 1, 1, 1, 1], [1, 1, 1, 1, 1]),
            ),
        ).toEqual({ kind: "damage", type: "physical", share: 0.8 });
        expect(findWeakSpot(damage(15, 80), normal)).toMatchObject({
            type: "magic",
        });
    });

    test("little crowd control, then no frontline", () => {
        expect(
            findWeakSpot(
                damage(50, 45),
                team([1, 1, 1, 1, 1], [1, 1, 1, 2, 2]),
            ),
        ).toEqual({ kind: "control" });
        expect(
            findWeakSpot(
                damage(50, 45),
                team([1, 1, 1, 1, 1], [2, 2, 2, 2, 2]),
            ),
        ).toEqual({ kind: "frontline" });
    });

    test("unknown ratings or a partial team give no rating weak spot", () => {
        expect(
            findWeakSpot(damage(50, 45), [null, ...normal.slice(1)]),
        ).toBeUndefined();
        expect(findWeakSpot(damage(90, 5), normal.slice(1))).toBeUndefined();
    });
});

test("championTraits reads the client's ratings or gives null", () => {
    expect(
        championTraits({
            playstyleInfo: { damage: 3, durability: 1, crowdControl: 2 },
        }),
    ).toEqual({ durability: 1, crowdControl: 2 });
    expect(championTraits({ name: "New" })).toBeNull();
    expect(championTraits(null)).toBeNull();
});
