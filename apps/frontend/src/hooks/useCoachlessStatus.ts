import { createResource, onCleanup, onMount } from "solid-js";
import { CoachlessStatus, getCoachlessStatus, onCoachlessAuthChanged } from "../api/coachless-api";

/** Coachless login state, kept current by the backend's auth-changed event. Desktop only. */
export function useCoachlessStatus() {
    const [status, { mutate }] = createResource<CoachlessStatus>(getCoachlessStatus);

    onMount(() => {
        // Register cleanup synchronously: after an await there is no owner.
        const unlisten = onCoachlessAuthChanged((s) => mutate(s));
        onCleanup(() => void unlisten.then((stop) => stop()));
    });

    return status;
}
