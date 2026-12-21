import { Component, For, Show } from "solid-js";
import { PickOrderPick } from "@lockin/core/src/draft/pick-order";
import { displayNameByRole, Role } from "@lockin/core/src/models/Role";
import { ClientState, useLolClient } from "../../contexts/LolClientContext";
import { useDataset } from "../../contexts/DatasetContext";
import { useDraftAnalysis } from "../../contexts/DraftAnalysisContext";
import { ChampionIcon } from "../icons/ChampionIcon";
import { cn } from "../../utils/style";
import { useBuild } from "../../contexts/BuildContext";
import { useDraftView } from "../../contexts/DraftViewContext";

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
        n % 10 > 3 || [11, 12, 13].includes(n % 100) ? 0 : n % 10
    ] ?? "th");

/**
 * Live champion select pick order: every pick turn in draft order, the turn in
 * progress, the local player's slot, and whether the enemy laner is known yet.
 */
export const PickOrderStrip: Component = () => {
    const { clientState, pickOrder, champSelectSession } = useLolClient();
    const { dataset } = useDataset();
    const { allyTeamComp, opponentTeamComp } = useDraftAnalysis();

    /** Assigned lane for allies; for enemies, the lane DraftGap infers once they lock. */
    const pickRole = (pick: PickOrderPick) => {
        if (pick.team === "ally") {
            const position =
                champSelectSession.myTeam[pick.slotIndex]?.assignedPosition;
            if (position) return POSITION_TO_ROLE[position];
        }
        if (pick.championId === undefined) return undefined;
        const comp = pick.team === "ally" ? allyTeamComp() : opponentTeamComp();
        const key = String(pick.championId);
        return [...comp.entries()].find(([, k]) => k === key)?.[0];
    };

    const myRole = () => {
        const me = pickOrder().myPick;
        if (!me) return undefined;
        const position =
            champSelectSession.myTeam[me.slotIndex]?.assignedPosition;
        return position ? POSITION_TO_ROLE[position] : undefined;
    };

    const enemyLaner = () => {
        const role = myRole();
        return role === undefined ? undefined : opponentTeamComp().get(role);
    };

    const hasChampion = (pick: PickOrderPick) =>
        pick.championId !== undefined &&
        dataset()?.championData[String(pick.championId)] !== undefined;

    const status = () => {
        const order = pickOrder();
        const me = order.myPick;
        if (!me) return undefined;
        if (me.completed) return "Locked in";
        if (order.myTurnReached) return "Your turn";
        return `${order.picksUntilMe} ${order.picksUntilMe === 1 ? "pick" : "picks"} until you`;
    };

    const nowPicking = () => {
        const live = pickOrder().liveTurn;
        if (!live) return undefined;
        const open = live.picks.filter((p) => !p.completed);
        if (open.length === 0) return undefined;
        const who = open
            .map((p) =>
                p.isMe
                    ? "you"
                    : `${p.team === "ally" ? "ally" : "enemy"} ${p.teamNumber}`,
            )
            .join(" and ");
        return { team: live.team, who: who[0]!.toUpperCase() + who.slice(1) };
    };

    const laneText = () => {
        const role = myRole();
        if (role === undefined) return undefined;
        const key = enemyLaner();
        const lane = displayNameByRole[role];
        if (key)
            return `Enemy ${lane}: ${dataset()?.championData[key]?.name ?? "?"}`;
        return pickOrder().myTurnReached || pickOrder().myPick?.completed
            ? `Enemy ${lane} unknown: blind pick`
            : `Enemy ${lane} not picked yet`;
    };

    const { setBuildPick } = useBuild();
    const { currentDraftView, setCurrentDraftView } = useDraftView();
    const openMyBuild = () => {
        const me = pickOrder().myPick;
        if (!me) return;
        setBuildPick({ team: "ally", index: me.slotIndex });
        setCurrentDraftView({ type: "builds" });
    };

    const tone = () => {
        const order = pickOrder();
        if (order.myPick?.completed) return "done";
        if (order.myTurnReached) return "now";
        return "wait";
    };

    const laneChampionKey = () => enemyLaner();

    return (
        <Show
            when={
                clientState() === ClientState.InChampSelect &&
                pickOrder().turns.length > 0
            }
        >
            <div class="flex-1 min-w-0 flex items-center gap-3 overflow-hidden">
                <Show when={pickOrder().myPick}>
                    {(me) => (
                        <>
                            <span
                                class={cn(
                                    "shrink-0 text-sm font-semibold whitespace-nowrap text-neutral-50",
                                    tone() === "now" && "text-amber-200",
                                    tone() === "done" && "text-ally",
                                )}
                                title={`You pick ${ordinal(me().teamNumber)}${
                                    myRole() !== undefined
                                        ? `, ${displayNameByRole[myRole()!]}`
                                        : ""
                                }`}
                            >
                                {tone() === "now"
                                    ? "Your turn to pick"
                                    : status()}
                            </span>
                            <Show when={laneText()}>
                                <span class="hidden @xl:flex items-center gap-1.5 min-w-0 text-sm text-neutral-300">
                                    <Show
                                        when={laneChampionKey()}
                                        fallback={
                                            <span class="shrink-0 w-[18px] h-[18px] rounded-sm border border-dashed border-neutral-600 grid place-items-center text-neutral-500 text-[0.6875rem]">
                                                ?
                                            </span>
                                        }
                                    >
                                        <ChampionIcon
                                            championKey={laneChampionKey()!}
                                            size={18}
                                            class="shrink-0 rounded-sm ring-1 ring-opponent/60"
                                        />
                                    </Show>
                                    <span class="truncate">{laneText()}</span>
                                </span>
                            </Show>
                            <Show
                                when={
                                    tone() === "done" &&
                                    currentDraftView().type !== "builds"
                                }
                            >
                                <button
                                    class="shrink-0 text-sm font-semibold rounded-md bg-amber-300 text-neutral-950 px-2.5 h-7 hover:bg-amber-200 whitespace-nowrap transition-colors"
                                    onClick={openMyBuild}
                                >
                                    Open my build
                                </button>
                            </Show>
                        </>
                    )}
                </Show>
                <div
                    class="ml-auto hidden @4xl:flex items-center gap-1 shrink-0"
                    aria-label="Pick order"
                    title={
                        nowPicking()
                            ? `Now picking: ${nowPicking()!.who}`
                            : undefined
                    }
                >
                    <For each={pickOrder().turns}>
                        {(turn) => (
                            <div
                                class={cn(
                                    "flex gap-0.5 rounded-sm p-0.5 ring-1 ring-inset transition-opacity",
                                    turn.inProgress
                                        ? "ring-amber-300/70 bg-amber-300/10"
                                        : "ring-transparent",
                                    turn.completed && "opacity-60",
                                )}
                            >
                                <For each={turn.picks}>
                                    {(pick) => (
                                        <div
                                            title={`${pick.team === "ally" ? "Ally" : "Enemy"} pick ${pick.teamNumber}${pick.isMe ? " (you)" : ""}${
                                                pickRole(pick) !== undefined
                                                    ? `, ${displayNameByRole[pickRole(pick)!]}`
                                                    : ""
                                            }`}
                                            class={cn(
                                                "relative h-6 w-6 rounded-[3px] flex items-center justify-center text-[0.6875rem] font-semibold border-b-2 overflow-hidden",
                                                pick.team === "ally"
                                                    ? "bg-ally/10 text-sky-200 border-ally"
                                                    : "bg-opponent/10 text-rose-200 border-opponent",
                                                pick.isMe &&
                                                    "ring-1 ring-amber-300",
                                            )}
                                        >
                                            <Show
                                                when={hasChampion(pick)}
                                                fallback={
                                                    pick.isMe
                                                        ? "you"
                                                        : pick.teamNumber
                                                }
                                            >
                                                <ChampionIcon
                                                    championKey={String(
                                                        pick.championId,
                                                    )}
                                                    size={24}
                                                    class={cn(
                                                        !pick.completed &&
                                                            "opacity-40",
                                                    )}
                                                />
                                            </Show>
                                        </div>
                                    )}
                                </For>
                            </div>
                        )}
                    </For>
                </div>
            </div>
        </Show>
    );
};
