import { createMemo } from "solid-js";
import {
    classifyQueue,
    QUEUE_LABEL,
} from "@lockin/core/src/champ-select/queue";
import { ClientState, useLolClient } from "../contexts/LolClientContext";

/**
 * The queue of the current champion select and whether advice is given in
 * it. Undefined outside champion select, where advice is always on.
 */
export function useChampSelectQueue() {
    const { clientState, champSelectSession, gameflowSession } = useLolClient();
    const queue = createMemo(() => {
        if (clientState() !== ClientState.InChampSelect) return undefined;
        const g = gameflowSession();
        const q = classifyQueue(
            g?.gameData?.queue?.id,
            g?.map?.id ?? g?.gameData?.queue?.mapId,
            champSelectSession.isCustomGame ||
                g?.gameData?.isCustomGame === true,
        );
        return { ...q, label: QUEUE_LABEL[q.kind] };
    });
    return queue;
}

/**
 * False in an ARAM or ARAM: Mayhem champion select: the estimated win chance
 * comes from Summoner's Rift lanes and means nothing there.
 */
export function useWinChanceShown() {
    const queue = useChampSelectQueue();
    return () => queue()?.kind !== "aram" && queue()?.kind !== "mayhem";
}

/** False only in a champion select where advice is off (ARAM, Arena, custom games). */
export function useAdviceEnabled() {
    const queue = useChampSelectQueue();
    return () => queue()?.adviceEnabled ?? true;
}
