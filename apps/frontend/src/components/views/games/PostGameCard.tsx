import {
    Component,
    For,
    JSX,
    Show,
    createMemo,
    createResource,
    createSignal,
} from "solid-js";
import type {
    GameReview,
    ReviewedItem,
    ReviewedSwap,
} from "@lockin/core/src/decision-log/game-review";
import { formatClock } from "@lockin/core/src/overlay/objectives";
import type { GameRecord } from "@lockin/core/src/pool-comfort/game-record";
import {
    countedGames,
    goalAppliesTo,
    goalMet,
    goalValue,
    describeGoal,
    formatGoalValue,
    metricValue,
} from "@lockin/core/src/progress/progress";
import { useDataset } from "../../../contexts/DatasetContext";
import { useUser } from "../../../contexts/UserContext";
import { loadGameReview } from "../../../decision-log/decision-store";
import { storedGameRecords } from "../../../pool-comfort/pool-comfort";
import { cn } from "../../../utils/style";
import { formatWpa, wpaTextClass } from "../../../utils/wpa-format";
import { ChampionIcon } from "../../icons/ChampionIcon";

const SLOT_LABELS = ["1st item", "2nd item", "3rd item"];

/** Costs below this round to 0.0 and are shown as level with the best. */
const LEVEL_COST = 0.05;

/**
 * One finished game: the result, the Focus Goal, and what the Player built
 * next to the recommended build. Opens on the latest game.
 */
export const PostGameCard: Component<{
    championName: (id: number) => string;
}> = (props) => {
    const { dataset } = useDataset();
    const { config } = useUser();
    const games = createMemo(() => countedGames(storedGameRecords()));
    // The id, not the index: a new game must not change the one being read.
    const [chosenId, setChosenId] = createSignal<number>();
    const index = () =>
        Math.max(
            0,
            games().findIndex((g) => g.gameId === chosenId()),
        );
    const game = () => games()[index()];
    // The latest game stays unpinned, so the card moves on to the next one.
    const choose = (at: number) =>
        setChosenId(at <= 0 ? undefined : games()[at]?.gameId);
    const [review] = createResource(() => game()?.gameId, loadGameReview);

    const goal = () => {
        const g = config.focusGoal;
        const record = game();
        if (!g || !record || !goalAppliesTo(g, record.role)) return undefined;
        const value = goalValue(record, g.metric);
        if (value === null) return undefined;
        return {
            met: goalMet(g, value),
            text: `${formatGoalValue(g.metric, value)}, goal ${describeGoal(g)}`,
        };
    };

    const itemName = (id: number) =>
        dataset()?.itemData[id]?.name ?? `Item ${id}`;
    const spellName = (id: number) =>
        dataset()?.summonerSpellData[id]?.name ?? `Spell ${id}`;
    const runeName = (id: number) =>
        dataset()?.runeData[id]?.name ?? `Rune ${id}`;
    const swapName = (kind: ReviewedSwap["kind"], id: number) =>
        kind === "spell" ? spellName(id) : runeName(id);

    const ItemIcon: Component<{ id: number; dimmed?: boolean }> = (p) => (
        <img
            src={`https://ddragon.leagueoflegends.com/cdn/${dataset()?.version}/img/item/${p.id}.png`}
            alt={itemName(p.id)}
            title={itemName(p.id)}
            class={cn(
                "h-9 w-9 shrink-0 rounded-md border border-neutral-700 bg-neutral-900",
                p.dimmed && "opacity-40 grayscale",
            )}
        />
    );

    return (
        <Show when={game()}>
            {(g) => (
                <section class="card p-4" data-post-game>
                    <GameStrip
                        games={games()}
                        index={index()}
                        championName={props.championName}
                        onChoose={choose}
                    />
                    <div class="flex flex-wrap items-center gap-x-4 gap-y-3">
                        <Show
                            when={
                                dataset()?.championData[String(g().championId)]
                            }
                        >
                            <ChampionIcon
                                championKey={String(g().championId)}
                                size={44}
                                class="rounded-lg"
                            />
                        </Show>
                        <div class="min-w-0">
                            <div class="eyebrow">
                                {index() === 0
                                    ? "Latest game"
                                    : `${index()} ${index() === 1 ? "game" : "games"} before the latest`}
                            </div>
                            <h2 class="text-lg font-semibold text-neutral-100">
                                {props.championName(g().championId)}{" "}
                                <span class={g().win ? "text-pos" : "text-neg"}>
                                    {g().win ? "Win" : "Loss"}
                                </span>
                            </h2>
                        </div>
                        <p class="tnum text-sm text-neutral-300">
                            {gameFacts(g())}
                        </p>
                        <Show when={goal()}>
                            {(result) => (
                                <span
                                    class={cn(
                                        "rounded-full border px-2.5 py-0.5 text-xs font-medium",
                                        result().met
                                            ? "border-pos bg-pos/20 text-neutral-50"
                                            : "border-line-strong text-neutral-300",
                                    )}
                                >
                                    {result().met ? "Goal met" : "Goal missed"}:{" "}
                                    {result().text}
                                </span>
                            )}
                        </Show>
                    </div>

                    <div class="mt-3 border-t border-line pt-3">
                        <Show
                            when={!review.loading}
                            fallback={<Note>Loading the build…</Note>}
                        >
                            <Show
                                when={!review.error && review()}
                                fallback={
                                    <Note>
                                        {review.error
                                            ? "Item data could not be loaded, so the build cannot be compared right now."
                                            : "No recommended build was saved for this game, so there is nothing to compare."}
                                    </Note>
                                }
                            >
                                {(r) => (
                                    <ReviewBody
                                        review={r().review}
                                        patch={r().patch}
                                        itemName={itemName}
                                        swapName={swapName}
                                        ItemIcon={ItemIcon}
                                    />
                                )}
                            </Show>
                        </Show>
                    </div>
                </section>
            )}
        </Show>
    );
};

