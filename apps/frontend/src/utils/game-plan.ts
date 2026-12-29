import type { GamePlan } from "@lockin/core/src/draft/game-plan";
import type { WeakSpot } from "@lockin/core/src/draft/weak-spot";

export const TIMING_LABEL: Record<GamePlan["timing"], string> = {
    early: "Stronger early",
    late: "Stronger late",
    steady: "Steady",
};

/** "+5.5" or "−3.1"; a value that rounds to zero has no sign. */
export function formatPoints(points: number) {
    const size = Math.abs(points).toFixed(1);
    if (size === "0.0") return size;
    return `${points > 0 ? "+" : "−"}${size}`;
}

/** Whole percent: the plan is an estimate, not a tenth-of-a-point reading. */
export const formatChance = (chance: number) => `${Math.round(chance * 100)}%`;

export function weakSpotText(spot: WeakSpot) {
    switch (spot.kind) {
        case "damage":
            return `${formatChance(spot.share)} of the damage is ${spot.type}`;
        case "control":
            return "very little crowd control";
        case "frontline":
            return "no real frontline";
    }
}
