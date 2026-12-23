/* @refresh reload */
// Entry of the in-game overlay (`overlay.html`): a transparent, click-through
// window over the game, opened and closed by the main window.
import "@fontsource-variable/figtree";
import { render } from "solid-js/web";

import "../index.css";
import { OverlayApp } from "./OverlayApp";
import { disableBrowserUi } from "./browser-ui";

disableBrowserUi(window);

// Dev only: `?mock=ingame` stands in for the desktop backend (see dev/mock-desktop.ts).
if (import.meta.env.DEV && new URLSearchParams(location.search).has("mock")) {
    await (await import("../dev/mock-desktop")).installDesktopMocks();
}

render(() => <OverlayApp />, document.getElementById("root")!);
