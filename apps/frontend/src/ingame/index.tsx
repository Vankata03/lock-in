/* @refresh reload */
// Entry of the in-game window (`ingame.html`): a normal, separate window,
// not an overlay. Opened and closed by the main window.
import { render } from "solid-js/web";

import "../index.css";
import { InGameApp } from "./InGameApp";

render(() => <InGameApp />, document.getElementById("root")!);
