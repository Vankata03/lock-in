import { For } from "solid-js";
import { getPickedChampionKey, useDraft } from "../../contexts/DraftContext";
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
        <span class="isolate inline-flex items-center rounded-sm border border-line-strong divide-x divide-line-strong overflow-hidden">
            <For each={TEAMS}>
                {(team) => (
                    <button
                        type="button"
                        class="relative inline-flex items-center gap-1.5 h-[30px] px-3 text-base font-medium capitalize text-neutral-400 transition-colors duration-150 hover:text-neutral-100 hover:bg-white/[0.05] disabled:pointer-events-none disabled:opacity-30"
                        classList={{
                            ["bg-amber-300/[0.12] text-amber-200! shadow-[inset_0_-2px_0_var(--color-amber-300)]"]:
                                selection.team === team,
                        }}
                        onClick={() => selectTeam(team)}
                        disabled={isTeamFull(team)}
                    >
                        <span
                            class="h-2.5 w-[3px] rounded-[1px]"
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
