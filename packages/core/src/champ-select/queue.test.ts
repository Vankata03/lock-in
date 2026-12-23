import { describe, expect, test } from "bun:test";
import { classifyQueue } from "./queue";
import solo from "./fixtures/gameflow-solo.json";
import flex from "./fixtures/gameflow-flex.json";
import aram from "./fixtures/gameflow-aram.json";
import arena from "./fixtures/gameflow-arena.json";
import custom from "./fixtures/gameflow-custom.json";

type Gameflow = typeof solo;
const fromGameflow = (g: Gameflow) =>
    classifyQueue(g.gameData.queue.id, g.map.id, g.gameData.isCustomGame);

describe("classifyQueue", () => {
    test("tells solo from flex, both with advice", () => {
        expect(fromGameflow(solo)).toEqual({
            kind: "solo",
            adviceEnabled: true,
        });
        expect(fromGameflow(flex)).toEqual({
            kind: "flex",
            adviceEnabled: true,
        });
    });

    test("advice off in ARAM, Arena and custom games (fixtures)", () => {
        expect(fromGameflow(aram)).toEqual({
            kind: "aram",
            adviceEnabled: false,
        });
        expect(fromGameflow(arena)).toEqual({
            kind: "arena",
            adviceEnabled: false,
        });
        expect(fromGameflow(custom)).toEqual({
            kind: "custom",
            adviceEnabled: false,
        });
    });

    test("Arena queue 1710 and the maps alone are enough", () => {
        expect(classifyQueue(1710, undefined, false).kind).toBe("arena");
        expect(classifyQueue(undefined, 30, false).kind).toBe("arena");
        expect(classifyQueue(undefined, 12, false).kind).toBe("aram");
    });

    test("Mayhem is its own kind, without Draft or Build Advice", () => {
        expect(classifyQueue(2400, 12, false)).toEqual({
            kind: "mayhem",
            adviceEnabled: false,
        });
        expect(classifyQueue(2450, 12, false).kind).toBe("aram");
        expect(classifyQueue(2400, 12, true).kind).toBe("custom");
    });

    test("custom wins over the map", () => {
        expect(classifyQueue(450, 12, true).kind).toBe("custom");
    });

    test("normal Summoner's Rift queues get advice", () => {
        for (const q of [400, 430, 480, 490]) {
            expect(classifyQueue(q, 11, false)).toEqual({
                kind: "normal",
                adviceEnabled: true,
            });
        }
    });

    test("unknown queues get advice on Summoner's Rift or when the map is unknown", () => {
        expect(classifyQueue(700, 11, false)).toEqual({
            kind: "other",
            adviceEnabled: true,
        });
        expect(classifyQueue(undefined, undefined, false).adviceEnabled).toBe(
            true,
        );
        expect(classifyQueue(9999, 21, false).adviceEnabled).toBe(false);
    });
});
