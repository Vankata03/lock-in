import {
    Component,
    For,
    JSX,
    Show,
    createSignal,
    onCleanup,
    onMount,
} from "solid-js";
import { emit, listen } from "@tauri-apps/api/event";
import type { PlayStyle } from "@lockin/core/src/matchup/opgg";
import type { Team } from "@lockin/core/src/models/Team";
import type {
    BoardLane,
    BoardPlayer,
    ChampionRecord,
    LoadingBoard,
} from "@lockin/core/src/players/loading-board";
import {
    HISTORY_GAMES,
    PlayerRank,
    WinLoss,
    gamesIn,
    winRateOf,
} from "@lockin/core/src/players/players";
import { RoleIcon } from "../components/icons/roles/RoleIcon";
import {
    LOADING_BOARD_EVENT,
    LOADING_BOARD_REQUEST_EVENT,
} from "../players/loading-board-events";
import { TIMING_LABEL, formatChance } from "../utils/game-plan";
import { C, surface } from "./overlay-style";

/** The board from the main window; null until it sends one. */
export function useLoadingBoard() {
    const [board, setBoard] = createSignal<LoadingBoard | null>(null);
    onMount(async () => {
        const unlisten = await listen<LoadingBoard | null>(
            LOADING_BOARD_EVENT,
            (e) => setBoard(e.payload),
        );
        onCleanup(unlisten);
        await emit(LOADING_BOARD_REQUEST_EVENT);
    });
    return board;
}

/** The board is laid out at this size and scaled to the game's resolution. */
const WIDTH = 1720;
const SCREEN = { width: 1920, height: 1080 };

const ASSETS = "https://raw.communitydragon.org/latest/plugins";
const championArt = (id: number) =>
    `${ASSETS}/rcp-be-lol-game-data/global/default/v1/champion-splashes/${id}/${id}000.jpg`;
const emblem = (tier: string) =>
    `${ASSETS}/rcp-fe-lol-static-assets/global/default/images/ranked-emblem/emblem-${tier}.png`;

/** Columns from the outer edge to the middle; the enemy side is mirrored. */
const COLUMNS = {
    ally: "minmax(0,1fr) 146px 178px 214px",
    opponent: "214px 178px 146px minmax(0,1fr)",
} satisfies Record<Team, string>;

/** Two parties of a team at most; no colour repeats on the other team. */
const PARTY_COLORS = {
    ally: ["#c9a6ff", "#8fe388"],
    opponent: ["#ffab70", "#7fdbff"],
} satisfies Record<Team, string[]>;

export const LoadingBoardView: Component<{
    board: LoadingBoard;
    hidden: boolean;
}> = (props) => {
    const fit = () =>
        Math.min(
            window.innerWidth / SCREEN.width,
            window.innerHeight / SCREEN.height,
        );
    const [scale, setScale] = createSignal(fit());
    const onResize = () => setScale(fit());
    window.addEventListener("resize", onResize);
    onCleanup(() => window.removeEventListener("resize", onResize));

    const rows = () =>
        Array.from(
            {
                length: Math.max(
                    props.board.ally.length,
                    props.board.opponent.length,
                ),
            },
            (_, i) => i,
        );
    const hasParties = () =>
        [...props.board.ally, ...props.board.opponent].some((p) => p.group);

    return (
        <section
            aria-label="Players in this game"
            class="absolute left-1/2 top-1/2 rounded-[22px] p-4"
            classList={{ invisible: props.hidden }}
            style={{
                ...surface("0 18px 60px rgba(0, 0, 0, 0.6)"),
                background:
                    "linear-gradient(rgba(24, 32, 43, 0.96), rgba(12, 17, 24, 0.96))",
                color: C.text,
                width: `${WIDTH}px`,
                transform: `translate(-50%, -50%) scale(${scale()})`,
            }}
        >
            <div class="grid grid-cols-[1fr_52px_1fr] pb-2 text-[15px]">
                <Header team="ally" />
                <span />
                <Header team="opponent" />
            </div>
            <div class="flex flex-col gap-2">
                <For each={rows()}>
                    {(i) => (
                        <div class="grid h-[118px] grid-cols-[1fr_52px_1fr] items-center">
                            <PlayerRow
                                team="ally"
                                player={props.board.ally[i]}
                            />
                            <LaneIcon
                                player={
                                    props.board.ally[i] ??
                                    props.board.opponent[i]
                                }
                            />
                            <PlayerRow
                                team="opponent"
                                player={props.board.opponent[i]}
                            />
                        </div>
                    )}
                </For>
            </div>
            <Show when={props.board.plan || props.board.lane}>
                <div class="mt-3 grid grid-cols-2 gap-4 text-[17px] leading-snug">
                    <Show when={props.board.plan}>
                        {(plan) => (
                            <Note
                                title={`${formatChance(plan().winrate)} estimated win chance`}
                            >
                                {TIMING_LABEL[plan().timing]}:{" "}
                                {formatChance(plan().early)} in games under 25
                                minutes, {formatChance(plan().late)} in games
                                over 30
                            </Note>
                        )}
                    </Show>
                    <Show when={props.board.lane}>
                        {(lane) => (
                            <Note title={laneTitle(lane())}>{lane().tip}</Note>
                        )}
                    </Show>
                </div>
            </Show>
            <p
                class="mt-2.5 text-center text-[14px]"
                style={{ color: C.muted }}
            >
                Recent games and champion records: the {HISTORY_GAMES} latest
                games, this map only, newest on the right.
                <Show when={hasParties()}>
                    {" "}
                    Tags of one color queued together.
                </Show>{" "}
                Hold Tab for the game's loading screen.
            </p>
        </section>
    );
};

