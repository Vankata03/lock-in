import { For, Show } from "solid-js";
import { createQueries } from "@tanstack/solid-query";
import {
    GamePlanDriver,
    MIN_PLAN_PICKS,
    PHASE_LABELS,
} from "@lockin/core/src/draft/game-plan";
import { findWeakSpot } from "@lockin/core/src/draft/weak-spot";
import { Team } from "@lockin/core/src/models/Team";
import { ratingToWinrate } from "@lockin/core/src/rating/ratings";
import { fetchChampionTraits } from "../../../api/champion-traits-api";
import { useWinChanceShown } from "../../../champ-select/useChampSelectQueue";
import { useDataset } from "../../../contexts/DatasetContext";
import { useDraftAnalysis } from "../../../contexts/DraftAnalysisContext";
import { useExtraDraftAnalysis } from "../../../contexts/ExtraDraftAnalysisContext";
import { useUser } from "../../../contexts/UserContext";
import { WinrateBar } from "../../../shell/WinrateBar";
import {
    TIMING_LABEL,
    formatChance,
    formatPoints,
    weakSpotText,
} from "../../../utils/game-plan";

/** Pixels per point of win chance, the tallest bar, and room for its label. */
const POINT_HEIGHT = 5;
const MAX_BAR = 90;
const LABEL_HEIGHT = 24;

/**
 * Top of the Analysis view: when the Player's team is stronger, which
 * champions cause it, and what the win chance is made of.
 */
export function GamePlanPanel() {
    const { gamePlan } = useExtraDraftAnalysis();
    const shown = useWinChanceShown();

    return (
        <Show when={shown()}>
            <section class="card mb-3 p-5" aria-label="Game plan">
                <Show
                    when={gamePlan()}
                    fallback={
                        <p class="text-neutral-400">
                            The game plan shows once each team has at least{" "}
                            {MIN_PLAN_PICKS} picks.
                        </p>
                    }
                >
                    {(plan) => (
                        <>
                            <h3 class="text-xl font-bold text-neutral-50">
                                {TIMING_LABEL[plan().timing]}
                            </h3>
                            <p class="mt-0.5 text-neutral-300">
                                Estimated win chance:{" "}
                                {formatChance(plan().early)} in games under 25
                                minutes, {formatChance(plan().late)} in games
                                over 30.{" "}
                                <Driver
                                    team="ally"
                                    driver={plan().allyDriver}
                                />{" "}
                                <Driver
                                    team="opponent"
                                    driver={plan().enemyDriver}
                                />
                            </p>
                            <WeakSpots />
                            <div class="mt-5 grid max-w-[60rem] gap-x-12 gap-y-6 @[44rem]:grid-cols-2">
                                <PhaseBars phases={plan().phases} />
                                <WinChanceParts winrate={plan().winrate} />
                            </div>
                        </>
                    )}
                </Show>
            </section>
        </Show>
    );
}

function Driver(props: { team: Team; driver: GamePlanDriver | undefined }) {
    const { dataset } = useDataset();
    const name = (key: string) => dataset()?.championData[key]?.name ?? key;

    return (
        <Show when={props.driver}>
            {(driver) => (
                <span>
                    {props.team === "ally" ? "Your" : "Enemy"}{" "}
                    <span class="font-semibold text-neutral-50">
                        {name(driver().championKey)}
                    </span>{" "}
                    gains most from {driver().shift > 0 ? "long" : "short"}{" "}
                    games ({formatPoints(Math.abs(driver().shift))} points).
                </span>
            )}
        </Show>
    );
}

function WeakSpots() {
    const {
        allyTeamComp,
        opponentTeamComp,
        allyDamageDistribution,
        opponentDamageDistribution,
    } = useDraftAnalysis();

    const useWeakSpot = (
        comp: () => Map<unknown, string>,
        damage: typeof allyDamageDistribution,
    ) => {
        const keys = () => (comp().size === 5 ? [...comp().values()] : []);
        const traits = createQueries(() => ({
            queries: keys().map((key) => ({
                queryKey: ["champion-traits", key],
                queryFn: () => fetchChampionTraits(key),
                staleTime: Infinity,
            })),
        }));
        return () => {
            const profile = damage();
            if (!profile || keys().length === 0) return undefined;
            return findWeakSpot(
                profile,
                keys().map((_, i) => traits[i]?.data ?? null),
            );
        };
    };
    const enemy = useWeakSpot(opponentTeamComp, opponentDamageDistribution);
    const ally = useWeakSpot(allyTeamComp, allyDamageDistribution);

    return (
        <>
            <Show when={enemy()}>
                {(spot) => (
                    <p class="mt-1 text-neutral-300">
                        <span class="font-semibold text-opponent">
                            Enemy weak spot:
                        </span>{" "}
                        {weakSpotText(spot())}.
                    </p>
                )}
            </Show>
            <Show when={ally()}>
                {(spot) => (
                    <p class="mt-1 text-neutral-300">
                        <span class="font-semibold text-ally">
                            Your weak spot:
                        </span>{" "}
                        {weakSpotText(spot())}.
                    </p>
                )}
            </Show>
        </>
    );
}

