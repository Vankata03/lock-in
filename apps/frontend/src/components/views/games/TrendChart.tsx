import { Component, For, Show, createSignal } from "solid-js";
import type { TrendPoint } from "@lockin/core/src/progress/progress";

const W = 420;
const H = 150;
const PAD = { left: 38, right: 10, top: 10, bottom: 12 };

type Props = {
    title: string;
    /** What the line is, e.g. "5-game average". */
    lineLabel: string;
    points: TrendPoint[];
    format: (value: number) => string;
    championName: (championId: number) => string;
    /** Per-game dots; off for win rate, where a game is only 0 or 1. */
    dots?: boolean;
    /** A dashed reference line: the Focus Goal, or 50% for win rate. */
    reference?: { value: number; label: string };
    /** Fixed axis range; otherwise it follows the data. */
    range?: [number, number];
};

const formatDate = (ms: number) =>
    new Date(ms).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
    });

/**
 * One metric over the Player's games, oldest on the left: a dot per game
 * (filled for a win, hollow for a loss) and the rolling average as a line.
 */
export const TrendChart: Component<Props> = (props) => {
    const [active, setActive] = createSignal<number>();

    const domain = (): [number, number] => {
        if (props.range) return props.range;
        const values = props.points.flatMap((p) =>
            props.dots ? [p.value, p.average] : [p.average],
        );
        if (props.reference) values.push(props.reference.value);
        const min = Math.min(...values);
        const max = Math.max(...values);
        const pad = (max - min || 1) * 0.08;
        return [Math.max(0, min - pad), max + pad];
    };
    const x = (i: number) =>
        PAD.left +
        (props.points.length < 2 ? 0.5 : i / (props.points.length - 1)) *
            (W - PAD.left - PAD.right);
    const y = (value: number) => {
        const [min, max] = domain();
        return (
            PAD.top +
            (1 - (value - min) / (max - min)) * (H - PAD.top - PAD.bottom)
        );
    };
    const line = () =>
        props.points
            .map(
                (p, i) =>
                    `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.average).toFixed(1)}`,
            )
            .join("");
    const ticks = () => {
        const [min, max] = domain();
        return [min, (min + max) / 2, max];
    };

    const onMove = (e: PointerEvent & { currentTarget: SVGSVGElement }) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const px = ((e.clientX - rect.left) / rect.width) * W;
        const span = W - PAD.left - PAD.right;
        const i = Math.round(
            ((px - PAD.left) / span) * (props.points.length - 1),
        );
        setActive(Math.min(props.points.length - 1, Math.max(0, i)));
    };
    const point = () => {
        const i = active();
        return i === undefined ? undefined : props.points[i];
    };
    const latest = () => props.points[props.points.length - 1];

    return (
        <figure class="card min-w-0 p-3">
            <figcaption class="mb-1 flex items-baseline justify-between gap-2">
                <span class="text-base font-semibold text-neutral-100">
                    {props.title}
                </span>
                <span class="tnum truncate text-xs text-neutral-400">
                    <Show
                        when={point()}
                        fallback={
                            <Show when={latest()}>
                                {(p) =>
                                    `${props.lineLabel} ${props.format(p().average)}`
                                }
                            </Show>
                        }
                    >
                        {(p) =>
                            `${formatDate(p().gameCreation)} · ${props.championName(p().championId)} · ${p().win ? "Win" : "Loss"}${props.dots ? ` · ${props.format(p().value)}` : ""} · avg ${props.format(p().average)}`
                        }
                    </Show>
                </span>
            </figcaption>
            <Show
                when={props.points.length >= 2}
                fallback={
                    <p class="py-10 text-center text-sm text-neutral-400">
                        Not enough games for a trend yet.
                    </p>
                }
            >
                <svg
                    viewBox={`0 0 ${W} ${H}`}
                    class="block w-full touch-none"
                    role="img"
                    aria-label={`${props.title} over ${props.points.length} games, ${props.lineLabel} now ${props.format(latest()!.average)}`}
                    onPointerMove={onMove}
                    onPointerLeave={() => setActive(undefined)}
                >
                    <For each={ticks()}>
                        {(tick) => (
                            <>
                                <line
                                    x1={PAD.left}
                                    x2={W - PAD.right}
                                    y1={y(tick)}
                                    y2={y(tick)}
                                    stroke="var(--color-line)"
                                />
                                <text
                                    x={PAD.left - 6}
                                    y={y(tick) + 3.5}
                                    text-anchor="end"
                                    font-size="10"
                                    fill="var(--color-neutral-400)"
                                >
                                    {props.format(tick)}
                                </text>
                            </>
                        )}
                    </For>
                    <Show when={props.reference}>
                        {(ref) => (
                            <>
                                <line
                                    x1={PAD.left}
                                    x2={W - PAD.right}
                                    y1={y(ref().value)}
                                    y2={y(ref().value)}
                                    stroke="var(--color-amber-300)"
                                    stroke-dasharray="4 4"
                                />
                                <text
                                    x={W - PAD.right}
                                    y={y(ref().value) - 4}
                                    text-anchor="end"
                                    font-size="10"
                                    fill="var(--color-neutral-300)"
                                >
                                    {ref().label}
                                </text>
                            </>
                        )}
                    </Show>
                    <Show when={active() !== undefined}>
                        <line
                            x1={x(active()!)}
                            x2={x(active()!)}
                            y1={PAD.top}
                            y2={H - PAD.bottom}
                            stroke="var(--color-line-strong)"
                        />
                    </Show>
                    <Show when={props.dots}>
                        <For each={props.points}>
                            {(p, i) => (
                                <circle
                                    cx={x(i())}
                                    cy={y(p.value)}
                                    r={active() === i() ? 4 : 2.5}
                                    fill={
                                        p.win
                                            ? "var(--color-pos)"
                                            : "var(--color-primary)"
                                    }
                                    stroke={
                                        p.win
                                            ? "var(--color-pos)"
                                            : "var(--color-neg)"
                                    }
                                    opacity="0.8"
                                />
                            )}
                        </For>
                    </Show>
                    <path
                        d={line()}
                        fill="none"
                        stroke="var(--color-neutral-100)"
                        stroke-width="2"
                        stroke-linejoin="round"
                        stroke-linecap="round"
                    />
                </svg>
            </Show>
        </figure>
    );
};
