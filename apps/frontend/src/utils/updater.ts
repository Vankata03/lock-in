import { check } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import {
    createErrorToast,
    createUpToDateToast,
    createUpdateAvailableToast,
} from "./toast";

// Updates come from this repo's GitHub Releases (see the updater endpoint in
// tauri.conf.json). A silent check stays quiet when there is no update or the
// check fails; a manual check reports both outcomes.
export async function checkForUpdate({ silent }: { silent: boolean }) {
    try {
        const update = await check();
        if (!update) {
            if (!silent) createUpToDateToast();
            return;
        }

        createUpdateAvailableToast(async () => {
            try {
                await update.downloadAndInstall();
                await relaunch();
            } catch (e) {
                console.error("Update install failed:", e);
                createErrorToast("Could not install the update.");
            }
        }, update.version);
    } catch (e) {
        console.error("Update check failed:", e);
        if (!silent) createErrorToast("Could not check for updates.");
    }
}
