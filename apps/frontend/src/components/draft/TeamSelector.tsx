import { For } from "solid-js";
import { getPickedChampionKey, useDraft } from "../../contexts/DraftContext";
import { Team } from "@draftgap/core/src/models/Team";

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
        <span class="isolate inline-flex items-center gap-0.5 rounded-xl bg-white/[0.04] p-1 ring-1 ring-inset ring-white/[0.06]">
            <For each={TEAMS}>
                {(team) => (
                    <button
                        type="button"
                        class="relative inline-flex items-center gap-1.5 rounded-lg h-8 px-3 text-sm font-medium capitalize text-neutral-400 transition duration-150 hover:text-neutral-100 disabled:pointer-events-none disabled:opacity-30"
                        classList={{
                            ["bg-white/[0.1] text-neutral-50! shadow-[0_1px_0_rgba(255,255,255,0.06)_inset,0_2px_8px_-2px_rgba(0,0,0,0.6)]"]:
                                selection.team === team,
                        }}
                        onClick={() => selectTeam(team)}
                        disabled={isTeamFull(team)}
                    >
                        <span
                            class="h-1.5 w-1.5 rounded-full"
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
