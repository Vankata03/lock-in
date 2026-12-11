import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
    LcuEvent,
    lcuEventMatches,
} from "@draftgap/core/src/client/lcu-events";

export type {
    LcuEvent,
    LcuEventType,
} from "@draftgap/core/src/client/lcu-events";
export {
    lcuEventMatches,
    lcuEventValue,
} from "@draftgap/core/src/client/lcu-events";

/*
 * Events pushed by the Rust LCU WebSocket bridge (`lcu_ws.rs`). Subscribed
 * endpoints: champ select session, gameflow phase and session, lobby,
 * end-of-game stats. Outside the desktop app every function is a no-op.
 */

const LCU_EVENT = "lcu-event";
const LCU_WS_STATUS_EVENT = "lcu-ws-status";

type Unlisten = () => void;

/**
 * Wraps `listen` so the caller gets a synchronous unlisten. Resolves to false
 * when the event bridge is unavailable.
 */
function listenSafely<T>(
    event: string,
    handler: (payload: T) => void,
): { unlisten: Unlisten; ready: Promise<boolean> } {
    if (!isTauri())
        return { unlisten: () => {}, ready: Promise.resolve(false) };
    let stopped = false;
    let stop: Unlisten | undefined;
    const ready = listen<T>(event, (e) => {
        if (!stopped) handler(e.payload);
    })
        .then((unlisten) => {
            if (stopped) unlisten();
            else stop = unlisten;
            return true;
        })
        .catch(() => false);
    return {
        unlisten: () => {
            stopped = true;
            stop?.();
        },
        ready,
    };
}

/**
 * Calls `handler` for every LCU event whose uri matches `uriOrPrefix` (see
 * `lcuEventMatches`). Returns the unlisten function. `ready` resolves to
 * false when the event bridge could not be subscribed to.
 */
export function onLcuEvent<T = unknown>(
    uriOrPrefix: string,
    handler: (event: LcuEvent<T>) => void,
) {
    const sub = listenSafely<LcuEvent<T>>(LCU_EVENT, (event) => {
        if (lcuEventMatches(event.uri, uriOrPrefix)) handler(event);
    });
    return Object.assign(sub.unlisten, { ready: sub.ready });
}

/** Calls `handler` whenever the WebSocket bridge connects or disconnects. */
export function onLcuWsStatus(handler: (connected: boolean) => void) {
    const sub = listenSafely<{ connected: boolean }>(
        LCU_WS_STATUS_EVENT,
        (status) => handler(status.connected),
    );
    return Object.assign(sub.unlisten, { ready: sub.ready });
}

/** Whether the WebSocket bridge is connected right now. False outside desktop. */
export async function isLcuWsConnected() {
    if (!isTauri()) return false;
    try {
        return (await invoke("lcu_ws_status")) === true;
    } catch {
        return false;
    }
}
