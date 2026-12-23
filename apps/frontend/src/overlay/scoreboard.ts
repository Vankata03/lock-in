import { createEffect, createSignal, onCleanup } from "solid-js";
import { invoke } from "@tauri-apps/api/core";

/** Where the game's scoreboard is; `scoreboard_find` in Rust reports it. */
export type Scoreboard = {
    /** The line between the teams, as a fraction of the window's width. */
    x: number;
    /** The line above the first row, as a fraction of the window's height. */
    y: number;
    /** Height of a player row, as a fraction of the window's height. */
    row: number;
};

/** The game's own place for it at HUD scale 0. */
const DEFAULT_SCOREBOARD: Scoreboard = { x: 0.5, y: 0.282, row: 0.07 };

/** Pause between two searches; short, so the numbers follow a drag. */
const SEARCH_MS = 40;
/** Searches before the default place is used when none was found yet. */
const MISSES_TO_DEFAULT = 5;

/**
 * Follows the scoreboard while `active`. Null until the first search of the
 * game has an answer. When a search finds nothing, the last place stays.
 */
export function useScoreboard(active: () => boolean) {
    const [board, setBoard] = createSignal<Scoreboard | null>(null, {
        equals: (a, b) => a?.x === b?.x && a?.y === b?.y && a?.row === b?.row,
    });

    createEffect(() => {
        if (!active()) return;
        let timer: number | undefined;
        let stopped = false;
        let misses = 0;
        const search = async () => {
            const found = await invoke<Scoreboard | null>(
                "scoreboard_find",
            ).catch((e) => {
                console.error("scoreboard_find", e);
                return null;
            });
            if (stopped) return;
            if (found) setBoard(found);
            else if (++misses >= MISSES_TO_DEFAULT)
                setBoard((last) => last ?? DEFAULT_SCOREBOARD);
            timer = window.setTimeout(search, SEARCH_MS);
        };
        void search();
        onCleanup(() => {
            stopped = true;
            window.clearTimeout(timer);
        });
    });

    return board;
}