/** All games as tiles, newest first. Arrow keys move between them. */
const GameStrip: Component<{
    games: GameRecord[];
    index: number;
    championName: (id: number) => string;
    onChoose: (index: number) => void;
}> = (props) => {
    const { dataset } = useDataset();
    let list!: HTMLUListElement;

    const onKeyDown = (e: KeyboardEvent) => {
        const last = props.games.length - 1;
        const target = {
            ArrowLeft: Math.max(0, props.index - 1),
            ArrowRight: Math.min(last, props.index + 1),
            Home: 0,
            End: last,
        }[e.key];
        if (target === undefined) return;
        e.preventDefault();
        props.onChoose(target);
        // Focusing the tile also scrolls it into view.
        list.querySelectorAll("button")[target]?.focus();
    };

    return (
        <ul
            ref={list}
            aria-label="Games, newest first"
            class="mb-3 flex gap-1.5 overflow-x-auto border-b border-line pb-3"
            onKeyDown={onKeyDown}
        >
            <For each={props.games}>
                {(game, i) => {
                    const chosen = () => i() === props.index;
                    const label = () =>
                        `${props.championName(game.championId)}, ${game.win ? "win" : "loss"}, ${gameFacts(game)}`;
                    return (
                        <li class="shrink-0">
                            <button
                                type="button"
                                aria-label={label()}
                                aria-current={chosen() ? "true" : undefined}
                                title={label()}
                                tabIndex={chosen() ? 0 : -1}
                                onClick={() => props.onChoose(i())}
                                class={cn(
                                    "flex w-16 flex-col items-center gap-1 rounded-lg border px-1 py-1.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-neutral-100",
                                    chosen()
                                        ? "border-neutral-300 bg-neutral-700/60"
                                        : "border-transparent hover:bg-neutral-700/40",
                                )}
                            >
                                <Show
                                    when={
                                        dataset()?.championData[
                                            String(game.championId)
                                        ]
                                    }
                                    fallback={<span class="h-9 w-9" />}
                                >
                                    <ChampionIcon
                                        championKey={String(game.championId)}
                                        size={36}
                                        class="rounded-md"
                                    />
                                </Show>
                                <span
                                    class={cn(
                                        "text-xs font-semibold leading-none",
                                        game.win ? "text-pos" : "text-neg",
                                    )}
                                >
                                    {game.win ? "Win" : "Loss"}
                                </span>
                                <span class="tnum whitespace-nowrap text-xs leading-none text-neutral-300">
                                    {game.kills}/{game.deaths}/{game.assists}
                                </span>
                            </button>
                        </li>
                    );
                }}
            </For>
        </ul>
    );
};

function gameFacts(game: GameRecord) {
    const date = new Date(game.gameCreation).toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
    });
    const cs = metricValue(game, "csPerMin");
    return [
        date,
        `${Math.round(game.durationSec / 60)} min`,
        `${game.kills}/${game.deaths}/${game.assists}`,
        cs === null ? undefined : `${cs.toFixed(1)} CS/min`,
    ]
        .filter(Boolean)
        .join(" · ");
}

