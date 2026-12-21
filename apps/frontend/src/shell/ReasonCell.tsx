import { For } from "solid-js";
import { Suggestion } from "@lockin/core/src/draft/suggestions";
import { ratingToWinrate } from "@lockin/core/src/rating/ratings";
import { Team } from "@lockin/core/src/models/Team";
import { useDraftAnalysis } from "../contexts/DraftAnalysisContext";
import { cn } from "../utils/style";

const points = (after: number, before: number) =>
    (ratingToWinrate(after) - ratingToWinrate(before)) * 100;

/**
 * Why a champion ranks where it does: how much it moves the team's champion
 * strength, matchup and duo win rates against the current draft, in
 * percentage points. Shows the two biggest movers. Adapted from the flow
 * redesign variant.
 */
export function ReasonCell(props: { suggestion: Suggestion; team: Team }) {
    const { allyDraftAnalysis, opponentDraftAnalysis } = useDraftAnalysis();

    const reasons = () => {
        const base =
            props.team === "opponent"
                ? opponentDraftAnalysis()
                : allyDraftAnalysis();
        const r = props.suggestion.draftResult;
        if (!base) return [];
        return [
            {
                label: "Strength",
                value: points(
                    r.allyChampionRating.totalRating,
                    base.allyChampionRating.totalRating,
                ),
            },
            {
                label: "Matchups",
                value: points(
                    r.matchupRating.totalRating,
                    base.matchupRating.totalRating,
                ),
            },
            {
                label: "Duos",
                value: points(
                    r.allyDuoRating.totalRating,
                    base.allyDuoRating.totalRating,
                ),
            },
        ]
            .filter((r) => Math.abs(r.value) >= 0.05)
            .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
            .slice(0, 2);
    };

    return (
        <div class="flex items-center gap-5 text-[0.9375rem] whitespace-nowrap">
            <For
                each={reasons()}
                fallback={
                    <span class="text-neutral-500">Base win rate only</span>
                }
            >
                {(reason) => (
                    <span class="inline-flex items-baseline gap-1.5 text-neutral-400">
                        {reason.label}
                        <span
                            class={cn(
                                "tnum font-semibold",
                                reason.value > 0 ? "text-pos" : "text-neg",
                            )}
                        >
                            {reason.value > 0 ? "+" : "−"}
                            {Math.abs(reason.value).toFixed(1)}
                        </span>
                    </span>
                )}
            </For>
        </div>
    );
}
