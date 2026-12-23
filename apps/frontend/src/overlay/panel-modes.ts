import type {
    LockInConfig,
    OverlayPanelMode,
} from "@lockin/core/src/models/user/Config";

type PanelModes = Pick<
    LockInConfig,
    "overlayStats" | "overlayItems" | "overlayTimers"
>;

const DEFAULTS: PanelModes = {
    overlayStats: "always",
    overlayItems: "tab",
    overlayTimers: "always",
};

/** The on/off switches these settings replaced (up to 4.1.1). */
const OLD_SWITCHES = {
    overlayStats: "overlayShowStats",
    overlayItems: "overlayShowItems",
    overlayTimers: "overlayShowTimers",
} as const;

const MODES: readonly unknown[] = [
    "always",
    "tab",
    "off",
] satisfies OverlayPanelMode[];

/** When each panel shows, from a stored config. A switch that was off stays off. */
export function readPanelModes(stored: Record<string, unknown>): PanelModes {
    const read = (key: keyof PanelModes) => {
        if (MODES.includes(stored[key])) return stored[key] as OverlayPanelMode;
        return stored[OLD_SWITCHES[key]] === false ? "off" : DEFAULTS[key];
    };
    return {
        overlayStats: read("overlayStats"),
        overlayItems: read("overlayItems"),
        overlayTimers: read("overlayTimers"),
    };
}
