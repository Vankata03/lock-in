import { Component, For, Show, createMemo, createSignal } from "solid-js";
import {
    GOAL_METRICS,
    GOAL_METRIC_NAMES,
    type GoalMetric,
    type GoalSuggestion,
    ProgressAverages,
    RECENT_GAMES,
    TREND_WINDOW,
    WIN_RATE_WINDOW,
    describeGoal,
    formatGoalValue,
    goalResults,
    moveTarget,
    progressByChampion,
    recentVersusEarlier,
    suggestGoals,
    suggestedTarget,
    trend,
} from "@lockin/core/src/progress/progress";
import { displayNameByRole } from "@lockin/core/src/models/Role";
import { useDataset } from "../../../contexts/DatasetContext";
import { useUser } from "../../../contexts/UserContext";
import { storedGameRecords } from "../../../pool-comfort/pool-comfort";
import { championName } from "../../../utils/i18n";
import { cn } from "../../../utils/style";
import { Button } from "../../common/Button";
import { ChampionIcon } from "../../icons/ChampionIcon";
import { PostGameCard } from "./PostGameCard";
import { TrendChart } from "./TrendChart";

const percent = (v: number) => `${Math.round(v * 100)}%`;
const oneDigit = (v: number) => v.toFixed(1);
const orDash = (v: number | null, format: (v: number) => string) =>
    v === null ? "–" : format(v);

type AverageKey = "csPerMin" | "deaths" | "damageShare" | "winRate";

const AVERAGES: {
    key: AverageKey;
    label: string;
    format: (v: number) => string;
    lowerIsBetter?: boolean;
}[] = [
    { key: "winRate", label: "Win rate", format: percent },
    { key: "csPerMin", label: "CS/min", format: oneDigit },
    { key: "deaths", label: "Deaths", format: oneDigit, lowerIsBetter: true },
    { key: "damageShare", label: "Damage share", format: percent },
];

/**
 * The Player's own stored Summoner's Rift games: the latest game next to its
 * recommended build, one Focus Goal, how the
 * latest games compare with earlier ones, trends, and averages per champion.
 */