const PLAY_STYLE: Record<PlayStyle, string> = {
    aggressive: "play aggressive",
    even: "play it even",
    defensive: "play safe",
};

function laneTitle(lane: BoardLane) {
    const versus = `${lane.champion} against ${lane.opponent}`;
    if (!lane.advantage) return versus;
    const verdict =
        lane.advantage === "even"
            ? "even lane"
            : `${lane.advantage} usually wins lane`;
    const style = lane.playStyle ? `, ${PLAY_STYLE[lane.playStyle]}` : "";
    return `${versus}: ${verdict}${style}`;
}

const Note: Component<{ title: string; children: JSX.Element }> = (props) => (
    <div class="rounded-[14px] bg-white/[0.07] px-4 py-2.5">
        <h2 class="text-[18px] font-bold">{props.title}</h2>
        <p class="line-clamp-2" style={{ color: C.label }}>
            {props.children}
        </p>
    </div>
);

const Header: Component<{ team: Team }> = (props) => {
    const cells = () => {
        const labels = [
            props.team === "ally" ? "Your team" : "Enemy team",
            "On champion",
            "Recent games",
            "Rank",
        ];
        return props.team === "ally" ? labels : labels.reverse();
    };
    const color = () => (props.team === "ally" ? C.ally : C.enemy);
    return (
        <div
            class="grid gap-3 px-4"
            classList={{ "text-right": props.team === "opponent" }}
            style={{
                "grid-template-columns": COLUMNS[props.team],
                color: C.muted,
            }}
        >
            <For each={cells()}>
                {(label) => (
                    <span
                        style={
                            label.endsWith("team")
                                ? { color: color(), "font-weight": 700 }
                                : undefined
                        }
                    >
                        {label}
                    </span>
                )}
            </For>
        </div>
    );
};

const LaneIcon: Component<{ player: BoardPlayer | undefined }> = (props) => (
    <span class="justify-self-center" style={{ color: C.muted }}>
        <Show when={props.player?.role !== null && props.player}>
            {(p) => (
                <RoleIcon role={p().role!} class="h-7 w-7" aria-hidden="true" />
            )}
        </Show>
    </span>
);

const PlayerRow: Component<{
    team: Team;
    player: BoardPlayer | undefined;
}> = (props) => (
    <Show when={props.player} fallback={<span />}>
        {(player) => <FilledRow team={props.team} player={player()} />}
    </Show>
);

