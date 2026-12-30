import { createMemo } from "solid-js";
import { seenPlayers } from "@lockin/core/src/players/players";
import { withRiotAnswer } from "@lockin/core/src/players/riot-game";
import { ClientState, useLolClient } from "../contexts/LolClientContext";
import { riotLookup } from "./riot-game";

/** The players the client shows right now; null outside champion select and game. */
export function useSeenPlayers() {
    const {
        clientState,
        champSelectSession,
        currentSummoner,
        gameflowPhase,
        gameflowSession,
    } = useLolClient();

    const seen = createMemo(() => {
        const players = seenPlayers({
            phase: gameflowPhase(),
            ownPuuid: currentSummoner.puuid || undefined,
            champSelect:
                clientState() === ClientState.InChampSelect
                    ? champSelectSession
                    : undefined,
            gameflow: gameflowSession(),
        });
        const lookup = riotLookup(gameflowSession()?.gameData?.gameId);
        return players && lookup ? withRiotAnswer(players, lookup) : players;
    });
    return seen;
}
