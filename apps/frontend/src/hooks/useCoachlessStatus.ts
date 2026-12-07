import { createResource, onCleanup, onMount } from "solid-js";
import { CoachlessStatus, getCoachlessStatus, onCoachlessAuthChanged } from "../api/coachless-api";

/** Coachless login state, kept current by the backend's auth-changed event. Desktop only. */
export function useCoachlessStatus() {
    const [status, { mutate }] = createResource<CoachlessStatus>(getCoachlessStatus);

    onMount(async () => {
        const unlisten = await onCoachlessAuthChanged((s) => mutate(s));
        onCleanup(unlisten);
    });

    return status;
}
