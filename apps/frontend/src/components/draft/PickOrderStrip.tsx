import { Component, For, Show } from "solid-js";
import { PickOrderPick } from "@lockin/core/src/draft/pick-order";
import { displayNameByRole, Role } from "@lockin/core/src/models/Role";
import { ClientState, useLolClient } from "../../contexts/LolClientContext";
import { useDataset } from "../../contexts/DatasetContext";
import { useDraftAnalysis } from "../../contexts/DraftAnalysisContext";
import { ChampionIcon } from "../icons/ChampionIcon";
import { RoleIcon } from "../icons/roles/RoleIcon";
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
            <div class="flex-1 min-w-0 px-4 py-2.5 flex flex-wrap items-center gap-x-6 gap-y-3">
                <Show when={pickOrder().myPick}>
                    {(me) => (
                        <div class="flex items-center gap-4 min-w-0">
                            <div class="min-w-0">
                                <div class="text-sm text-neutral-400">
                                    You pick {ordinal(me().teamNumber)}
                                    <Show when={myRole() !== undefined}>
                                        , {displayNameByRole[myRole()!]}
                                    </Show>
                                </div>
                                <div
                                    class={cn(
                                        "mt-0.5 text-xl font-semibold tracking-tight leading-tight text-neutral-50",
                                        tone() === "now" && "text-amber-200",
                                        tone() === "done" && "text-ally",
                                    )}
                                >
                                    {tone() === "now"
                                        ? "Your turn to pick"
                                        : status()}
                                </div>
                                <Show when={laneText()}>
                                    <div class="flex items-center gap-2 text-sm text-neutral-300 mt-1.5">
                                        <Show
                                            when={laneChampionKey()}
                                            fallback={
                                                <span class="w-5 h-5 rounded-sm border border-dashed border-neutral-600 grid place-items-center text-neutral-500 text-xs">
                                                    ?
                                                </span>
                                            }
                                        >
                                            <ChampionIcon
                                                championKey={laneChampionKey()!}
                                                size={20}
                                                class="rounded-sm ring-1 ring-opponent/60"
                                            />
                                        </Show>
                                        <span>{laneText()}</span>
                                    </div>
                                </Show>
                            </div>
                            <Show
                                when={
                                    tone() === "done" &&
                                    currentDraftView().type !== "builds"
                                }
                            >
                                <button
                                    class="text-base font-semibold rounded-md bg-amber-300 text-neutral-950 px-3.5 h-9 hover:bg-amber-200 whitespace-nowrap transition-colors"
                                    onClick={openMyBuild}
                                >
                                    Open my build
                                </button>
                            </Show>
                        </div>
                    )}
                </Show>
                <div class="ml-auto hidden @xl:flex flex-col items-end gap-1.5">
                    <Show when={nowPicking()}>
                        {(now) => (
                            <span
                                class={cn(
                                    "text-xs font-medium rounded-sm px-2 py-0.5",
                                    now().team === "ally"
                                        ? "bg-ally/15 text-sky-100"
                                        : "bg-opponent/15 text-rose-100",
                                )}
                            >
                                Now picking: {now().who}
                            </span>
                        )}
                    </Show>
                    <div class="flex items-center gap-2">
                        <For each={pickOrder().turns}>
                            {(turn) => (
                                <div
                                    class={cn(
                                        "flex gap-1 rounded-md p-1 border transition-opacity",
                                        turn.inProgress
                                            ? "border-amber-300/60 bg-amber-300/10"
                                            : "border-transparent",
                                        turn.completed && "opacity-70",
                                    )}
                                >
                                    <For each={turn.picks}>
                                        {(pick) => (
                                            <div class="flex flex-col items-center gap-0.5">
                                                <div
                                                    title={`${pick.team === "ally" ? "Ally" : "Enemy"} pick ${pick.teamNumber}${pick.isMe ? " (you)" : ""}`}
                                                    class={cn(
                                                        "relative h-8 w-8 rounded-sm flex items-center justify-center text-xs font-semibold border-b-2 overflow-hidden",
                                                        pick.team === "ally"
                                                            ? "bg-ally/10 text-sky-200 border-ally"
                                                            : "bg-opponent/10 text-rose-200 border-opponent",
                                                        pick.isMe &&
                                                            "ring-2 ring-amber-300",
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
                                                            size={32}
                                                            class={cn(
                                                                !pick.completed &&
                                                                    "opacity-40",
                                                            )}
                                                        />
                                                    </Show>
                                                </div>
                                                <div class="h-3.5 w-3.5 flex items-center justify-center">
                                                    <Show when={pickRole(pick)}>
                                                        {(role) => (
                                                            <RoleIcon
                                                                role={role()}
                                                                class="h-3.5 w-3.5 opacity-70"
                                                            />
                                                        )}
                                                    </Show>
                                                </div>
                                            </div>
                                        )}
                                    </For>
                                </div>
                            )}
                        </For>
                    </div>
                </div>
            </div>
        </Show>
    );
};
