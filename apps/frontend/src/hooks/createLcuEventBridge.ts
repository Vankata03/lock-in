import { createSignal } from "solid-js";
import {
    isLcuWsConnected,
    lcuEventValue,
    onLcuEvent,
    onLcuWsStatus,
} from "../api/lcu-events";
import { LolChampSelectChampSelectSession } from "../types/Lcu";
import { LcuGameflowSession, LcuLobby } from "../types/LcuClientData";

type Handlers = {
    /** `null` when champion select ended (Delete). */
    onChampSelectSession: (
        session: LolChampSelectChampSelectSession | null,
    ) => void;
    onGameflowPhase: (phase: string | null) => void;
    onGameflowSession: (session: LcuGameflowSession | null) => void;
    onLobby: (lobby: LcuLobby | null) => void;
    /** Called when the WebSocket bridge connects or disconnects. */
    onConnectedChange: (connected: boolean) => void;
};

/**
 * Subscribes to the LCU WebSocket bridge events the League client context
 * needs. `connected()` is true while the bridge has an open connection and
 * `bridgeAvailable()` once every Tauri listener was registered.
 */
export function createLcuEventBridge(handlers: Handlers) {
    const [connected, setConnected] = createSignal(false);
    const [bridgeAvailable, setBridgeAvailable] = createSignal(false);
    let unlisteners: (() => void)[] = [];
    let generation = 0;

    const updateConnected = (value: boolean) => {
        if (connected() === value) return;
        setConnected(value);
        handlers.onConnectedChange(value);
    };

    const start = () => {
        if (unlisteners.length) return;
        const current = ++generation;
        const subs = [
            onLcuEvent<LolChampSelectChampSelectSession>(
                "/lol-champ-select/v1/session",
                (e) => handlers.onChampSelectSession(lcuEventValue(e)),
            ),
            onLcuEvent<string>("/lol-gameflow/v1/gameflow-phase", (e) =>
                handlers.onGameflowPhase(lcuEventValue(e)),
            ),
            onLcuEvent<LcuGameflowSession>("/lol-gameflow/v1/session", (e) =>
                handlers.onGameflowSession(lcuEventValue(e)),
            ),
            onLcuEvent<LcuLobby>("/lol-lobby/v2/lobby", (e) =>
                handlers.onLobby(lcuEventValue(e)),
            ),
            onLcuWsStatus(updateConnected),
        ];
        unlisteners = subs;
        // Runs once after the listeners are registered; reads signals on purpose.
        // eslint-disable-next-line solid/reactivity
        void Promise.all(subs.map((s) => s.ready)).then(async (ready) => {
            if (current !== generation) return;
            const available = ready.every(Boolean);
            setBridgeAvailable(available);
            if (!available) return;
            const isConnected = await isLcuWsConnected();
            if (current === generation) updateConnected(isConnected);
        });
    };

    const stop = () => {
        generation++;
        unlisteners.forEach((unlisten) => unlisten());
        unlisteners = [];
        setBridgeAvailable(false);
        setConnected(false);
    };

    return { connected, bridgeAvailable, start, stop };
}
