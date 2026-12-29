import { For, Show } from "solid-js";
import { ratingToWinrate } from "@lockin/core/src/rating/ratings";
import { Team } from "@lockin/core/src/models/Team";
import { Lead } from "../components/common/Lead";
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
import { GamePlanLine } from "./GamePlanLine";
import { useWinChanceShown } from "../champ-select/useChampSelectQueue";
import { useDraftAnalysis } from "../contexts/DraftAnalysisContext";
import { tooltip } from "../directives/tooltip";
import { cn } from "../utils/style";
// eslint-disable-next-line
tooltip;

/**
 * Top band of the desktop layout: the win chance in the middle, laid out like
 * the overlay's gold totals, with each team's name, bans and five portraits
 * on its side.
 */
export function DraftStrips() {
    return (
        <section
            class="shrink-0 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-x-4 gap-y-2"
            aria-label="Draft board"
        >
            <TeamHeader team="ally" />
            <WinChancePill />
            <TeamHeader team="opponent" />
            <GamePlanLine class="col-span-3 -mt-1" />
            <div class="col-span-3 grid grid-cols-2 gap-6">
                <TeamPortraits team="ally" />
                <TeamPortraits team="opponent" />
            </div>
        </section>
    );
}

/** A smaller difference, in points, counts as even. */
const EVEN_POINTS = 0.2;

function WinChancePill() {
    const { allyDraftAnalysis, opponentDraftAnalysis } = useDraftAnalysis();
    const shown = useWinChanceShown();
    const chance = (rating: number | undefined) =>
        rating ? ratingToWinrate(rating) : 0.5;
    const ally = () => chance(allyDraftAnalysis()?.totalRating);
    const enemy = () => chance(opponentDraftAnalysis()?.totalRating);
    const lead = () => (ally() - enemy()) * 100;
    const side = () => {
        if (Math.abs(lead()) < EVEN_POINTS) return undefined;
        return lead() > 0 ? "left" : "right";
    };
    const percent = (value: number) => `${(value * 100).toFixed(1)}%`;

    return (
        <Show
            when={shown()}
            fallback={
                <span class="self-center px-3 text-lg font-semibold text-neutral-400">
                    vs
                </span>
            }
        >
            <div
                class="card grid h-11 grid-cols-[1fr_auto_1fr] items-center gap-3.5 rounded-full! px-5 text-2xl font-bold tnum"
                // @ts-ignore
                use:tooltip={{
                    content: (
                        <>
                            Estimated win chance of your team and the enemy
                            team, with the difference in points between them
                        </>
                    ),
                }}
            >
                <span class="text-right text-ally">
                    <span class="sr-only">Your team, win chance </span>
                    <CountUp value={ally()} formatFn={percent} />
                </span>
                <div class="min-w-16 rounded-full bg-white/[0.14] text-sm leading-6 text-neutral-50">
                    <Lead
                        side={side()}
                        color={
                            lead() > 0
                                ? "var(--color-ally)"
                                : "var(--color-opponent)"
                        }
                    >
                        {Math.abs(lead()).toFixed(1)}
                    </Lead>
                </div>
                <span class="text-opponent">
                    <span class="sr-only">Enemy team, win chance </span>
                    <CountUp value={enemy()} formatFn={percent} />
                </span>
            </div>
        </Show>
    );
}

function TeamHeader(props: { team: Team }) {
    const mirror = () => props.team === "opponent";

    return (
        <div
            class="flex min-w-0 items-center justify-between gap-3 px-1"
            classList={{ "flex-row-reverse": mirror() }}
        >
            <ContextMenu>
                <ContextMenuTrigger
                    as="div"
                    class="flex items-center gap-1 min-w-0"
                    classList={{ "flex-row-reverse": mirror() }}
                >
                    <span class="truncate text-lg font-bold text-neutral-50">
                        {props.team === "ally" ? "Your team" : "Enemy team"}
                    </span>
                    <TeamOptions team={props.team} class="static shrink-0" />
                </ContextMenuTrigger>
                <TeamOptionsContextMenuContent team={props.team} />
            </ContextMenu>
            <div
                class="flex items-center gap-2 min-w-0"
                classList={{ "flex-row-reverse": mirror() }}
            >
                <span class="text-sm text-neutral-300 shrink-0">Bans</span>
                <BanRow
                    team={props.team}
                    class={cn("min-w-0", mirror() && "flex-row-reverse")}
                />
            </div>
        </div>
    );
}

function TeamPortraits(props: { team: Team }) {
    return (
        <div class="flex min-w-0 flex-col gap-2">
            <div
                class="grid grid-cols-5 gap-2"
                style={{ height: "clamp(8rem, 22vh, 12rem)" }}
            >
                <For each={[0, 1, 2, 3, 4]}>
                    {(index) => (
                        <Pick team={props.team} index={index} variant="strip" />
                    )}
                </For>
            </div>
            <div class="relative h-1 overflow-hidden rounded-full empty:hidden">
                <DamageDistributionBar team={props.team} />
            </div>
        </div>
    );
}