export const MyGamesView: Component = () => {
    const { dataset } = useDataset();
    const { config } = useUser();
    const [selected, setSelected] = createSignal<number>();

    const rows = createMemo(() => progressByChampion(storedGameRecords()));
    const games = createMemo(() => {
        const championId = selected();
        return championId === undefined
            ? storedGameRecords()
            : storedGameRecords().filter((r) => r.championId === championId);
    });
    const champion = (id: number) => dataset()?.championData[String(id)];
    const nameOf = (id: number) => {
        const c = champion(id);
        return c ? championName(c, config) : `Champion ${id}`;
    };
    const comparison = createMemo(() => recentVersusEarlier(games()));
    const reference = (metric: GoalMetric) => {
        const goal = config.focusGoal;
        return goal?.metric === metric
            ? {
                  value: GOAL_METRICS[metric].percent
                      ? goal.target / 100
                      : goal.target,
                  label: "Goal",
              }
            : undefined;
    };

    return (
        <div class="h-full overflow-y-auto px-2 py-3 lg:p-0">
            <Show
                when={rows().length > 0}
                fallback={
                    <p class="text-sm text-neutral-400">
                        No stored games yet. Open the League client once and
                        Lock-In reads your recent match history.
                    </p>
                }
            >
                <div class="max-w-[100rem] space-y-3">
                    <PostGameCard championName={nameOf} />
                    <GoalCard />

                    <div class="flex flex-wrap items-baseline justify-between gap-2 pt-2">
                        <h2 class="text-lg font-semibold text-neutral-100">
                            {selected() === undefined
                                ? "All champions"
                                : nameOf(selected()!)}
                        </h2>
                        <Show when={selected() !== undefined}>
                            <Button
                                variant="secondary"
                                onClick={() => setSelected(undefined)}
                            >
                                Show all champions
                            </Button>
                        </Show>
                    </div>
                    <Comparison
                        recent={comparison().recent}
                        earlier={comparison().earlier}
                    />
                    <div class="grid gap-3 @3xl:grid-cols-2">
                        <TrendChart
                            title="CS per minute"
                            lineLabel={`${TREND_WINDOW}-game average`}
                            points={trend(games(), "csPerMin")}
                            format={oneDigit}
                            championName={nameOf}
                            reference={reference("csPerMin")}
                            dots
                        />
                        <TrendChart
                            title="Deaths"
                            lineLabel={`${TREND_WINDOW}-game average`}
                            points={trend(games(), "deaths")}
                            format={oneDigit}
                            championName={nameOf}
                            reference={reference("deaths")}
                            dots
                        />
                        <TrendChart
                            title="Share of team damage"
                            lineLabel={`${TREND_WINDOW}-game average`}
                            points={trend(games(), "damageShare")}
                            format={percent}
                            championName={nameOf}
                            reference={reference("damageShare")}
                            dots
                        />
                        <TrendChart
                            title="Win rate"
                            lineLabel={`${WIN_RATE_WINDOW}-game average`}
                            points={trend(games(), "win")}
                            format={percent}
                            championName={nameOf}
                            range={[0, 1]}
                            reference={{ value: 0.5, label: "50%" }}
                        />
                    </div>
                    <p class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-400">
                        <span class="inline-flex items-center gap-1.5">
                            <span class="h-2 w-2 rounded-full bg-pos" />
                            Win
                        </span>
                        <span class="inline-flex items-center gap-1.5">
                            <span class="h-2 w-2 rounded-full border border-neg" />
                            Loss
                        </span>
                        <span class="inline-flex items-center gap-1.5">
                            <span class="h-0.5 w-4 bg-neutral-100" />
                            Rolling average
                        </span>
                        <span>
                            Some older games have no team damage, so that chart
                            can show fewer games.
                        </span>
                    </p>

                    <div class="card overflow-x-auto">
                        <table class="tnum w-full text-base">
                            <thead>
                                <tr class="border-b border-line text-left text-xs text-neutral-400">
                                    <th class="px-3 py-2 font-medium">
                                        Champion
                                    </th>
                                    <th class="px-3 py-2 text-right font-medium">
                                        Games
                                    </th>
                                    <For each={AVERAGES}>
                                        {(a) => (
                                            <th class="px-3 py-2 text-right font-medium">
                                                {a.label}
                                            </th>
                                        )}
                                    </For>
                                </tr>
                            </thead>
                            <tbody>
                                <For each={rows()}>
                                    {(row) => (
                                        <tr
                                            class={cn(
                                                "border-b border-line last:border-0",
                                                selected() === row.championId &&
                                                    "bg-white/[0.06]",
                                            )}
                                        >
                                            <td class="px-3 py-1.5">
                                                <button
                                                    class="flex items-center gap-2 font-medium text-neutral-100 hover:text-amber-300"
                                                    aria-pressed={
                                                        selected() ===
                                                        row.championId
                                                    }
                                                    onClick={() =>
                                                        setSelected((s) =>
                                                            s === row.championId
                                                                ? undefined
                                                                : row.championId,
                                                        )
                                                    }
                                                >
                                                    <Show
                                                        when={champion(
                                                            row.championId,
                                                        )}
                                                    >
                                                        <ChampionIcon
                                                            championKey={String(
                                                                row.championId,
                                                            )}
                                                            size={24}
                                                        />
                                                    </Show>
                                                    {nameOf(row.championId)}
                                                </button>
                                            </td>
                                            <td class="px-3 py-1.5 text-right text-neutral-300">
                                                {row.games}
                                            </td>
                                            <For each={AVERAGES}>
                                                {(a) => (
                                                    <td class="px-3 py-1.5 text-right text-neutral-200">
                                                        {orDash(
                                                            row[a.key],
                                                            a.format,
                                                        )}
                                                    </td>
                                                )}
                                            </For>
                                        </tr>
                                    )}
                                </For>
                            </tbody>
                        </table>
                    </div>
                </div>
            </Show>
        </div>
    );
};

/** The latest games next to everything before them. */
const Comparison: Component<{
    recent: ProgressAverages | null;
    earlier: ProgressAverages | null;
}> = (props) => (
    <Show when={props.recent}>
        {(recent) => (
            <dl class="card grid grid-cols-2 divide-line @3xl:grid-cols-4 @3xl:divide-x">
                <For each={AVERAGES}>
                    {(a) => {
                        const now = () => recent()[a.key];
                        const before = () => props.earlier?.[a.key] ?? null;
                        const better = () => {
                            const n = now();
                            const b = before();
                            if (n === null || b === null) return undefined;
                            if (a.format(n) === a.format(b)) return undefined;
                            return n > b !== (a.lowerIsBetter ?? false);
                        };
                        return (
                            <div class="px-4 py-3">
                                <dt class="eyebrow">
                                    {a.label}, last {recent().games}
                                </dt>
                                <dd class="tnum mt-1 flex items-baseline gap-2">
                                    <span class="display text-2xl text-neutral-50">
                                        {orDash(now(), a.format)}
                                    </span>
                                    <Show when={before() !== null}>
                                        <span
                                            class="text-sm"
                                            classList={{
                                                "text-pos": better() === true,
                                                "text-neg": better() === false,
                                                "text-neutral-400":
                                                    better() === undefined,
                                            }}
                                        >
                                            {better() === undefined
                                                ? "same as"
                                                : better()
                                                  ? "better than"
                                                  : "worse than"}{" "}
                                            {a.format(before()!)}
                                        </span>
                                    </Show>
                                </dd>
                            </div>
                        );
                    }}
                </For>
            </dl>
        )}
    </Show>
);

