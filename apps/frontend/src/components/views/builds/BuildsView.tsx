import { For, Show, createEffect } from "solid-js";
import { Team } from "@draftgap/core/src/models/Team";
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
            <div class="flex items-center gap-1.5">
                <span
                    class={cn(
                        "eyebrow mr-1 flex items-center gap-1.5",
                        props.team === "ally"
                            ? "text-sky-300/80"
                            : "text-rose-300/80",
                    )}
                >
                    {props.team === "ally" ? "Your team" : "Enemies"}
                </span>
                <For each={picks(props.team)}>
                    {(p) => (
                        <button
                            class={cn(
                                "flex items-center gap-2 rounded-full pl-0.5 pr-3 h-8 ring-1 ring-inset transition duration-150",
                                isSelected(p)
                                    ? "ring-amber-300/60 bg-amber-300/10 text-neutral-50 shadow-[0_0_20px_-8px_rgba(244,198,94,0.7)]"
                                    : "ring-white/[0.07] bg-white/[0.03] text-neutral-400 hover:text-neutral-100 hover:bg-white/[0.06]",
                            )}
                            aria-pressed={isSelected(p)}
                            onClick={() =>
                                setBuildPick({ team: p.team, index: p.index })
                            }
                        >
                            <ChampionIcon
                                championKey={p.key}
                                size={26}
                                class="rounded-full"
                            />
                            <span class="text-[13px] font-medium">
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
            <div class="shrink-0 px-3 lg:px-5 pt-3 lg:pt-4">
                <div class="card max-w-[90rem] mx-auto flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-3 py-2">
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
            <div class="py-4 px-3 lg:px-5 h-full overflow-y-auto">
                <div class="max-w-[90rem] mx-auto h-full">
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
                <div class="w-14 h-14 rounded-2xl bg-amber-300/10 ring-1 ring-inset ring-amber-300/25 grid place-items-center text-2xl text-amber-300 shadow-[0_0_40px_-10px_rgba(244,198,94,0.6)]">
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
