import { expect, test } from "bun:test";
import type { SeenPlayer, SeenPlayers } from "./players";
import { RiotPlayer, withRiotAnswer } from "./riot-game";

const seen = (puuid: string, championId: number): SeenPlayer => ({
    puuid,
    championId,
    role: null,
    isMe: puuid === "me",
    party: null,
});
const riot = (
    championId: number,
    teamId: number,
    more: Partial<RiotPlayer> = {},
): RiotPlayer => ({
    championId,
    teamId,
    isMe: false,
    hidden: false,
    ranked: { queueMap: {} },
    ...more,
});
const game: SeenPlayers = {
    stage: "game",
    ally: [seen("me", 1), seen("a", 2), seen("b", 3)],
    opponent: [seen("c", 2), seen("d", 4)],
};
const ids = (s: SeenPlayers) =>
    [s.ally, s.opponent].map((t) => t.map((p) => p.puuid));

test("drops the players Riot hides or does not list", () => {
    const answer = withRiotAnswer(game, {
        state: "done",
        // Champion 2 is on both teams, and hidden on one only.
        players: [
            riot(1, 200, { isMe: true }),
            riot(2, 200, { hidden: true, ranked: null }),
            riot(3, 200, { ranked: null }),
            riot(2, 100),
        ],
    });
    expect(ids(answer)).toEqual([
        ["me", null, "b"],
        ["c", null],
    ]);
    expect(answer.opponent[0]!.riot).toEqual({ ranked: { queueMap: {} } });
    expect(answer.ally[2]!.riot).toEqual({ ranked: null });
});

test("keeps only the Player when Riot's list lacks them", () => {
    const answer = withRiotAnswer(game, {
        state: "done",
        players: [riot(2, 200), riot(3, 200)],
    });
    expect(ids(answer)).toEqual([
        ["me", null, null],
        [null, null],
    ]);
});

test("marks everyone else until Riot answers", () => {
    const waiting = withRiotAnswer(game, { state: "waiting" });
    expect(waiting.ally.map((p) => p.riot)).toEqual([
        undefined,
        "waiting",
        "waiting",
    ]);
    const select: SeenPlayers = { ...game, stage: "champselect" };
    expect(withRiotAnswer(select, { state: "waiting" })).toBe(select);
});
