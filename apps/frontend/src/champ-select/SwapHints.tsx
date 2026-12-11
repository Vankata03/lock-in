import { Component, For, Show, createMemo } from "solid-js";
import { swapOffers } from "@draftgap/core/src/champ-select/swap";
import { useLolClient } from "../contexts/LolClientContext";
import { useDataset } from "../contexts/DatasetContext";
import { ChampionIcon } from "../components/icons/ChampionIcon";
import { displayNameByRole, Role } from "@draftgap/core/src/models/Role";

const POSITION_TO_ROLE: Record<string, Role> = {
    top: Role.Top,
    jungle: Role.Jungle,
    middle: Role.Middle,
    bottom: Role.Bottom,
    utility: Role.Support,
};

const ordinal = (n: number) =>
    n +
    (["th", "st", "nd", "rd"][
        n % 10 > 3 || [11, 12, 13].includes(n) ? 0 : n % 10
    ] ?? "th");

/**
 * What accepting a pending pick order swap or champion trade changes for the
 * Player. Information only: there is nothing here to accept or decline.
 */
export const SwapHints: Component = () => {
    const { champSelectSession } = useLolClient();
    const { dataset } = useDataset();
    const offers = createMemo(() => swapOffers(champSelectSession));
    const championName = (id: number | undefined) =>
        id === undefined
            ? "an unknown champion"
            : (dataset()?.championData[String(id)]?.name ?? `Champion ${id}`);
    const hasChampion = (id: number | undefined) =>
        id !== undefined && dataset()?.championData[String(id)] !== undefined;
    /** "Support teammate", or "teammate" when lanes are not assigned. */
    const lane = (slotIndex: number) => {
        const role =
            POSITION_TO_ROLE[
                champSelectSession.myTeam[slotIndex]?.assignedPosition ?? ""
            ];
        return role === undefined
            ? "teammate"
            : `${displayNameByRole[role]} teammate`;
    };

    return (
        <>
            <For each={offers().pickOrderSwaps}>
                {(swap) => {
                    const later = () =>
                        swap.after.enemyPicksBefore >
                        swap.before.enemyPicksBefore;
                    const earlier = () =>
                        swap.after.enemyPicksBefore <
                        swap.before.enemyPicksBefore;
                    return (
                        <div
                            class="rounded-xl bg-sky-400/[0.06] ring-1 ring-inset ring-sky-300/20 px-3 py-2 text-xs text-neutral-300"
                            data-testid="swap-hint"
                        >
                            <span class="font-semibold text-sky-200">
                                Pick order swap offered by your{" "}
                                {lane(swap.otherSlotIndex)}
                            </span>
                            <span class="mx-2 text-neutral-600">·</span>
                            Your pick: {ordinal(
                                swap.before.teamPickNumber,
                            )} →{" "}
                            <span class="font-semibold text-neutral-100">
                                {ordinal(swap.after.teamPickNumber)}
                            </span>{" "}
                            (overall {swap.before.pickNumber} →{" "}
                            {swap.after.pickNumber})
                            <span class="mx-2 text-neutral-600">·</span>
                            Enemy picks known before your pick:{" "}
                            {swap.before.enemyPicksBefore} →{" "}
                            <span class="font-semibold text-neutral-100">
                                {swap.after.enemyPicksBefore}
                            </span>
                            <Show when={later()}>
                                <span class="text-neutral-500">
                                    {" "}
                                    (Blindability matters less)
                                </span>
                            </Show>
                            <Show when={earlier()}>
                                <span class="text-neutral-500">
                                    {" "}
                                    (Blindability matters more)
                                </span>
                            </Show>
                        </div>
                    );
                }}
            </For>
            <For each={offers().trades}>
                {(trade) => (
                    <div
                        class="flex items-center gap-2 rounded-xl bg-sky-400/[0.06] ring-1 ring-inset ring-sky-300/20 px-3 py-2 text-xs text-neutral-300"
                        data-testid="trade-hint"
                    >
                        <span class="font-semibold text-sky-200">
                            Champion trade offered by your{" "}
                            {lane(trade.otherSlotIndex)}
                        </span>
                        <span class="text-neutral-600">·</span>
                        <span>You would get</span>
                        <Show when={hasChampion(trade.getsChampionId)}>
                            <ChampionIcon
                                championKey={String(trade.getsChampionId)}
                                size={20}
                                class="rounded"
                            />
                        </Show>
                        <span class="font-semibold text-neutral-100">
                            {championName(trade.getsChampionId)}
                        </span>
                        <Show when={trade.givesChampionId !== undefined}>
                            <span class="text-neutral-500">
                                for your {championName(trade.givesChampionId)}
                            </span>
                        </Show>
                    </div>
                )}
            </For>
        </>
    );
};
