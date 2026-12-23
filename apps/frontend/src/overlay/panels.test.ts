import { describe, expect, test } from "bun:test";
import { abovePortraits, panelSize, readLayout } from "./panel-layout";
import { readPanelModes } from "./panel-modes";

describe("readPanelModes", () => {
    test("uses the defaults for an empty config", () => {
        expect(readPanelModes({})).toEqual({
            overlayStats: "always",
            overlayItems: "tab",
            overlayTimers: "always",
        });
    });

    test("keeps a panel off that was switched off before", () => {
        const modes = readPanelModes({
            overlayShowStats: false,
            overlayShowItems: true,
        });
        expect(modes.overlayStats).toBe("off");
        expect(modes.overlayItems).toBe("tab");
    });

    test("prefers the new setting and ignores unknown values", () => {
        const modes = readPanelModes({
            overlayShowStats: false,
            overlayStats: "tab",
            overlayTimers: "sometimes",
        });
        expect(modes.overlayStats).toBe("tab");
        expect(modes.overlayTimers).toBe("always");
    });
});

describe("readLayout", () => {
    test("gives unmoved panels the default place", () => {
        expect(readLayout(null).stats).toEqual({ scale: 1 });
        const stored = readLayout({ stats: { x: 0.88, y: 0.4, scale: 1.2 } });
        expect(stored.stats).toEqual({ scale: 1.2 });
    });

    test("keeps a panel where the Player put it", () => {
        const place = { x: 0.92, y: 0.43, scale: 0.85 };
        expect(readLayout({ timers: place }).timers).toEqual(place);
    });
});

test("panels follow the resolution but stay readable", () => {
    expect(panelSize(1440)).toBe(0.85);
    expect(panelSize(2160)).toBeCloseTo(1.275);
    expect(panelSize(720)).toBe(panelSize(1080));
});

test("the timers sit higher above a larger minimap", () => {
    expect(abovePortraits(3)).toBeGreaterThan(abovePortraits(1));
    expect(abovePortraits(3)).toBeLessThan(0.6);
});