function PhaseBars(props: { phases: number[] }) {
    const barHeight = (chance: number) =>
        Math.min(Math.abs(chance - 0.5) * 100 * POINT_HEIGHT, MAX_BAR);
    /** Each side of the 50% line is only as tall as its tallest bar needs. */
    const sideHeight = (above: boolean) => {
        const bars = props.phases.filter((p) => p >= 0.5 === above);
        if (bars.length === 0) return "8px";
        return `${Math.max(...bars.map(barHeight)) + LABEL_HEIGHT}px`;
    };

    return (
        <div>
            <h4 class="mb-2 font-semibold text-neutral-100">
                Win chance by game length{" "}
                <span class="text-sm font-medium text-neutral-400">
                    minutes
                </span>
            </h4>
            <ol class="flex gap-2">
                <For each={props.phases}>
                    {(chance, i) => {
                        const height = `${barHeight(chance)}px`;
                        const label = () => (
                            <span class="tnum text-sm font-semibold leading-5 text-neutral-50">
                                {formatChance(chance)}
                            </span>
                        );
                        return (
                            <li class="flex-1 text-center">
                                <div
                                    class="box-content flex flex-col items-center justify-end border-b border-neutral-600"
                                    style={{ height: sideHeight(true) }}
                                >
                                    <Show when={chance >= 0.5}>
                                        {label()}
                                        <div
                                            class="w-6 rounded-t-[4px] bg-pos"
                                            style={{ height }}
                                        />
                                    </Show>
                                </div>
                                <div
                                    class="flex flex-col items-center"
                                    style={{ height: sideHeight(false) }}
                                >
                                    <Show when={chance < 0.5}>
                                        <div
                                            class="w-6 rounded-b-[4px] bg-neg"
                                            style={{ height }}
                                        />
                                        {label()}
                                    </Show>
                                </div>
                                <span class="tnum text-xs text-neutral-400">
                                    {PHASE_LABELS[i()]}
                                </span>
                            </li>
                        );
                    }}
                </For>
            </ol>
        </div>
    );
}

function WinChanceParts(props: { winrate: number }) {
    const { allyDraftAnalysis } = useDraftAnalysis();
    const { config } = useUser();

    const parts = () => {
        const draft = allyDraftAnalysis();
        if (!draft) return [];
        return [
            ...(config.ignoreChampionWinrates
                ? []
                : [
                      {
                          label: "Champions",
                          hint: "how strong each pick is",
                          rating:
                              draft.allyChampionRating.totalRating -
                              draft.enemyChampionRating.totalRating,
                      },
                  ]),
            {
                label: "Synergy",
                hint: "how well picks work together",
                rating:
                    draft.allyDuoRating.totalRating -
                    draft.enemyDuoRating.totalRating,
            },
            {
                label: "Matchups",
                hint: "your picks against theirs",
                rating: draft.matchupRating.totalRating,
            },
        ];
    };

    return (
        <div>
            <h4 class="mb-2 font-semibold text-neutral-100">
                Why {(props.winrate * 100).toFixed(1)}%{" "}
                <span class="text-sm font-medium text-neutral-400">
                    points of win chance, against the enemy team
                </span>
            </h4>
            <ul class="flex flex-col gap-3">
                <For each={parts()}>
                    {(part) => (
                        <li class="flex items-center justify-between gap-4">
                            <span>
                                <span class="block text-neutral-100">
                                    {part.label}
                                </span>
                                <span class="block text-xs text-neutral-400">
                                    {part.hint}
                                </span>
                            </span>
                            <span class="flex items-center gap-3">
                                <WinrateBar rating={part.rating} range={10} />
                                <span class="tnum w-10 text-right font-semibold text-neutral-50">
                                    {formatPoints(
                                        (ratingToWinrate(part.rating) - 0.5) *
                                            100,
                                    )}
                                </span>
                            </span>
                        </li>
                    )}
                </For>
            </ul>
        </div>
    );
}
