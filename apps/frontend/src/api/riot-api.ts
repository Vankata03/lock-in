import { invoke } from "@tauri-apps/api/core";
import type { RiotPlayer } from "@lockin/core/src/players/riot-game";

/** The error of a key that is wrong, expired or not active yet. */
export const RIOT_KEY_REJECTED = "Riot rejected the key";

/** Whether a key is saved; the key itself never comes back from the backend. */
export const isRiotKeySaved = () => invoke<boolean>("riot_key_saved");

/** Checks the key with Riot, then saves it. */
export const saveRiotKey = (key: string) =>
    invoke<void>("riot_key_save", { key });

export const removeRiotKey = () => invoke<void>("riot_key_remove");

/** Null while Riot does not list the game. */
export const getRiotLiveGame = (
    gameName: string,
    tagLine: string,
    gameId: number,
) =>
    invoke<{ gameId: number; players: RiotPlayer[] } | null>("riot_live_game", {
        gameName,
        tagLine,
        gameId,
    });
