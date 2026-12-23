import { For, Show } from "solid-js";
import { ratingToWinrate } from "@lockin/core/src/rating/ratings";
import { Team } from "@lockin/core/src/models/Team";
import { CountUp } from "../components/CountUp";
import { BanRow } from "../components/draft/BanRow";
import { DamageDistributionBar } from "../components/draft/DamageDistributionBar";
import { Pick } from "../components/draft/Pick";
import {
    TeamOptions,
    TeamOptionsContextMenuContent,
} from "../components/draft/TeamOptions";
import {
    ContextMenu,
    ContextMenuTrigger,
} from "../components/common/ContextMenu";
import { useWinChanceShown } from "../champ-select/useChampSelectQueue";
import { useDraftAnalysis } from "../contexts/DraftAnalysisContext";
import { tooltip } from "../directives/tooltip";
import { getRatingClass } from "../utils/rating";
import { capitalize } from "../utils/strings";
import { cn } from "../utils/style";
// eslint-disable-next-line
tooltip;

/**
 * Top band of the desktop layout: each team as five tall portrait cards,
 * like the client's loading screen, with the workspace full width below.
 */
export function DraftStrips() {
    return (
        <section
            class="shrink-0 grid gap-1.5"
            style={{
                "grid-template-columns": "minmax(0, 1fr) auto minmax(0, 1fr)",
            }}
            aria-label="Draft board"
        >
            <TeamStrip team="ally" />
            <div
                class="flex items-center justify-center px-1"
                aria-hidden="true"
            >
                <span class="display text-lg text-neutral-500">vs</span>
            </div>
            <TeamStrip team="opponent" />
        </section>
    );
}

function TeamStrip(props: { team: Team }) {
    const { allyDraftAnalysis, opponentDraftAnalysis } = useDraftAnalysis();
    const winChanceShown = useWinChanceShown();

    const rating = () =>
        props.team === "ally"
            ? allyDraftAnalysis()?.totalRating
            : opponentDraftAnalysis()?.totalRating;
    const winrate = () => (rating() ? ratingToWinrate(rating()!) : 0.5);
    const mirror = () => props.team === "opponent";

    return (
        <div class="card relative overflow-hidden flex flex-col min-w-0">
            <DamageDistributionBar team={props.team} />
            <div
                class="shrink-0 h-10 flex items-center justify-between gap-3 px-2.5"
                classList={{ "flex-row-reverse": mirror() }}
            >
                <ContextMenu>
                    <ContextMenuTrigger
                        as="div"
                        class="flex items-center gap-2 min-w-0"
                        classList={{ "flex-row-reverse": mirror() }}
                    >
                        <span
                            class="h-3.5 w-1 rounded-full shrink-0"
                            classList={{
                                "bg-ally": props.team === "ally",
                                "bg-opponent": props.team === "opponent",
                            }}
                        />
                        <span class="text-sm font-medium text-neutral-200 truncate">
                            {props.team === "ally" ? "Your team" : "Enemy team"}
                        </span>
                        <Show when={winChanceShown()}>
                            <span
                                class="flex items-baseline"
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
                                <span class="sr-only">
                                    Estimated win chance
                                </span>
                                <CountUp
                                    value={winrate()}
                                    formatFn={(value) =>
                                        `${(value * 100).toFixed(1)}%`
                                    }
                                    class={`${getRatingClass(
                                        rating() ?? 0,
                                    )} display tnum text-2xl transition-colors duration-500`}
                                />
                            </span>
                        </Show>
                        <span class="relative w-7 h-7 shrink-0">
                            <TeamOptions
                                team={props.team}
                                class="top-0 right-0"
                            />
                        </span>
                    </ContextMenuTrigger>
                    <TeamOptionsContextMenuContent team={props.team} />
                </ContextMenu>
                <div
                    class="flex items-center gap-2 min-w-0"
                    classList={{ "flex-row-reverse": mirror() }}
                >
                    <span class="text-xs text-neutral-500 shrink-0">Bans</span>
                    <BanRow
                        team={props.team}
                        class={cn("min-w-0", mirror() && "flex-row-reverse")}
                    />
                </div>
            </div>
            <div
                class="grid grid-cols-5 gap-1 px-1.5 pb-1.5"
                style={{ height: "clamp(8rem, 22vh, 12rem)" }}
            >
                <For each={[0, 1, 2, 3, 4]}>
                    {(index) => (
                        <Pick team={props.team} index={index} variant="strip" />
                    )}
                </For>
            </div>
        </div>
    );
}
