import type { JSX } from "solid-js";

/** Text colors, light enough to read on the see-through surface. */
export const C = {
    text: "#ffffff",
    label: "#eceef2",
    muted: "#c6cfdb",
    ahead: "#6fe3cf",
    behind: "#ff8d87",
    ally: "#7cc4ff",
    enemy: "#ff8d87",
    soon: "#ffdc85",
};

/** The see-through surface under every pill and panel. */
export const surface = (shadow: string): JSX.CSSProperties => ({
    background: "linear-gradient(rgba(42, 52, 66, 0.8), rgba(20, 27, 37, 0.8))",
    "box-shadow": `inset 0 1px 0 rgba(255, 255, 255, 0.27), inset 0 0 0 1px rgba(255, 255, 255, 0.1), ${shadow}`,
});
