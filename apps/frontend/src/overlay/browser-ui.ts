/**
 * Turns off what a browser does on its own: the right-click menu, dragging
 * images, selecting text, middle-click scrolling, the back and forward
 * buttons, zoom with Ctrl and the wheel, and every key (reload, print, find,
 * dev tools). The overlay is part of the game screen, so none of it belongs
 * there, and it has no keyboard input of its own: Tab is read in Rust. The panels' own pointer and
 * wheel handlers still run. Returns a function that undoes it.
 */
export function disableBrowserUi(target: Window) {
    const controller = new AbortController();
    const options = {
        capture: true,
        passive: false,
        signal: controller.signal,
    };
    const block = (e: Event) => e.preventDefault();
    for (const type of [
        "contextmenu",
        "dragstart",
        "selectstart",
        "auxclick",
        "keydown",
    ])
        target.addEventListener(type, block, options);
    // Middle click scrolls on press; back and forward navigate on release.
    for (const type of ["mousedown", "mouseup"])
        target.addEventListener(
            type,
            (e) => {
                if ((e as MouseEvent).button !== 0) e.preventDefault();
            },
            options,
        );
    target.addEventListener(
        "wheel",
        (e) => {
            if ((e as WheelEvent).ctrlKey) e.preventDefault();
        },
        options,
    );
    return () => controller.abort();
}
