import { createQuery } from "@tanstack/solid-query";
import {
    MAYHEM_CHECK_MS,
    getChampionCards,
    loadMayhemStats,
} from "../api/mayhem-api";
import { useChampSelectQueue } from "../champ-select/useChampSelectQueue";
import { useMedia } from "../hooks/useMedia";

const CARDS_POLL_MS = 1500;

/** True in the champion select of an ARAM: Mayhem game. */
export function useInMayhemSelect() {
    const queue = useChampSelectQueue();
    return () => queue()?.kind === "mayhem";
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