const Note: Component<{ children: JSX.Element }> = (props) => (
    <p class="text-sm text-neutral-400">{props.children}</p>
);

const ReviewBody: Component<{
    review: GameReview;
    patch: string | null;
    itemName: (id: number) => string;
    swapName: (kind: ReviewedSwap["kind"], id: number) => string;
    ItemIcon: Component<{ id: number; dimmed?: boolean }>;
}> = (props) => (
    <div class="space-y-3">
        <div class="flex flex-wrap gap-x-10 gap-y-3">
            <Show when={props.review.recommended.length > 0}>
                <div>
                    <h3 class="eyebrow mb-1.5">
                        Recommended (grey: not built)
                    </h3>
                    <ul class="flex gap-1.5">
                        <For each={props.review.recommended}>
                            {(item) => (
                                <li>
                                    <props.ItemIcon
                                        id={item.id}
                                        dimmed={!item.built}
                                    />
                                    <span class="sr-only">
                                        {item.built ? "built" : "not built"}
                                    </span>
                                </li>
                            )}
                        </For>
                    </ul>
                </div>
            </Show>
            <Show when={props.review.order !== "rated"}>
                <div>
                    <h3 class="eyebrow mb-1.5">You built</h3>
                    <Show
                        when={props.review.built.length > 0}
                        fallback={<Note>No finished items</Note>}
                    >
                        <ul class="flex gap-1.5">
                            <For each={props.review.built}>
                                {(id) => (
                                    <li>
                                        <props.ItemIcon id={id} />
                                    </li>
                                )}
                            </For>
                        </ul>
                    </Show>
                </div>
            </Show>
        </div>

        <Show when={props.review.order === "rated"}>
            <div>
                <h3 class="eyebrow mb-1.5">You built, in this order</h3>
                <ol class="space-y-1.5">
                    <For each={props.review.items}>
                        {(item) => (
                            <li class="flex items-center gap-3">
                                <span class="tnum w-24 shrink-0 text-xs text-neutral-400">
                                    {SLOT_LABELS[item.slot - 1] ??
                                        `${item.slot}th item`}
                                    , {formatClock(item.time)}
                                </span>
                                <props.ItemIcon id={item.id} />
                                <span class="min-w-0 text-sm">
                                    <span class="font-medium text-neutral-100">
                                        {props.itemName(item.id)}
                                    </span>{" "}
                                    <ItemVerdict
                                        item={item}
                                        itemName={props.itemName}
                                    />
                                </span>
                            </li>
                        )}
                    </For>
                </ol>
            </div>
        </Show>

        <For each={props.review.swaps}>
            {(swap) => (
                <p class="text-sm text-neutral-300">
                    <span class="font-medium text-neutral-100">
                        {props.swapName(swap.kind, swap.actual.id)}
                    </span>
                    <Wpa value={swap.actual.wpa} /> instead of the recommended{" "}
                    {props.swapName(swap.kind, swap.recommended.id)}
                    <Wpa value={swap.recommended.wpa} />
                </p>
            )}
        </For>

        <Note>
            {props.review.order === "missing" &&
                "No costs: the overlay did not record the order of your items in this game. "}
            {props.review.order === "unordered" &&
                "No costs: several items appeared at once, so their order is unknown. "}
            WPA is an average over many games
            {props.patch ? ` on patch ${props.patch}` : ""}. It does not say why
            this game was won or lost.
        </Note>
    </div>
);

const Wpa: Component<{ value: number | null }> = (props) => (
    <span class="tnum">
        {" "}
        (
        <Show when={props.value !== null} fallback="no data">
            <span class={wpaTextClass(props.value!)}>
                {formatWpa(props.value!)}
            </span>
        </Show>
        )
    </span>
);

const ItemVerdict: Component<{
    item: ReviewedItem;
    itemName: (id: number) => string;
}> = (props) => (
    <span class="text-neutral-400">
        <Show when={props.item.rated} fallback="no data for this slot">
            {(rated) => (
                <>
                    <span class={cn("tnum", wpaTextClass(rated().wpa))}>
                        {formatWpa(rated().wpa)}
                    </span>
                    <Show when={props.item.cost !== null}>
                        {props.item.cost! < LEVEL_COST
                            ? ", level with the top option"
                            : `, ${props.item.cost!.toFixed(1)} points below ${props.itemName(props.item.best!.id)} on average`}
                    </Show>
                    {` · ${props.item.confidence} confidence`}
                </>
            )}
        </Show>
    </span>
);
