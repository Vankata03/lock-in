import { describe, expect, test } from "bun:test";
import { Role } from "../models/Role";
import { CARRY_TIPS, SUPPORT_TIPS, SUPPORT_TYPES, laneTips } from "./lane-tips";
import {
    OPGG_POSITION,
    opggChampionName,
    opggMatchupStoreName,
    parseOpggMatchup,
} from "./opgg";

describe("OP.GG matchup guide", () => {
    test("champion names follow OP.GG", () => {
        expect(opggChampionName("Miss Fortune")).toBe("MISS_FORTUNE");
        expect(opggChampionName("Kai'Sa")).toBe("KAISA");
        expect(opggChampionName("Dr. Mundo")).toBe("DR_MUNDO");
        expect(opggChampionName("Nunu & Willump")).toBe("NUNU_WILLUMP");
        expect(opggChampionName("Renata Glasc")).toBe("RENATA_GLASC");
        expect(opggChampionName("LeBlanc")).toBe("LEBLANC");
    });

    test("store names stay within the local store's alphabet", () => {
        expect(
            opggMatchupStoreName(
                "Miss Fortune",
                "Kog'Maw",
                OPGG_POSITION[Role.Bottom],
            ),
        ).toBe("matchups/missfortune-kogmaw-adc");
    });

    test("keeps the tip and the lane verdict", () => {
        const answer = JSON.stringify({
            position: "adc",
            data: {
                opponent_champion_tip: " Punish him at range. ",
                lane_advantage_champion: "Draven",
                lane_solo_kill_advantage_champion: "EVEN",
                recommended_play_style: "defensive",
                core_items: [{ ids: [1] }],
            },
        });
        expect(parseOpggMatchup(answer)).toEqual({
            tip: "Punish him at range.",
            laneAdvantage: "Draven",
            soloKillAdvantage: "even",
            playStyle: "defensive",
        });
    });

    test("missing fields become null; junk gives null", () => {
        expect(parseOpggMatchup('{"data":{}}')).toEqual({
            tip: null,
            laneAdvantage: null,
            soloKillAdvantage: null,
            playStyle: null,
        });
        expect(parseOpggMatchup("not json")).toBeNull();
        expect(parseOpggMatchup("null")).toBeNull();
        expect(
            parseOpggMatchup('{"data":{"recommended_play_style":"yolo"}}')!
                .playStyle,
        ).toBeNull();
    });
});

describe("lane tips", () => {
    test("found by display name", () => {
        expect(laneTips("Kai'Sa", "carry")!.source).toBe("carries");
        expect(laneTips("Miss Fortune", "carry")!.tips.length).toBeGreaterThan(
            0,
        );
        expect(laneTips("Garen", "carry")).toBeNull();
    });

    test("supports get their own facts, then the tips for their type", () => {
        const leona = laneTips("Leona", "support")!;
        expect(leona.supportType).toBe("engage");
        expect(leona.tips[0]).toBe(SUPPORT_TIPS.leona![0]!);
        expect(leona.tips.length).toBeGreaterThan(1);
        expect(laneTips("Renata Glasc", "support")!.supportType).toBe(
            "enchanter",
        );
    });

    test("a carry played as support falls back to the carry tips", () => {
        expect(laneTips("Lux", "support")!.supportType).toBe("mage");
        expect(laneTips("Ashe", "support")!.source).toBe("carries");
    });

    test("keys are normalized names and every entry has a tip", () => {
        for (const [key, value] of [
            ...Object.entries(CARRY_TIPS),
            ...Object.entries(SUPPORT_TIPS),
        ]) {
            expect(key).toMatch(/^[a-z]+$/);
            expect(value.length).toBeGreaterThan(0);
        }
        for (const key of Object.keys(SUPPORT_TYPES))
            expect(key).toMatch(/^[a-z]+$/);
    });
});
