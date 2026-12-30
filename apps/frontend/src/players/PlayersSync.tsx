import { isTauri } from "@tauri-apps/api/core";
import { batch, createEffect, createMemo, on } from "solid-js";
import { useDataset } from "../contexts/DatasetContext";
import { useDraft } from "../contexts/DraftContext";
import { useLolClient } from "../contexts/LolClientContext";
import { loadPlayerStats } from "./player-stats";
import { useRiotLookup } from "./riot-game";
import { useSeenPlayers } from "./useSeenPlayers";

/**
 * Loads the stats shown on the pick cards. It also completes the draft board
 * when a game starts: champion select never shows the enemy team in ARAM and
 * blind pick, and nothing at all if Lock-In was started later. Renders nothing.
 */
export function PlayersSync() {
    if (!isTauri()) return null;
    const seen = useSeenPlayers();
    const { dataset } = useDataset();
    const { gameflowSession, currentSummoner } = useLolClient();
    useRiotLookup();
    const { allyTeam, opponentTeam, pickChampion } = useDraft();
    let completedGame: number | undefined;

    // A string, so picks and swaps do not start a new load.
    const ids = createMemo((before: string) => {
        const s = seen();
        if (!s) return "";
        const players = [...s.ally, ...s.opponent];
        // Riot has not said yet who is hidden: read nobody new.
        if (players.some((p) => p.riot === "waiting")) return before;
        return players
            .filter((p) => p.riot !== "failed")
            .flatMap((p) => p.puuid ?? [])
            .sort()
            .join(" ");
    }, "");
    createEffect(
        on(ids, (list) => {
            loadPlayerStats(
                list ? list.split(" ") : [],
                currentSummoner.puuid || undefined,
            );
        }),
    );

    const gameToComplete = createMemo(() =>
        seen()?.stage === "game" && dataset()
            ? gameflowSession()?.gameData.gameId
            : undefined,
    );
    createEffect(
        on(gameToComplete, (gameId) => {
            const s = seen();
            // Once per game, so the Player can still change the board.
            if (!s || gameId === undefined || gameId === completedGame) return;
            completedGame = gameId;
            batch(() => {
                for (const team of ["ally", "opponent"] as const) {
                    const slots = team === "ally" ? allyTeam : opponentTeam;
                    const onBoard = new Set(slots.map((p) => p.championKey));
                    const missing = s[team].filter(
                        (p) =>
                            p.championId && !onBoard.has(String(p.championId)),
                    );
                    slots.forEach((slot, index) => {
                        if (slot.championKey) return;
                        const player = missing.shift();
                        if (!player) return;
                        pickChampion(
                            team,
                            index,
                            String(player.championId),
                            player.role ?? undefined,
                            {
                                updateSelection: false,
                                resetFilters: false,
                                reportEvent: false,
                                updateView: false,
                            },
                        );
                    });
                }
            });
        }),
    );
    return null;
}
