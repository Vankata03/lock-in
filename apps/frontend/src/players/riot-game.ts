import { isTauri } from "@tauri-apps/api/core";
import {
    createEffect,
    createMemo,
    createSignal,
    on,
    onCleanup,
} from "solid-js";
import type { RiotLookup } from "@lockin/core/src/players/riot-game";
import { getPlayerProfile } from "../api/lcu-api";
import {
    RIOT_KEY_REJECTED,
    getRiotLiveGame,
    isRiotKeySaved,
} from "../api/riot-api";
import { useLolClient } from "../contexts/LolClientContext";

/*
 * Riot's answer about the running game, with the Player's own key. In memory
 * only, like all data of other players (ADR 0002, ADR 0008).
 */

/** Riot can list a game a little after it started loading. */
const RETRY_MS = 5_000;
const MAX_TRIES = 30;

const [keySaved, setKeySaved] = createSignal<boolean>();
const [answer, setAnswer] = createSignal<{
    gameId: number;
    lookup: RiotLookup;
}>();

export { keySaved as riotKeySaved };

export async function refreshRiotKey() {
    setKeySaved(!!(await isRiotKeySaved()));
}

/** Undefined without a key: the client is then the only source. */
export function riotLookup(gameId: number | undefined): RiotLookup | undefined {
    if (!isTauri() || keySaved() === false) return undefined;
    const a = answer();
    return a && a.gameId === gameId ? a.lookup : { state: "waiting" };
}

const GAME_PHASES = new Set(["GameStart", "InProgress", "Reconnect"]);

/** Asks Riot about each game until it answers. Call once. */
export function useRiotLookup() {
    const { gameflowPhase, gameflowSession, currentSummoner } = useLolClient();
    refreshRiotKey().catch((e) => {
        console.error("riot key", e);
        setKeySaved(false);
    });

    const game = createMemo(
        () => {
            const session = gameflowSession();
            const inGame =
                GAME_PHASES.has(gameflowPhase() ?? "") &&
                GAME_PHASES.has(session?.phase ?? "");
            const gameId = session?.gameData?.gameId;
            const puuid = currentSummoner.puuid;
            return keySaved() && inGame && gameId && puuid
                ? { gameId, puuid }
                : undefined;
        },
        undefined,
        {
            equals: (a, b) => a?.gameId === b?.gameId && a?.puuid === b?.puuid,
        },
    );
    createEffect(
        on(game, (current) => {
            setAnswer(undefined);
            if (!current) return;
            const { gameId, puuid } = current;
            let active = true;
            let timer: ReturnType<typeof setTimeout> | undefined;
            onCleanup(() => {
                active = false;
                clearTimeout(timer);
            });
            const finish = (lookup: RiotLookup) =>
                setAnswer({ gameId, lookup });
            const ask = async (tries: number) => {
                let rejected = false;
                try {
                    const me = await getPlayerProfile(puuid);
                    const live =
                        active && me?.gameName
                            ? await getRiotLiveGame(
                                  me.gameName,
                                  me.tagLine,
                                  gameId,
                              )
                            : null;
                    if (!active) return;
                    if (live)
                        return finish({ state: "done", players: live.players });
                } catch (e) {
                    if (!active) return;
                    console.error("riot live game", e);
                    rejected = String(e).includes(RIOT_KEY_REJECTED);
                }
                if (rejected || tries >= MAX_TRIES)
                    return finish({ state: "failed" });
                timer = setTimeout(() => void ask(tries + 1), RETRY_MS);
            };
            void ask(1);
        }),
    );
}