const FilledRow: Component<{ team: Team; player: BoardPlayer }> = (props) => {
    const mirrored = () => props.team === "opponent";
    const p = () => props.player;
    // The dark end lies under the numbers, the art shows behind the name.
    const shade = () =>
        `linear-gradient(${mirrored() ? "270deg" : "90deg"}, rgba(10, 14, 20, 0.5), rgba(10, 14, 20, 0.62) 26%, rgba(10, 14, 20, 0.93) 48%)`;
    const cells = () => {
        const all = [
            () => <Identity player={p()} team={props.team} />,
            () => <OnChampion player={p()} />,
            () => <Recent player={p()} mirrored={mirrored()} />,
            () => <Rank player={p()} mirrored={mirrored()} />,
        ];
        return mirrored() ? all.reverse() : all;
    };
    return (
        <div
            class="grid h-full items-center gap-3 overflow-hidden rounded-[16px] bg-cover px-4"
            classList={{ "text-right": mirrored() }}
            style={{
                "grid-template-columns": COLUMNS[props.team],
                "background-color": "#141b25",
                "background-image": p().championId
                    ? `${shade()}, url(${championArt(p().championId!)})`
                    : undefined,
                "background-size": "100% 100%, 62% auto",
                "background-position": mirrored()
                    ? "0 0, right 22%"
                    : "0 0, left 22%",
                "background-repeat": "no-repeat",
                "box-shadow": p().isMe
                    ? `inset 0 0 0 2px ${C.soon}`
                    : "inset 0 0 0 1px rgba(255, 255, 255, 0.1)",
            }}
        >
            {/* Wrapped, so an empty cell keeps its column. */}
            <For each={cells()}>
                {(cell) => <div class="min-w-0">{cell()}</div>}
            </For>
        </div>
    );
};

const Identity: Component<{ player: BoardPlayer; team: Team }> = (props) => {
    const p = () => props.player;
    const party = (size: number) =>
        size === 2 ? "Duo" : size === 3 ? "Trio" : `Party of ${size}`;
    return (
        <div class="min-w-0 [text-shadow:0_1px_4px_rgba(0,0,0,0.9)]">
            <div
                class="flex items-center gap-2"
                classList={{ "flex-row-reverse": props.team === "opponent" }}
            >
                <span class="truncate text-[24px] font-bold leading-tight">
                    {p().championName ?? "Unknown champion"}
                </span>
                <Show when={p().isMe}>
                    <Tag color={C.soon}>You</Tag>
                </Show>
                <Show when={p().group}>
                    {(g) => (
                        <Tag color={PARTY_COLORS[props.team][g().id] ?? C.text}>
                            {party(g().size)}
                        </Tag>
                    )}
                </Show>
            </div>
            <Show when={p().level}>
                <p class="text-[15px]" style={{ color: C.label }}>
                    Account level {p().level}
                </p>
            </Show>
            <Show when={p().mastery}>
                {(m) => (
                    <p class="text-[15px]" style={{ color: C.label }}>
                        Mastery {m().level}, {formatPoints(m().points)} points
                    </p>
                )}
            </Show>
        </div>
    );
};

const Tag: Component<{ color: string; children: JSX.Element }> = (props) => (
    <span
        class="shrink-0 rounded-full px-2 text-[13px] font-bold leading-[21px]"
        style={{
            background: props.color,
            color: "#10161f",
            "text-shadow": "none",
        }}
    >
        {props.children}
    </span>
);

/** 1,284,000 as "1.3M", 84,200 as "84k". */
function formatPoints(points: number) {
    if (points >= 1_000_000) return `${(points / 1_000_000).toFixed(1)}M`;
    if (points >= 1000) return `${Math.round(points / 1000)}k`;
    return String(points);
}

/** A large number with a line of detail below it. */
const Figure: Component<{ value: string; children?: JSX.Element }> = (
    props,
) => (
    <div class="leading-tight">
        <p class="text-[26px] font-bold">{props.value}</p>
        <p class="text-[15px]" style={{ color: C.label }}>
            {props.children}
        </p>
    </div>
);

const Quiet: Component<{ children: JSX.Element }> = (props) => (
    <p class="text-[15px]" style={{ color: C.muted }}>
        {props.children}
    </p>
);

/** Why there is no record to show. */
const missingText = (record: WinLoss | "loading" | null) =>
    record === "loading" ? "Loading…" : record ? "No recent games" : "No data";

