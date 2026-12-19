import { emitTo } from "@tauri-apps/api/event";
import { isTauri } from "@tauri-apps/api/core";
import type { LockInConfig } from "@lockin/core/src/models/user/Config";
import { OVERLAY_WINDOW_LABEL } from "@lockin/core/src/overlay/window-lifecycle";
import { STORAGE_KEYS } from "../utils/storage-keys";

/** Overlay settings the overlay window reads; part of the app config. */
export type OverlaySettings = Pick<
    LockInConfig,
    "overlayShowStats" | "overlayShowGold"
>;

export const OVERLAY_RESET_LAYOUT_EVENT = "overlay-reset-layout";

/**
 * The overlay settings from the config the main window saves in
 * localStorage, which both windows share. Defaults when missing.
 */
export function readOverlaySettings(): OverlaySettings {
    let stored: Partial<LockInConfig> = {};
    try {
        stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.config) || "{}");
    } catch {
        // unreadable config; use the defaults
    }
    return {
        overlayShowStats: stored.overlayShowStats ?? true,
        overlayShowGold: stored.overlayShowGold ?? true,
    };
}

/** Tells an open overlay to put its panels back in their default places. */
export async function resetOverlayLayout() {
    if (!isTauri()) return;
    await emitTo(OVERLAY_WINDOW_LABEL, OVERLAY_RESET_LAYOUT_EVENT).catch(
        () => undefined,
    );
}
