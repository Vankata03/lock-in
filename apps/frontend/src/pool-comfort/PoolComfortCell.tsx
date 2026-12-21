import { For, JSX, Show } from "solid-js";
import { PoolComfort } from "@lockin/core/src/pool-comfort/comfort";
import { tooltip } from "../directives/tooltip";
// eslint-disable-next-line
tooltip;

const CONFIDENCE_LABEL = { low: "low", medium: "med", high: "high" } as const;

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const pts = (x: number) => `${x >= 0 ? "+" : ""}${x.toFixed(1)}`;

function signalLines(comfort: PoolComfort) {
    const lines: { label: string; text: string }[] = [];
    const { csPerMin, damageShare, deaths } = comfort.signals;
    if (csPerMin)
        lines.push({
            label: "CS/min",
            text: `${csPerMin.value.toFixed(1)} vs ${csPerMin.baseline.toFixed(1)} (${pts(csPerMin.points)})`,
        });
    if (damageShare)
        lines.push({
            label: "Damage share",
            text: `${pct(damageShare.value)} vs ${pct(damageShare.baseline)} (${pts(damageShare.points)})`,
        });
    if (deaths)
        lines.push({
            label: "Deaths/game",
            text: `${deaths.value.toFixed(1)} vs ${deaths.baseline.toFixed(1)} (${pts(deaths.points)})`,
        });
    return lines;
}

function Tooltip(props: { comfort: PoolComfort }): JSX.Element {
    const c = () => props.comfort;
    return (
        <div class="text-xs leading-relaxed max-w-72">
            <div class="font-semibold mb-1">
                Pool Comfort {pts(c().delta)} pts ({c().confidence} Confidence)
            </div>
            <div>
                Your games: {c().games} ({c().wins}W {c().games - c().wins}L,{" "}
                {pct(c().wins / c().games)})
            </div>
            <div>
                Shrunk win rate {pct(c().shrunkWinRate)} vs{" "}
                {pct(c().populationWinRate)} for everyone (
                {pts(c().winRatePoints)})
            </div>
            <For each={signalLines(c())}>
                {(line) => (
                    <div>
                        {line.label}: {line.text}
                    </div>
                )}
            </For>
            <Show when={c().masteryPoints !== undefined}>
                <div>
                    Mastery {c().masteryPoints!.toLocaleString()} pts (
                    {pts(c().masteryNudge)})
                </div>
            </Show>
            <div class="mt-1 text-neutral-400">
                Signals compare with your own average on this role across all
                champions; the draft data has no per-champion CS, damage share
                or deaths. Not part of the draft win rate.
            </div>
        </div>
    );
}

/** Pool Comfort for one pool champion; undefined shows nothing. */
export function PoolComfortCell(props: {
    comfort: PoolComfort | null | undefined;
}) {
    return (
        <Show when={props.comfort !== undefined}>
            <Show
                when={props.comfort}
                fallback={
                    <span
                        class="text-[0.8125rem] text-neutral-500 whitespace-nowrap"
                        // @ts-ignore
                        use:tooltip={{
                            content:
                                "No games yet on this champion in this role",
                        }}
                    >
                        no games
                    </span>
                }
            >
                {(comfort) => (
                    <span
                        class="inline-flex items-baseline gap-1.5 whitespace-nowrap tnum"
                        data-pool-comfort={comfort().delta.toFixed(2)}
                        // @ts-ignore
                        use:tooltip={{
                            content: <Tooltip comfort={comfort()} />,
                        }}
                    >
                        <span
                            class="font-semibold"
                            classList={{
                                "text-winrate-good": comfort().delta >= 0.5,
                                "text-winrate-meh": comfort().delta <= -0.5,
                                "text-neutral-300":
                                    Math.abs(comfort().delta) < 0.5,
                            }}
                        >
                            {pts(comfort().delta)}
                        </span>
                        <span
                            class="text-[0.8125rem] text-neutral-500"
                            classList={{
                                "text-neutral-300!":
                                    comfort().confidence === "high",
                            }}
                        >
                            {CONFIDENCE_LABEL[comfort().confidence]}
                        </span>
                    </span>
                )}
            </Show>
        </Show>
    );
}