const percent = (record: WinLoss) => `${Math.round(winRateOf(record)! * 100)}%`;

const OnChampion: Component<{ player: BoardPlayer }> = (props) => {
    const record = () => props.player.onChampion;
    const played = () => {
        const r = record();
        return r && r !== "loading" && gamesIn(r) > 0 ? r : undefined;
    };
    return (
        <Show
            when={played()}
            fallback={
                <Show when={props.player.status === "shown"}>
                    <Quiet>{missingText(record())}</Quiet>
                </Show>
            }
        >
            {(r) => <ChampionFigure record={r()} />}
        </Show>
    );
};

const ChampionFigure: Component<{ record: ChampionRecord }> = (props) => (
    <Figure value={percent(props.record)}>
        {gamesIn(props.record)} {gamesIn(props.record) === 1 ? "game" : "games"}
        <br />
        {props.record.kda!.toFixed(1)} KDA
    </Figure>
);

const Recent: Component<{ player: BoardPlayer; mirrored: boolean }> = (
    props,
) => {
    const recent = () => props.player.recent;
    const played = () => {
        const r = recent();
        return r && r !== "loading" && gamesIn(r) > 0 ? r : undefined;
    };
    return (
        <Show
            when={played()}
            fallback={
                <Show when={props.player.status === "shown"}>
                    <Quiet>{missingText(recent())}</Quiet>
                </Show>
            }
        >
            {(r) => (
                <div>
                    <Figure value={percent(r())}>
                        {r().wins} W, {r().losses} L
                    </Figure>
                    <Form form={props.player.form} mirrored={props.mirrored} />
                </div>
            )}
        </Show>
    );
};

/** The latest games: a tall mark up for a win, a short one down for a loss. */
const Form: Component<{ form: boolean[]; mirrored: boolean }> = (props) => (
    <div
        class="mt-1.5 flex h-[18px] gap-[4px]"
        classList={{ "justify-end": props.mirrored }}
        role="img"
        aria-label={`Latest games, oldest first: ${[...props.form]
            .reverse()
            .map((win) => (win ? "win" : "loss"))
            .join(", ")}`}
    >
        <For each={[...props.form].reverse()}>
            {(win) => (
                <span
                    class="h-[9px] w-[10px] rounded-[2px]"
                    classList={{ "self-end": !win }}
                    style={{ background: win ? C.ahead : C.behind }}
                />
            )}
        </For>
    </div>
);

const Rank: Component<{ player: BoardPlayer; mirrored: boolean }> = (props) => {
    const rank = () => props.player.rank;
    const ranked = (): PlayerRank | undefined => {
        const r = rank();
        return r && typeof r === "object" ? r : undefined;
    };
    const missing = () => {
        if (props.player.status === "private") return "Private profile";
        if (props.player.status === "hidden") return "Hidden player";
        if (rank() === "loading") return "Loading…";
        return rank() === "unranked" ? "Unranked" : "No rank data";
    };
    return (
        <Show when={ranked()} fallback={<Quiet>{missing()}</Quiet>}>
            {(r) => (
                <div
                    class="flex items-center gap-2"
                    classList={{ "flex-row-reverse": props.mirrored }}
                >
                    {/* The emblem is the middle fifth of a 1280×720 image. */}
                    <span
                        class="h-[84px] w-[92px] shrink-0 bg-center bg-no-repeat"
                        style={{
                            "background-image": `url(${emblem(r().tier)})`,
                            "background-size": "445px auto",
                        }}
                        aria-hidden="true"
                    />
                    <div class="min-w-0 leading-tight">
                        <p class="text-[17px] font-bold">{r().name}</p>
                        <p class="text-[15px]" style={{ color: C.label }}>
                            {r().leaguePoints} LP
                            <Show when={r().queue === "flex"}>, Flex</Show>
                        </p>
                        <p class="text-[15px]" style={{ color: C.label }}>
                            {seasonText(r())}
                        </p>
                    </div>
                </div>
            )}
        </Show>
    );
};

/** The client leaves out the losses of other players. */
function seasonText({ wins, losses }: PlayerRank) {
    return losses === null
        ? `${wins} wins`
        : `${percent({ wins, losses })} in ${wins + losses}`;
}
