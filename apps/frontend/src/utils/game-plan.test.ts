import { expect, test } from "bun:test";
import { formatChance, formatPoints, weakSpotText } from "./game-plan";

test("points carry a sign unless they round to zero", () => {
    expect(formatPoints(5.47)).toBe("+5.5");
    expect(formatPoints(-3.08)).toBe("−3.1");
    expect(formatPoints(-0.02)).toBe("0.0");
});

test("weak spots read as part of a sentence", () => {
    expect(formatChance(0.587)).toBe("59%");
    expect(
        weakSpotText({ kind: "damage", type: "physical", share: 0.82 }),
    ).toBe("82% of the damage is physical");
});
