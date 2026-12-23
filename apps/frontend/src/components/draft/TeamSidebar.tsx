import { For, Show } from "solid-js";
import { ratingToWinrate } from "@lockin/core/src/rating/ratings";
import { CountUp } from "../CountUp";
import { DamageDistributionBar } from "./DamageDistributionBar";
import { Pick } from "./Pick";
import { TeamOptions, TeamOptionsContextMenuContent } from "./TeamOptions";
import { ContextMenu, ContextMenuTrigger } from "../common/ContextMenu";
import { BanRow } from "./BanRow";
import { tooltip } from "../../directives/tooltip";
import { capitalize } from "../../utils/strings";
import { getRatingClass } from "../../utils/rating";
import { useWinChanceShown } from "../../champ-select/useChampSelectQueue";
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
    const winChanceShown = useWinChanceShown();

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

    const winrate = () => (rating() ? ratingToWinrate(rating()!) : 0.5);

    return (
        <div class="card @container flex flex-col h-full min-h-0 relative overflow-hidden">
            <DamageDistributionBar team={props.team} />
            <ContextMenu>
                <ContextMenuTrigger
                    as="div"
                    class="peer/header shrink-0 h-12 flex items-center justify-between gap-2 border-b border-line"
                    classList={{
                        "pl-3 pr-9": props.team === "ally",
                        "pr-3 pl-9 flex-row-reverse": props.team === "opponent",
                    }}
                >
                    <span
                        class="flex items-center gap-2 min-w-0"
                        classList={{
                            "flex-row-reverse": props.team === "opponent",
                        }}
                    >
                        <span
                            class="h-3.5 w-1 rounded-full shrink-0"
                            classList={{
                                "bg-ally": props.team === "ally",
                                "bg-opponent": props.team === "opponent",
                            }}
                        />
                        <span class="hidden @[13.5rem]:inline text-sm font-medium text-neutral-200 truncate">
                            {props.team === "ally" ? "Your team" : "Enemy team"}
                        </span>
                    </span>
                    <Show when={winChanceShown()}>
                        <span
                            class="flex items-baseline gap-1.5"
                            // @ts-ignore
                            use:tooltip={{
                                content: (
                                    <>
                                        {capitalize(props.team)} estimated
                                        winrate
                                    </>
                                ),
                            }}
                        >
                            <span class="sr-only">Estimated win chance</span>
                            <CountUp
                                value={winrate()}
                                formatFn={(value) =>
                                    `${(value * 100).toFixed(1)}%`
                                }
                                class={`${getRatingClass(
                                    rating() ?? 0,
                                )} display tnum text-[1.75rem] transition-colors duration-500`}
                            />
                        </span>
                    </Show>
                </ContextMenuTrigger>
                <TeamOptionsContextMenuContent team={props.team} />
            </ContextMenu>
            <div class="flex-1 min-h-0 flex flex-col divide-y divide-line">
                <For each={[0, 1, 2, 3, 4]}>
                    {(index) => (
                        <Pick
                            team={props.team}
                            index={index}
                            mirror={props.team === "opponent"}
                        />
                    )}
                </For>
            </div>
            <div
                class="shrink-0 h-9 flex items-center gap-2 border-t border-line"
                classList={{
                    "pl-3 pr-1.5": props.team === "ally",
                    "pr-3 pl-1.5 flex-row-reverse": props.team === "opponent",
                }}
            >
                <span class="text-xs text-neutral-500 shrink-0">Bans</span>
                <BanRow
                    team={props.team}
                    class={cn(
                        "min-w-0 flex-1",
                        props.team === "ally" ? "justify-end" : "justify-start",
                    )}
                />
            </div>
            <TeamOptions
                team={props.team}
                class={cn(
                    "transition-opacity [@media(hover:hover)]:opacity-0 peer-hover/header:opacity-100 hover:opacity-100 has-focus-visible:opacity-100 has-data-expanded:opacity-100",
                    props.team === "ally"
                        ? "top-1 right-1"
                        : "top-1 right-auto left-1",
                    hasDamageDistribution() && "top-1.5",
                )}
            />
        </div>
    );
}
