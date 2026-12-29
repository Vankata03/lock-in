import { isTauri } from "@tauri-apps/api/core";
import { createEffect, on, onCleanup, onMount } from "solid-js";
import { ClientState, useLolClient } from "../contexts/LolClientContext";
import {
    fillGamesFromClient,
    loadGameRecords,
    loadMasteryPoints,
    seedGamesFromClient,
} from "./game-store";
import {
    addGameRecords,
    setMasteryPoints,
    storedGameRecords,
} from "./pool-comfort";

/** Wait after a game ends before reading match history, so the game is in it. */
const END_OF_GAME_DEBOUNCE_MS = 15_000;
const END_OF_GAME_PHASES = new Set(["PreEndOfGame", "EndOfGame"]);
/** No catch-up here: client calls queue, so it would delay champion select. */
const BUSY_PHASES = new Set([
    "ReadyCheck",
    "ChampSelect",
    "GameStart",
    "InProgress",
    "Reconnect",
]);

/**
 * Keeps the Pool Comfort game store filled: loads stored games at start,
 * seeds from the client's match history once the client is connected, and
 * again after each game. Renders nothing.
 */
export function PoolComfortSync() {
    const { clientState, gameflowPhase } = useLolClient();
    if (!isTauri()) return null;

    let running = false;
    let again = false;
    let seededThisConnection = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const loaded = loadGameRecords()
        .then(addGameRecords)
        .catch(() => {});

    // A waiting seed goes first: it brings the game that just ended.
    const isIdle = () =>
        !again &&
        clientState() === ClientState.MainMenu &&
        !BUSY_PHASES.has(gameflowPhase() ?? "");

    const seed = async () => {
        if (running) {
            again = true;
            return;
        }
        running = true;
        try {
            await loaded;
            const stored = () =>
                new Map(storedGameRecords().map((r) => [r.gameId, r]));
            addGameRecords(await seedGamesFromClient(stored()));
            setMasteryPoints(await loadMasteryPoints());
            addGameRecords(await fillGamesFromClient(stored(), isIdle));
        } catch {
            // Client gone mid-seed; the next connection or game retries.
        } finally {
            running = false;
            if (again) {
                again = false;
                void seed();
            }
        }
    };

    const connected = () =>
        clientState() === ClientState.MainMenu ||
        clientState() === ClientState.InChampSelect;

    onMount(() => {
        createEffect(
            on(connected, (isConnected) => {
                if (!isConnected) {
                    seededThisConnection = false;
                    return;
                }
                if (seededThisConnection) return;
                seededThisConnection = true;
                void seed();
            }),
        );

        createEffect(
            on(gameflowPhase, (phase, previous) => {
                if (!phase || !END_OF_GAME_PHASES.has(phase)) return;
                if (previous && END_OF_GAME_PHASES.has(previous)) return;
                clearTimeout(timer);
                timer = setTimeout(() => void seed(), END_OF_GAME_DEBOUNCE_MS);
            }),
        );
    });

    onCleanup(() => clearTimeout(timer));
    return null;
}
