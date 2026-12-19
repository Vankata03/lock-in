import { For, Show, createEffect } from "solid-js";
import { Team } from "@lockin/core/src/models/Team";
import { getPickedChampionKey, useDraft } from "../../../contexts/DraftContext";
import { ChampionIcon } from "../../icons/ChampionIcon";
import { cn } from "../../../utils/style";
import { useDraftView } from "../../../contexts/DraftViewContext";
import { BuildView } from "./BuildView";
import { useBuild } from "../../../contexts/BuildContext";
import { useDataset } from "../../../contexts/DatasetContext";
import { Dialog } from "../../common/Dialog";
import { BuildAnalysisDialog } from "../../dialogs/BuildAnalysisDialog";

type BuildPickRef = { team: Team; index: number };

/** Every picked champion of both teams as a portrait chip; the selected one is highlighted. */
export const BuildsChampionSwitcher = () => {
    const { allyTeam, opponentTeam } = useDraft();
    const { dataset } = useDataset();
    const { buildPick, setBuildPick } = useBuild();

    const picks = (team: Team) => {
        const t = team === "ally" ? allyTeam : opponentTeam;
        return [0, 1, 2, 3, 4]
            .filter((i) => getPickedChampionKey(t[i]) !== undefined)
            .map((i) => ({ team, index: i, key: t[i].championKey! }));
    };
    const isSelected = (p: BuildPickRef) =>
        buildPick()?.team === p.team && buildPick()?.index === p.index;

    const Group = (props: { team: Team }) => (
        <Show when={picks(props.team).length > 0}>
            <div class="flex flex-wrap items-center gap-1.5">
                <span
                    class={cn(
                        "eyebrow mr-1 flex items-center gap-1.5",
                        props.team === "ally" ? "text-ally" : "text-opponent",
                    )}
                >
                    {props.team === "ally" ? "Your team" : "Enemies"}
                </span>
                <For each={picks(props.team)}>
                    {(p) => (
                        <button
                            class={cn(
                                "flex items-center gap-2 rounded-sm pl-0.5 pr-2.5 h-7 ring-1 ring-inset transition-colors duration-150",
                                isSelected(p)
                                    ? "ring-amber-300/70 bg-amber-300/10 text-neutral-50"
                                    : "ring-white/[0.07] bg-white/[0.03] text-neutral-400 hover:text-neutral-100 hover:bg-white/[0.06]",
                            )}
                            aria-pressed={isSelected(p)}
                            onClick={() =>
                                setBuildPick({ team: p.team, index: p.index })
                            }
                        >
                            <ChampionIcon
                                championKey={p.key}
                                size={24}
                                class="rounded-[1px]"
                            />
                            <span class="text-base font-medium whitespace-nowrap">
                                {dataset()!.championData[p.key].name}
                            </span>
                        </button>
                    )}
                </For>
            </div>
        </Show>
    );

    return (
        <Show when={picks("ally").length + picks("opponent").length > 0}>
            <div class="shrink-0 border-b border-line mt-2">
                <div class="flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 px-3 py-1.5">
                    <Group team="ally" />
                    <Group team="opponent" />
                </div>
            </div>
        </Show>
    );
};

export const BuildsView = () => {
    const { allyTeam, opponentTeam } = useDraft();
    const {
        buildPick,
        setBuildPick,
        selectedEntity,
        setSelectedEntity,
        showSelectedEntity,
        buildAnalysisResult,
    } = useBuild();

    // Nothing chosen yet: show the first ally pick, else the first enemy.
    createEffect(() => {
        if (buildPick()) return;
        for (const team of ["ally", "opponent"] as const) {
            const t = team === "ally" ? allyTeam : opponentTeam;
            const index = t.findIndex(
                (p) => getPickedChampionKey(p) !== undefined,
            );
            if (index !== -1) {
                setBuildPick({ team, index });
                return;
            }
        }
    });

    return (
        <>
            <BuildsChampionSwitcher />
            <div class="py-3 px-2 lg:px-3 h-full overflow-y-auto">
                <div class="max-w-[90rem] h-full">
                    <Show when={buildPick()} fallback={<EmptyBuilds />}>
                        <BuildView />
                    </Show>
                </div>
            </div>
            <Show
                when={selectedEntity() !== undefined && buildAnalysisResult()}
            >
                <Dialog
                    open={showSelectedEntity()}
                    onOpenChange={() => setSelectedEntity(undefined)}
                >
                    <BuildAnalysisDialog />
                </Dialog>
            </Show>
        </>
    );
};

const EmptyBuilds = () => {
    const { setCurrentDraftView } = useDraftView();
    return (
        <div class="h-full grid place-items-center">
            <div class="max-w-md text-center flex flex-col items-center gap-4">
                <div class="w-12 h-12 rounded-sm bg-amber-300/10 border border-amber-300/30 grid place-items-center text-xl text-amber-300">
                    ★
                </div>
                <h2 class="text-lg font-semibold tracking-tight">
                    No champion picked yet
                </h2>
                <p class="text-sm leading-relaxed text-neutral-400">
                    Pick a champion in the Draft tab, or start champion select
                    with the League client open. Its best runes, spells and
                    items by win probability added show up here.
                </p>
                <button
                    class="text-sm font-semibold rounded-lg bg-amber-300 text-neutral-950 px-4 h-9 hover:bg-amber-200 transition active:scale-[0.98]"
                    onClick={() => setCurrentDraftView({ type: "draft" })}
                >
                    Go to Draft
                </button>
            </div>
        </div>
    );
};
