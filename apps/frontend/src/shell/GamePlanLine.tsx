import { Show } from "solid-js";
import { useWinChanceShown } from "../champ-select/useChampSelectQueue";
import { useDraftView } from "../contexts/DraftViewContext";
import { useExtraDraftAnalysis } from "../contexts/ExtraDraftAnalysisContext";
import { cn } from "../utils/style";
import { TIMING_LABEL, formatChance } from "../utils/game-plan";

/**
 * The game plan in one line under the win chance: when the Player's team is
 * stronger. Opens the Analysis view. Renders nothing until both teams have
 * enough picks, and in ARAM.
 */
export function GamePlanLine(props: { class?: string }) {
    const { gamePlan } = useExtraDraftAnalysis();
    const { setCurrentDraftView } = useDraftView();
    const shown = useWinChanceShown();

    return (
        <Show when={shown() && gamePlan()}>
            {(plan) => (
                <button
                    data-testid="game-plan-line"
                    class={cn(
                        "mx-auto flex max-w-full flex-wrap items-baseline justify-center gap-x-2 rounded-full px-3 py-0.5 text-sm text-neutral-300 transition-colors hover:bg-white/[0.06]",
                        props.class,
                    )}
                    title="Your team's win chance by game length. Open Analysis for details."
                    onClick={() => setCurrentDraftView({ type: "analysis" })}
                >
                    <span class="font-semibold text-neutral-50">
                        {TIMING_LABEL[plan().timing]}
                    </span>
                    <span class="tnum">
                        {formatChance(plan().early)} under 25 min,{" "}
                        {formatChance(plan().late)} after 30
                    </span>
                </button>
            )}
        </Show>
    );
}
