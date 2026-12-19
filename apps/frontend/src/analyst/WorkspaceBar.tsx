import { For, Show } from "solid-js";
import { ratingToWinrate } from "@lockin/core/src/rating/ratings";
import { useDraftAnalysis } from "../contexts/DraftAnalysisContext";
import { cn } from "../utils/style";

type Props<T extends string> = {
    tabs: readonly { value: T; label: string }[];
    selected: T;
    onChange: (tab: T) => void;
};

/**
 * Tab strip of the workspace pane with a live win chance readout on the
 * right: ally and enemy estimates around a diverging bar centred on 50%.
 */
export function WorkspaceBar<T extends string>(props: Props<T>) {
    const { allyDraftAnalysis, opponentDraftAnalysis } = useDraftAnalysis();

    const ally = () => {
        const rating = allyDraftAnalysis()?.totalRating;
        return rating === undefined ? undefined : ratingToWinrate(rating);
    };
    const enemy = () => {
        const rating = opponentDraftAnalysis()?.totalRating;
        return rating === undefined ? undefined : ratingToWinrate(rating);
    };
    // Normalised share of the two estimates, so the bar always sums to 100%.
    const share = () => {
        const a = ally() ?? 0.5;
        const e = enemy() ?? 0.5;
        return a + e === 0 ? 0.5 : a / (a + e);
    };

    return (
        <div class="shrink-0 h-10 flex items-stretch justify-between gap-4 border-b border-line pl-1 pr-3">
            <div role="tablist" class="flex items-stretch">
                <For each={props.tabs}>
                    {(tab) => (
                        <button
                            role="tab"
                            aria-selected={tab.value === props.selected}
                            class={cn(
                                "relative px-3 text-base font-medium text-neutral-400 transition-colors duration-150 hover:text-neutral-100",
                                "after:absolute after:inset-x-2 after:bottom-[-1px] after:h-0.5 after:bg-transparent after:transition-colors",
                                tab.value === props.selected &&
                                    "text-neutral-50 after:bg-amber-300",
                            )}
                            onClick={() => props.onChange(tab.value)}
                        >
                            {tab.label}
                        </button>
                    )}
                </For>
            </div>
            <Show when={ally() !== undefined || enemy() !== undefined}>
                <div
                    class="hidden md:flex items-center gap-2.5 text-sm"
                    title="Estimated win chance, your team against the enemy team"
                >
                    <span class="eyebrow">Win chance</span>
                    <span class="tnum font-medium text-ally w-[3.25rem] text-right">
                        {((ally() ?? 0.5) * 100).toFixed(1)}%
                    </span>
                    <div class="relative w-28 h-1.5 bg-opponent/80 rounded-sm overflow-hidden">
                        <div
                            class="absolute inset-y-0 left-0 bg-ally transition-[width] duration-500 ease-out"
                            style={{ width: `${share() * 100}%` }}
                        />
                        <div class="absolute inset-y-0 left-1/2 w-px bg-canvas" />
                    </div>
                    <span class="tnum font-medium text-opponent w-[3.25rem]">
                        {((enemy() ?? 0.5) * 100).toFixed(1)}%
                    </span>
                </div>
            </Show>
        </div>
    );
}
