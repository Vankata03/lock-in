/* @refresh reload */
// Entry of the in-game overlay (`overlay.html`): a transparent, click-through
// window over the game, opened and closed by the main window.
import { render } from "solid-js/web";

import "../index.css";
import { OverlayApp } from "./OverlayApp";
import { disableBrowserUi } from "./browser-ui";

disableBrowserUi(window);

render(() => <OverlayApp />, document.getElementById("root")!);
