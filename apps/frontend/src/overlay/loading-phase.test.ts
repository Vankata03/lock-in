import { expect, test } from "bun:test";
import type { LiveAllGameData } from "@lockin/core/src/client/live-client";
import { MAX_LOADING_MS, createLoadingPhase } from "./loading-phase";

const answer = (gameTime: number, events: string[] = []): LiveAllGameData => ({
    activePlayer: null,
    allPlayers: [],
    events: events.map((name, id) => ({ id, name, time: 0 })),
    gameData: { gameTime, gameMode: "CLASSIC", mapNumber: 11, mapTerrain: "" },
});

test("loads until the clock runs or the start is announced", () => {
    const phase = createLoadingPhase();
    expect(phase.update(null, 0)).toBe(false);
    expect(phase.update(null, 400)).toBe(true);
    expect(phase.update(answer(0), 800)).toBe(true);
    expect(phase.update(answer(0, ["GameStart"]), 1200)).toBe(false);
    // The API stops answering for a moment, or the game closes.
    expect(phase.update(null, 1600)).toBe(false);
    expect(phase.over()).toBe(true);
});

test("never loads when the overlay opens in a running game", () => {
    const phase = createLoadingPhase();
    expect(phase.update(null, 0)).toBe(false);
    expect(phase.update(answer(900), 400)).toBe(false);
    expect(phase.update(null, 800)).toBe(false);
});

test("gives up when the API never answers", () => {
    const phase = createLoadingPhase();
    phase.update(null, 0);
    expect(phase.update(null, MAX_LOADING_MS)).toBe(true);
    expect(phase.update(null, MAX_LOADING_MS + 1)).toBe(false);
    expect(phase.over()).toBe(true);
});