/** Sets the one Focus Goal and shows which of the latest games met it. */
const GoalCard: Component = () => {
    const { config, setConfig } = useUser();
    const goal = () => config.focusGoal;
    const choose = (metric: GoalMetric | "none") =>
        setConfig(
            "focusGoal",
            metric === "none"
                ? null
                : {
                      metric,
                      target: suggestedTarget(metric, storedGameRecords()),
                  },
        );
    const change = (direction: 1 | -1) => {
        const g = goal();
        if (g)
            setConfig("focusGoal", {
                metric: g.metric,
                target: moveTarget(g, direction),
            });
    };
    const suggestions = createMemo(() =>
        suggestGoals(storedGameRecords(), goal()),
    );
    const results = createMemo(() => {
        const g = goal();
        return g
            ? goalResults(g, storedGameRecords(), RECENT_GAMES).reverse()
            : [];
    });

    return (
        <section class="card p-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 class="text-lg font-semibold text-neutral-100">
                        Focus goal
                    </h2>
                    <p class="text-sm text-neutral-400">
                        One thing to work on. The overlay's stats panel shows it
                        during the game.
                    </p>
                </div>
                <select
                    class="h-8 cursor-pointer rounded-full bg-white/[0.1] px-3 text-sm text-neutral-100"
                    aria-label="Focus goal"
                    value={goal()?.metric ?? "none"}
                    onChange={(e) =>
                        choose(e.currentTarget.value as GoalMetric | "none")
                    }
                >
                    <option value="none" class="bg-neutral-900">
                        No goal
                    </option>
                    <For each={GOAL_METRIC_NAMES}>
                        {(metric) => (
                            <option value={metric} class="bg-neutral-900">
                                {GOAL_METRICS[metric].label}
                            </option>
                        )}
                    </For>
                </select>
            </div>
            <Show when={goal()}>
                {(g) => (
                    <div class="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line pt-3">
                        <div class="flex items-center gap-2">
                            <span class="text-base text-neutral-300">
                                {GOAL_METRICS[g().metric].lowerIsBetter
                                    ? "At most"
                                    : "At least"}
                            </span>
                            <Button
                                variant="secondary"
                                aria-label="Lower the target"
                                onClick={() => change(-1)}
                            >
                                −
                            </Button>
                            <span
                                class="display tnum min-w-10 text-center text-2xl text-neutral-50"
                                aria-live="polite"
                            >
                                {formatGoalValue(g().metric, g().target)}
                            </span>
                            <Button
                                variant="secondary"
                                aria-label="Raise the target"
                                onClick={() => change(1)}
                            >
                                +
                            </Button>
                            <span class="text-base text-neutral-300">
                                {GOAL_METRICS[g().metric].unit.trim()}
                            </span>
                        </div>
                        <div class="flex items-center gap-3">
                            <ol
                                class="flex gap-1"
                                aria-label="Latest games, newest last"
                            >
                                <For each={results()}>
                                    {(r) => (
                                        <li
                                            class={cn(
                                                "tnum grid h-7 min-w-7 place-items-center rounded-full border px-2 text-xs font-medium",
                                                r.met
                                                    ? "border-pos bg-pos/20 text-neutral-50"
                                                    : "border-line-strong text-neutral-400",
                                            )}
                                            title={r.met ? "Met" : "Missed"}
                                        >
                                            {formatGoalValue(
                                                g().metric,
                                                r.value,
                                            )}
                                        </li>
                                    )}
                                </For>
                            </ol>
                            <span class="text-sm text-neutral-400">
                                {results().filter((r) => r.met).length} of last{" "}
                                {results().length} games
                            </span>
                        </div>
                    </div>
                )}
            </Show>
            <Show when={suggestions().length > 0}>
                <div
                    class="mt-3 border-t border-line pt-3"
                    data-goal-suggestions
                >
                    <h3 class="eyebrow">
                        {goal() ? "Next step" : "Suggested"}
                    </h3>
                    <ul class="mt-2 space-y-3">
                        <For each={suggestions()}>
                            {(s) => (
                                <li class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                                    <div>
                                        <p class="text-base text-neutral-100 first-letter:uppercase">
                                            {describeGoal(s.goal)}
                                        </p>
                                        <p class="tnum text-sm text-neutral-400">
                                            {suggestionReason(s)}
                                        </p>
                                    </div>
                                    <Button
                                        variant="secondary"
                                        onClick={() =>
                                            setConfig("focusGoal", s.goal)
                                        }
                                    >
                                        Use this goal
                                    </Button>
                                </li>
                            )}
                        </For>
                    </ul>
                </div>
            </Show>
        </section>
    );
};

/** The Player's own numbers behind a suggestion; no claim about winning. */
function suggestionReason(s: GoalSuggestion) {
    const { digits, percent } = GOAL_METRICS[s.goal.metric];
    // One digit more than whole numbers show, or 1.4 and 0.8 wards look equal.
    const show = (value: number) =>
        `${value.toFixed(digits === 0 && s.average < 20 ? 1 : digits === 1 ? 2 : 0)}${percent ? "%" : ""}`;
    const before =
        s.earlierAverage === null
            ? ""
            : `, ${show(s.earlierAverage)} before that`;
    return `Your last ${s.games} ${displayNameByRole[s.role]} games average ${show(s.average)}${before}. You met this target in ${s.met} of them.`;
}
