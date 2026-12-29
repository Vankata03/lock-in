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
    metricValue,
} from "@lockin/core/src/progress/progress";
import { useDataset } from "../../../contexts/DatasetContext";
import { useUser } from "../../../contexts/UserContext";
import { loadGameReview } from "../../../decision-log/decision-store";
import { storedGameRecords } from "../../../pool-comfort/pool-comfort";
import { cn } from "../../../utils/style";
import { formatWpa, wpaTextClass } from "../../../utils/wpa-format";
import { Button } from "../../common/Button";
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
    const step = (by: number) => {
        const next = index() + by;
        setChosenId(next <= 0 ? undefined : games()[next]?.gameId);
    };
    const [review] = createResource(() => game()?.gameId, loadGameReview);

    const goal = () => {
        const g = config.focusGoal;
        const record = game();
        if (!g || !record || !goalAppliesTo(g, record.role)) return undefined;
        const value = metricValue(record, g.metric);
        if (value === null) return undefined;
        const digits = g.metric === "csPerMin" ? 1 : 0;
        return {
            met: goalMet(g, value),
            text:
                g.metric === "deaths"
                    ? `${value} deaths, goal at most ${g.target}`
                    : `${value.toFixed(digits)} CS/min, goal at least ${g.target.toFixed(digits)}`,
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
                        <div class="ml-auto flex gap-2">
                            <Button
                                variant="secondary"
                                disabled={index() >= games().length - 1}
                                onClick={() => step(1)}
                            >
                                Older
                            </Button>
                            <Button
                                variant="secondary"
                                disabled={index() === 0}
                                onClick={() => step(-1)}
                            >
                                Newer
                            </Button>
                        </div>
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
