import {
    createEffect,
    createMemo,
    createSignal,
    on,
    onCleanup,
} from "solid-js";
import {
    pickTimerState,
    timerEndsAt,
    timerUpdateKey,
} from "@draftgap/core/src/champ-select/timer";
import { ClientState, useLolClient } from "../contexts/LolClientContext";

const TICK_MS = 250;

/**
 * The champion select timer, counting down locally between session updates.
 * The end time is computed once per timer update (not per session event), so
 * repeated events do not restart the countdown. Undefined outside champion
 * select.
 */
export function usePickTimer() {
    const { clientState, champSelectSession } = useLolClient();
    const inChampSelect = () => clientState() === ClientState.InChampSelect;

    const [now, setNow] = createSignal(Date.now());
    createEffect(() => {
        if (!inChampSelect()) return;
        const id = setInterval(() => setNow(Date.now()), TICK_MS);
        onCleanup(() => clearInterval(id));
    });

    const endsAt = createMemo(
        on(
            () => timerUpdateKey(champSelectSession.timer),
            () => timerEndsAt({ ...champSelectSession.timer }, Date.now()),
        ),
    );

    const state = createMemo(() => {
        if (!inChampSelect()) return undefined;
        return pickTimerState(champSelectSession, endsAt(), now());
    });
    return state;
}
