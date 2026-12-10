import { For } from "solid-js";
import { ratingToWinrate } from "@draftgap/core/src/rating/ratings";
import { CountUp } from "../CountUp";
import { DamageDistributionBar } from "./DamageDistributionBar";
import { Pick } from "./Pick";
import { TeamOptions, TeamOptionsContextMenuContent } from "./TeamOptions";
import { ContextMenu, ContextMenuTrigger } from "../common/ContextMenu";
import { BanRow } from "./BanRow";
import { tooltip } from "../../directives/tooltip";
import { capitalize } from "../../utils/strings";
import { getRatingClass } from "../../utils/rating";
import { useDraftAnalysis } from "../../contexts/DraftAnalysisContext";
import { cn } from "../../utils/style";
// eslint-disable-next-line
tooltip;

interface IProps {
    team: "ally" | "opponent";
}

export function TeamSidebar(props: IProps) {
    const {
        allyDraftAnalysis: allyDraftResult,
        opponentDraftAnalysis: opponentDraftResult,
        allyDamageDistribution,
        opponentDamageDistribution,
    } = useDraftAnalysis();

    const hasDamageDistribution = () => {
        const distribution =
            props.team === "ally"
                ? allyDamageDistribution()
                : opponentDamageDistribution();
        return (
            !!distribution &&
            distribution.magic + distribution.physical + distribution.true > 0
        );
    };

    const rating = () =>
        props.team === "ally"
            ? allyDraftResult()?.totalRating
            : opponentDraftResult()?.totalRating;

    return (
        <div class="card flex flex-col h-full min-h-0 relative overflow-hidden p-1.5 gap-1.5">
            <DamageDistributionBar team={props.team} />
            <ContextMenu>
                <ContextMenuTrigger
                    as="div"
                    class="peer/header shrink-0 px-3 pt-3.5 pb-3"
                >
                    <div
                        class="flex flex-col"
                        // @ts-ignore
                        use:tooltip={{
                            content: (
                                <>{capitalize(props.team)} estimated winrate</>
                            ),
                        }}
                    >
                        <span class="flex items-center gap-2 text-xs font-medium text-neutral-400">
                            <span
                                class="h-2 w-2 rounded-full"
                                classList={{
                                    "bg-ally shadow-[0_0_10px_var(--color-ally)]":
                                        props.team === "ally",
                                    "bg-opponent shadow-[0_0_10px_var(--color-opponent)]":
                                        props.team === "opponent",
                                }}
                            />
                            {props.team === "ally" ? "Your team" : "Enemy team"}
                        </span>
                        <CountUp
                            value={rating() ? ratingToWinrate(rating()!) : 0.5}
                            formatFn={(value) => `${(value * 100).toFixed(1)}%`}
                            class={`${getRatingClass(
                                rating() ?? 0,
                            )} mt-1 text-[2rem] font-semibold tracking-tight leading-none transition-colors duration-500`}
                            style={{
                                "font-variant-numeric": "tabular-nums",
                            }}
                        />
                        <span class="mt-1.5 text-[11px] text-neutral-500">
                            Estimated win chance
                        </span>
                        <div class="mt-2.5 h-1 w-full rounded-full bg-white/[0.06] overflow-hidden">
                            <div
                                class="h-full rounded-full transition-[width] duration-700 ease-out"
                                classList={{
                                    "bg-ally": props.team === "ally",
                                    "bg-opponent": props.team === "opponent",
                                }}
                                style={{
                                    width: `${(rating() ? ratingToWinrate(rating()!) : 0.5) * 100}%`,
                                }}
                            />
                        </div>
                    </div>
                </ContextMenuTrigger>
                <TeamOptionsContextMenuContent team={props.team} />
            </ContextMenu>
            <For each={[0, 1, 2, 3, 4]}>
                {(index) => <Pick team={props.team} index={index} />}
            </For>
            <div class="shrink-0 flex items-center justify-center gap-2 px-1.5 pt-1.5 pb-0.5">
                <span class="eyebrow">Bans</span>
                <BanRow team={props.team} class="min-w-0" />
            </div>
            <TeamOptions
                team={props.team}
                class={cn(
                    "transition-opacity [@media(hover:hover)]:opacity-0 peer-hover/header:opacity-100 hover:opacity-100 has-focus-visible:opacity-100 has-data-expanded:opacity-100",
                    "top-2 right-2",
                    hasDamageDistribution() && "top-3",
                )}
            />
        </div>
    );
}
