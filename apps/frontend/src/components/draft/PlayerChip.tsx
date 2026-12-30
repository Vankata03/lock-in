import { Component, Show, createMemo } from "solid-js";
import { classifyQueue } from "@lockin/core/src/champ-select/queue";
import type { Team } from "@lockin/core/src/models/Team";
import {
    HISTORY_GAMES,
    WinLoss,
    gamesIn,
    playerInSlot,
    rankFrom,
    winLoss,
    winRateOf,
} from "@lockin/core/src/players/players";
import { useLolClient } from "../../contexts/LolClientContext";
import { tooltip } from "../../directives/tooltip";
import type { PlayerStats } from "../../players/player-loader";
import { shownStats } from "../../players/player-stats";
import { useSeenPlayers } from "../../players/useSeenPlayers";
import { cn } from "../../utils/style";
// eslint-disable-next-line
tooltip;

const percent = (record: WinLoss) => `${Math.round(winRateOf(record)! * 100)}%`;

const describe = (record: WinLoss | null) => {
    if (!record) return "no answer";
    if (gamesIn(record) === 0) return "no games";
    return `${percent(record)} (${record.wins} W, ${record.losses} L)`;
};

/**
 * Who plays this pick: their rank and win rate on the champion, the rest in
 * the tooltip. Shows nothing for players the client hides.
 */
export const PlayerChip: Component<{
    team: Team;
    index: number;
    championKey: string | undefined;
    /** Two short lines instead of one. */
    stacked: boolean;
    mirror?: boolean;
    class?: string;
}> = (props) => {
    const { gameflowSession } = useLolClient();
    const seen = useSeenPlayers();

    const stats = () => {
        const player = playerInSlot(
            seen(),
            props.team,
            props.index,
            props.championKey,
        );
        return player ? (shownStats(player) ?? undefined) : undefined;
    };
    const queue = () => gameflowSession()?.gameData?.queue;
    const mapId = () => gameflowSession()?.map?.id || queue()?.mapId || 11;
    const rank = createMemo(() => {
        const ranked = stats()?.ranked;
        const flex = classifyQueue(queue()?.id, undefined, false).kind;
        return ranked
            ? rankFrom(ranked, flex === "flex" ? "flex" : "solo")
            : null;
    });
    const recent = createMemo(() => {
        const games = stats()?.games;
        return games ? winLoss(games, mapId()) : null;
    });
    const onChampion = createMemo(() => {
        const games = stats()?.games;
        return games && props.championKey
            ? winLoss(games, mapId(), Number(props.championKey))
            : null;
    });

    const rankText = (s: PlayerStats) => {
        if (s.isPrivate) return "Private";
        if (s.ranked === undefined) return "…";
        if (s.ranked === null) return "No rank data";
        return rank()?.name ?? "Unranked";
    };
    const championText = () => {
        const record = onChampion();
        if (!record) return undefined;
        const games = gamesIn(record);
        return games === 0 ? "0 games" : `${percent(record)} in ${games}`;
    };

    const details = (s: PlayerStats) => (
        <>
            <p class="font-semibold text-neutral-50">
                {/* In a game a player may hide their name (ADR 0007). */}
                {seen()?.stage === "game"
                    ? "Player"
                    : (s.name ?? "Name unavailable")}
            </p>
            <Show when={!s.isPrivate} fallback={<p>Private profile</p>}>
                <Show when={rank()} fallback={<p>{rankText(s)}</p>}>
                    {(r) => (
                        <p>
                            {r().name}, {r().leaguePoints} LP,{" "}
                            {r().queue === "solo" ? "Solo/Duo" : "Flex"}
                            <br />
                            Season:{" "}
                            {r().losses === null
                                ? `${r().wins} wins, losses not reported`
                                : describe({
                                      wins: r().wins,
                                      losses: r().losses!,
                                  })}
                        </p>
                    )}
                </Show>
                <Show
                    when={s.games !== undefined}
                    fallback={<p>Loading recent games…</p>}
                >
                    <p>Recent: {describe(recent())}</p>
                    <Show when={props.championKey}>
                        <p>On this champion: {describe(onChampion())}</p>
                    </Show>
                    <p class="mt-1 text-xs text-neutral-400">
                        From the {HISTORY_GAMES} latest games, this map only
                    </p>
                </Show>
            </Show>
        </>
    );

    return (
        <Show when={stats()}>
            {(s) => {
                // Built once here: a tooltip made on hover is never disposed.
                const content = <div>{details(s())}</div>;
                return (
                    <div
                        class={cn(
                            "absolute top-1.5 z-[3] rounded-md bg-neutral-950/75 px-1.5 py-0.5 text-xs leading-tight tnum whitespace-nowrap",
                            props.stacked ? "left-1.5" : "flex gap-1.5",
                            !props.stacked &&
                                (props.mirror ? "right-2" : "left-2"),
                            props.class,
                        )}
                        // @ts-ignore
                        use:tooltip={{ content, placement: "bottom" }}
                    >
                        <span class="block font-semibold text-neutral-50">
                            {rankText(s())}
                        </span>
                        <Show when={championText()}>
                            <span class="block text-neutral-300">
                                {championText()}
                            </span>
                        </Show>
                    </div>
                );
            }}
        </Show>
    );
};
