import { describe, expect, test } from "bun:test";
import { planPrewarm, queuedAsAdc, recordPrewarm } from "./prewarm";
import { Role } from "../models/Role";

describe("pre-warm planner", () => {
    test("queued as ADC from either position preference", () => {
        expect(
            queuedAsAdc({
                firstPositionPreference: "BOTTOM",
                secondPositionPreference: "UTILITY",
            }),
        ).toBe(true);
        expect(
            queuedAsAdc({
                firstPositionPreference: "MIDDLE",
                secondPositionPreference: "BOTTOM",
            }),
        ).toBe(true);
        expect(
            queuedAsAdc({
                firstPositionPreference: "FILL",
                secondPositionPreference: "",
            }),
        ).toBe(false);
        expect(queuedAsAdc(undefined)).toBe(false);
    });

    const base = {
        role: Role.Bottom,
        tier: "emerald_plus",
        patch: "26.23",
    };

    test("fetches pool champions not cached and not yet warmed for this patch", () => {
        const plan = planPrewarm({
            ...base,
            pool: ["222", "51", "22", "51", "145"],
            isCached: (k) => k === "22",
            log: {
                "145:3:emerald_plus": "26.23",
                "51:3:emerald_plus": "26.22",
            },
        });
        expect(plan).toEqual(["222", "51"]);
    });

    test("another tier or role is a separate entry", () => {
        const plan = planPrewarm({
            ...base,
            tier: "platinum_plus",
            pool: ["145"],
            isCached: () => false,
            log: { "145:3:emerald_plus": "26.23" },
        });
        expect(plan).toEqual(["145"]);
    });

    test("recordPrewarm keeps only the current patch", () => {
        const log = recordPrewarm(
            { "51:3:emerald_plus": "26.22", "22:3:emerald_plus": "26.23" },
            "222",
            Role.Bottom,
            "emerald_plus",
            "26.23",
        );
        expect(log).toEqual({
            "22:3:emerald_plus": "26.23",
            "222:3:emerald_plus": "26.23",
        });
    });
});
