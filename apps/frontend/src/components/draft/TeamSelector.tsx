import { For } from "solid-js";
import { getPickedChampionKey, useDraft } from "../../contexts/DraftContext";
import { SEGMENTS, segment } from "../common/segments";
import { Team } from "@lockin/core/src/models/Team";

const TEAMS = ["ally", "opponent"] as const;

export function TeamSelector() {
    const { selection, select, allyTeam, opponentTeam, bans } = useDraft();

    function selectTeam(team: Team) {
        select(team, undefined, { type: selection.type });
    }

    const isTeamFull = (team: Team) =>
        selection.type === "ban"
            ? bans[team].every((ban) => ban !== undefined)
            : (team === "ally" ? allyTeam : opponentTeam).every(
                  (p) => getPickedChampionKey(p) !== undefined,
              );

    return (
        <span class={SEGMENTS}>
            <For each={TEAMS}>
                {(team) => (
                    <button
                        type="button"
                        class={segment(selection.team === team)}
                        onClick={() => selectTeam(team)}
                        disabled={isTeamFull(team)}
                    >
                        <span
                            class="h-2 w-2 rounded-full"
                            classList={{
                                "bg-ally": team === "ally",
                                "bg-opponent": team === "opponent",
                            }}
                        />
                        {team === "ally" ? "Ally" : "Enemy"}
                    </button>
                )}
            </For>
        </span>
    );
}
