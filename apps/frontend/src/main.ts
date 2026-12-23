// Entry of the main window. The settings file is restored first, because the
// app's modules read the settings while they load.
import { restoreSavedSettings } from "./utils/saved-settings";

try {
    await restoreSavedSettings();
} catch (e) {
    console.warn("Could not restore the settings", e);
}
await import("./index");
