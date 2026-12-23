import { ratingToWinrate } from "@lockin/core/src/rating/ratings";

type Props = {
    rating: number;
    /** Points of win rate at which the bar fills half the track. */
    range?: number;
};

/**
 * Diverging bar centred on 50%: teal grows right for a win-rate gain,
 * coral grows left for a loss. Purely visual; the number sits beside it.
 */
export function WinrateBar(props: Props) {
    const delta = () => (ratingToWinrate(props.rating) - 0.5) * 100;
    const extent = () =>
        Math.min(Math.abs(delta()) / (props.range ?? 6), 1) * 50;

    return (
        <div
            class="relative h-1.5 w-14 sm:w-20 xl:w-28 shrink-0 bg-white/[0.08] rounded-full"
            aria-hidden="true"
        >
            <div class="absolute inset-y-[-2px] left-1/2 w-px bg-neutral-500" />
            <div
                class="absolute inset-y-0 rounded-full transition-[width] duration-300"
                classList={{
                    "bg-pos": delta() >= 0,
                    "bg-neg": delta() < 0,
                }}
                style={{
                    width: `${extent()}%`,
                    left: delta() >= 0 ? "50%" : `${50 - extent()}%`,
                }}
            />
        </div>
    );
}
