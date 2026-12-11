import { describe, expect, test } from "bun:test";
import {
    completedBans,
    dedupeBanSuggestions,
    teammateBanHovers,
} from "./ban-dedup";
import banPhase from "./fixtures/session-ban-phase.json";

describe("teammateBanHovers", () => {
    test("ally bans in progress with a champion, not the Player's (fixture)", () => {
        // Cell 0 hovers 51, cell 4 hovers 412; cell 1 finished 157; enemy 238 ignored.
        expect([...teammateBanHovers(banPhase)].sort()).toEqual(["412", "51"]);
    });

    test("ignores the Player's own hover", () => {
        const session = {
            localPlayerCellId: 0,
            actions: banPhase.actions,
        };
        expect([...teammateBanHovers(session)]).toEqual(["412"]);
    });

    test("completed bans of both teams", () => {
        expect([...completedBans(banPhase)]).toEqual(["157"]);
    });
});

describe("dedupeBanSuggestions", () => {
    const s = (championKey: string, score: number) => ({ championKey, score });

    test("marks teammate bans and moves them below, keeping order", () => {
        const result = dedupeBanSuggestions(
            [s("51", 5), s("10", 4), s("412", 3), s("20", 2)],
            new Set(["51", "412"]),
        );
        expect(result.map((r) => [r.championKey, r.teammateBanning])).toEqual([
            ["10", false],
            ["20", false],
            ["51", true],
            ["412", true],
        ]);
    });

    test("drops banned champions", () => {
        const result = dedupeBanSuggestions(
            [s("157", 9), s("10", 4)],
            new Set(),
            new Set(["157"]),
        );
        expect(result.map((r) => r.championKey)).toEqual(["10"]);
    });
});
