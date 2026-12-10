import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { CoachlessRequest } from "@draftgap/core/src/coachless/types";

export type CoachlessStatus = {
    loggedIn: boolean;
    subscribed: boolean;
    /** Access token expiry, unix seconds. */
    expiresAt: number | null;
};

export function getCoachlessStatus() {
    return invoke<CoachlessStatus>("coachless_status");
}

/** Opens the coachless.gg login window. Resolves when the window is open, not when login finishes. */
export function openCoachlessLogin() {
    return invoke<void>("coachless_login");
}

export function logoutCoachless() {
    return invoke<void>("coachless_logout");
}

export function onCoachlessAuthChanged(cb: (status: CoachlessStatus) => void) {
    return listen<CoachlessStatus>("coachless-auth-changed", (e) =>
        cb(e.payload),
    );
}

export const coachlessRequest: CoachlessRequest = (path, body) =>
    invoke("coachless_request", { path, body: body ?? null });
