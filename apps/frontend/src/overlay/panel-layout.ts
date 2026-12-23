export type PanelName = "stats" | "timers" | "items";

/**
 * Where a panel is. `x` and `y` are fractions of the game's client area, set
 * once the Player drags the panel; without them it has its default place.
 */
export type PanelPlace = { x?: number; y?: number; scale: number };

/**
 * The movable panels. The gold numbers are not here: they follow the game's
 * scoreboard.
 */
export type OverlayLayout = Record<PanelName, PanelPlace>;

export const defaultLayout = (): OverlayLayout => ({
    stats: { scale: 1 },
    timers: { scale: 1 },
    items: { scale: 1 },
});

/** Default places up to 4.1.1, which were stored even when nothing was moved. */
const OLD_DEFAULTS: Record<PanelName, { x: number; y: number }> = {
    stats: { x: 0.88, y: 0.4 },
    timers: { x: 0.88, y: 0.32 },
    items: { x: 0.02, y: 0.35 },
};

/** The layout from the store; panels that were never moved get no place. */
export function readLayout(
    stored: Partial<OverlayLayout> | null,
): OverlayLayout {
    const read = (name: PanelName): PanelPlace => {
        const { x, y, scale = 1 } = stored?.[name] ?? {};
        const old = OLD_DEFAULTS[name];
        if (x === undefined || y === undefined) return { scale };
        if (x === old.x && y === old.y) return { scale };
        return { x, y, scale };
    };
    return {
        stats: read("stats"),
        timers: read("timers"),
        items: read("items"),
    };
}

/**
 * Size of a panel at scale 1 in a window of this height. Panels grow with the
 * game's HUD, but stop shrinking below 1224 pixels so the text stays readable.
 */
export const panelSize = (windowHeight: number) =>
    0.85 * Math.max(windowHeight / 1440, 0.85);

/** The game's largest minimap; used when the client does not tell the size. */
export const MAX_MINIMAP_SCALE = 3;

/**
 * Distance from the bottom of the window to just above the portraits on the
 * minimap, as a fraction of the window's height. That is a row of teammates
 * and, above it, room for the row of dead enemies.
 * `scale` is the game's `MinimapScale` setting.
 */
export function abovePortraits(scale: number) {
    const minimap = 0.2014 * (1 + 0.25 * scale);
    const teammatesAndMargins = 0.13;
    const deadEnemies = 0.07;
    return minimap + teammatesAndMargins + deadEnemies;
}
