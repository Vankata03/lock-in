import { describe, expect, test } from "bun:test";
import { disableBrowserUi } from "./browser-ui";

/** Dispatches an event and tells whether the browser's own action is blocked. */
function blocked(
    target: EventTarget,
    type: string,
    props: Record<string, unknown> = {},
) {
    const event = Object.assign(new Event(type, { cancelable: true }), props);
    target.dispatchEvent(event);
    return event.defaultPrevented;
}

describe("disableBrowserUi", () => {
    const target = new EventTarget();
    const restore = disableBrowserUi(target as Window);

    test("blocks the context menu, image drag, text selection and keys", () => {
        expect(blocked(target, "contextmenu")).toBe(true);
        expect(blocked(target, "dragstart")).toBe(true);
        expect(blocked(target, "selectstart")).toBe(true);
        expect(blocked(target, "keydown", { key: "F5" })).toBe(true);
    });

    test("blocks middle, right, back and forward, not the left button", () => {
        for (const button of [1, 2, 3, 4]) {
            expect(blocked(target, "mousedown", { button })).toBe(true);
            expect(blocked(target, "mouseup", { button })).toBe(true);
        }
        expect(blocked(target, "mousedown", { button: 0 })).toBe(false);
    });

    test("blocks zoom but leaves the plain wheel to the panels", () => {
        expect(blocked(target, "wheel", { ctrlKey: true })).toBe(true);
        expect(blocked(target, "wheel", { ctrlKey: false })).toBe(false);
    });

    test("can be undone", () => {
        restore();
        expect(blocked(target, "contextmenu")).toBe(false);
    });
});
