import { createSignal } from "solid-js";
import { createQuery } from "@tanstack/solid-query";
import type { AbyssMode } from "@lockin/core/src/mayhem/item-set";
import {
    classifyQueue,
    type QueueKind,
} from "@lockin/core/src/champ-select/queue";
import { ARAM_CHECK_MS, loadAramBuild, loadAramStats } from "../api/aram-api";
import {
    MAYHEM_CHECK_MS,
    getChampionCards,
    loadMayhemStats,
} from "../api/mayhem-api";
import {
    useChampSelectQueue,
    useQueueKind,
} from "../champ-select/useChampSelectQueue";
import { useLolClient } from "../contexts/LolClientContext";
import { useMedia } from "../hooks/useMedia";

const CARDS_POLL_MS = 1500;

/** The mode the ARAM view shows; champion select sets it to its own. */
export const [shownMode, setShownMode] = createSignal<AbyssMode>("aram");

export function abyssMode(kind: QueueKind | undefined): AbyssMode | undefined {
    return kind === "aram" || kind === "mayhem" ? kind : undefined;
}

/** The mode of the current champion select; undefined outside ARAM modes. */
export function useAbyssSelect() {
    const queue = useChampSelectQueue();
    return () => abyssMode(queue()?.kind);
}

/** The mode of the current lobby; undefined outside ARAM modes. */
export function useAbyssLobby() {
    const { lobby } = useLolClient();
    return () => {
        const config = lobby()?.gameConfig;
        return abyssMode(
            classifyQueue(config?.queueId, undefined, !!config?.isCustom).kind,
        );
    };
}

/** Whether an ARAM mode is in the lobby, in champion select or being played. */
export function useAbyssLive() {
    const kind = useQueueKind();
    const lobbyMode = useAbyssLobby();
    return () =>
        (abyssMode(kind()) ?? (kind() ? undefined : lobbyMode())) !== undefined;
}

export function useMayhemStats(enabled: () => boolean = () => true) {
    const { isDesktop } = useMedia();
    return createQuery(() => ({
        queryKey: ["mayhem-stats"],
        queryFn: loadMayhemStats,
        enabled: isDesktop && enabled(),
        staleTime: MAYHEM_CHECK_MS,
        gcTime: Infinity,
        retry: 1,
    }));
}

export function useAramStats(enabled: () => boolean = () => true) {
    const { isDesktop } = useMedia();
    return createQuery(() => ({
        queryKey: ["aram-stats"],
        queryFn: loadAramStats,
        enabled: isDesktop && enabled(),
        staleTime: ARAM_CHECK_MS,
        gcTime: Infinity,
        retry: 1,
    }));
}

export function useAramBuild(championId: () => number, patch: () => string) {
    return createQuery(() => ({
        queryKey: ["aram-build", championId(), patch()],
        queryFn: () => loadAramBuild(championId(), patch()),
        staleTime: ARAM_CHECK_MS,
        gcTime: Infinity,
        retry: 1,
    }));
}

/** The client has no event we subscribe to for the cards, so they are polled. */
export function useChampionCards(enabled: () => boolean) {
    return createQuery(() => ({
        queryKey: ["mayhem-cards"],
        queryFn: getChampionCards,
        enabled: enabled(),
        refetchInterval: CARDS_POLL_MS,
        staleTime: 0,
        gcTime: 0,
    }));
}
