import { ratingToWinrate } from "@lockin/core/src/rating/ratings";

/**
 * Background tint for a win-rate cell on the diverging scale: blue above 50%,
 * vermillion below, opacity growing with the distance from 50% and saturating
 * at +-6 points.
 */
export function winrateHeat(winrate: number) {
    if (isNaN(winrate)) return undefined;
    const delta = winrate - 0.5;
    const intensity = Math.min(Math.abs(delta) / 0.06, 1);
    if (intensity < 0.08) return undefined;
    const color = delta > 0 ? "var(--color-pos)" : "var(--color-neg)";
    return `color-mix(in srgb, ${color} ${Math.round(intensity * 26)}%, transparent)`;
}

export function ratingHeat(rating: number) {
    return winrateHeat(ratingToWinrate(rating));
}

/** Same scale for signed deltas in points (WPA, win-rate change). */
export function deltaHeat(delta: number, saturateAt = 3) {
    if (isNaN(delta)) return undefined;
    const intensity = Math.min(Math.abs(delta) / saturateAt, 1);
    if (intensity < 0.08) return undefined;
    const color = delta > 0 ? "var(--color-pos)" : "var(--color-neg)";
    return `color-mix(in srgb, ${color} ${Math.round(intensity * 26)}%, transparent)`;
}
