import {
    Component,
    For,
    JSX,
    Show,
    createEffect,
    createMemo,
    createSignal,
    on,
} from "solid-js";
import { format } from "date-fns";
import {
    benchOptions,
    ownChampionId,
    type BenchOption,
} from "@lockin/core/src/mayhem/bench";
import { ARAM_SOURCE } from "@lockin/core/src/aram/stats";
import type { AbyssMode } from "@lockin/core/src/mayhem/item-set";
import {
    MAYHEM_SOURCE,
    type RankedChampion,
} from "@lockin/core/src/mayhem/stats";
import { useDataset } from "../../../contexts/DatasetContext";
import { useLolClient } from "../../../contexts/LolClientContext";
import { useUser } from "../../../contexts/UserContext";
import {
    setShownMode,
    shownMode,
    useAbyssSelect,
    useAramBuild,
    useAramStats,
    useChampionCards,
    useMayhemStats,
} from "../../../aram/useAram";
import { championName } from "../../../utils/i18n";
import { championMatchesSearch } from "../../../utils/search";
import { formatPatch } from "../../../utils/strings";
import { cn } from "../../../utils/style";
import { Button } from "../../common/Button";
import { ButtonGroup } from "../../common/ButtonGroup";
import { ChampionIcon } from "../../icons/ChampionIcon";
import { ModeBuildPanel } from "./ModeBuildPanel";
import { TierLabel } from "./TierLabel";

const percent = (v: number) => `${(v * 100).toFixed(1)}%`;
const points = (v: number) => `${v > 0 ? "+" : ""}${(v * 100).toFixed(1)}`;

const SOURCE_LABEL: Record<BenchOption["source"], string> = {
    own: "Yours",
    card: "Card",
    bench: "Bench",
};

const MODES = [
    { label: "ARAM", value: "aram" },
    { label: "Mayhem", value: "mayhem" },
] as const;

/**
 * ARAM and ARAM: Mayhem: Bench Advice during champion select, the win rate
 * and tier of every champion, and the build of the selected one.
 */
export const AramView: Component = () => (
    <div class="h-full overflow-y-auto px-2 py-3 lg:px-3">
        <div class="max-w-[80rem]">
            <div class="mb-2 flex items-center gap-3">
                <h2 class="text-lg font-semibold text-neutral-100">
                    {shownMode() === "mayhem" ? "ARAM: Mayhem" : "ARAM"}
                </h2>
                <ButtonGroup
                    size="sm"
                    aria-label="Mode"
                    options={MODES}
                    selected={shownMode()}
                    onChange={setShownMode}
                />
            </div>
            <Show when={shownMode() === "mayhem"} fallback={<AramMode />}>
                <MayhemMode />
            </Show>
        </div>
    </div>
);

/** What to show while there is no data. */
const Pending: Component<{
    failed: boolean;
    loading: string;
    onRetry: () => void;
}> = (props) => (
    <Show
        when={props.failed}
        fallback={<p class="text-sm text-neutral-400">{props.loading}</p>}
    >
        <div class="flex items-center gap-3 text-sm text-neutral-400">
            Could not load the data. Check your connection.
            <Button size="sm" variant="secondary" onClick={props.onRetry}>
                Try again
            </Button>
        </div>
    </Show>
);

const SourceLink: Component<{ source: { label: string; url: string } }> = (
    props,
) => (
    <a
        class="underline decoration-line-strong underline-offset-2 hover:text-neutral-200"
        href={props.source.url}
        target="_blank"
        rel="noreferrer"
    >
        {props.source.label}
    </a>
);

const MayhemMode: Component = () => {
    const stats = useMayhemStats();
    const snapshotDate = (at: string) => {
        const date = new Date(at);
        return Number.isNaN(date.getTime())
            ? ""
            : `, to ${format(date, "d MMM yyyy")}`;
    };
    return (
        <Show
            when={stats.data}
            fallback={
                <Pending
                    failed={stats.isError}
                    loading="Loading the Mayhem data. The first download is about 6 MB."
                    onRetry={() => void stats.refetch()}
                />
            }
        >
            {(data) => (
                <>
                    <p class="mb-3 text-sm text-neutral-400">
                        Patch {formatPatch(data().patch)}
                        {snapshotDate(data().snapshotAt)}.{" "}
                        {(data().matches / 1e6).toFixed(1)} million games on
                        Chinese servers. Data:{" "}
                        <SourceLink source={MAYHEM_SOURCE} /> (
                        {MAYHEM_SOURCE.license}).
                    </p>
                    <ModeBoard mode="mayhem" champions={data().champions}>
                        {(champion, isOwn) => (
                            <ModeBuildPanel
                                mode="mayhem"
                                champion={champion}
                                build={
                                    data().champions[
                                        String(champion.championId)
                                    ]!
                                }
                                patch={data().patch}
                                isOwn={isOwn()}
                                coreNote="Mostly games of the top 5% of players that reached three items, so win rates run high. Compare them with each other only."
                                itemNote="Held at the end of the game. A high win rate can also mean that winning players could afford the item."
                            />
                        )}
                    </ModeBoard>
                </>
            )}
        </Show>
    );
};

const AramMode: Component = () => {
    const stats = useAramStats();
    return (
        <Show
            when={stats.data}
            fallback={
                <Pending
                    failed={stats.isError}
                    loading="Loading the ARAM data."
                    onRetry={() => void stats.refetch()}
                />
            }
        >
            {(data) => (
                <>
                    <p class="mb-3 text-sm text-neutral-400">
                        Patch {formatPatch(data().patch)}.{" "}
                        {data().games.toLocaleString("en-US")} games, all
                        regions. Data: <SourceLink source={ARAM_SOURCE} />.
                    </p>
                    <ModeBoard mode="aram" champions={data().champions}>
                        {(champion, isOwn) => (
                            <AramChampion
                                champion={champion}
                                patch={data().patch}
                                isOwn={isOwn()}
                            />
                        )}
                    </ModeBoard>
                </>
            )}
        </Show>
    );
};

/** Builds are downloaded one champion at a time. */
const AramChampion: Component<{
    champion: RankedChampion;
    patch: string;
    isOwn: boolean;
}> = (props) => {
    const build = useAramBuild(
        () => props.champion.championId,
        () => props.patch,
    );
    return (
        <Show
            when={build.data}
            fallback={
                <Pending
                    failed={build.isError}
                    loading="Loading the build."
                    onRetry={() => void build.refetch()}
                />
            }
        >
            {(data) => (
                <ModeBuildPanel
                    mode="aram"
                    champion={props.champion}
                    build={data()}
                    runes={data().runes}
                    patch={data().patch}
                    note={
                        data().patch === props.patch
                            ? undefined
                            : `This build is from patch ${formatPatch(data().patch)}. OP.GG has too few games with items for patch ${formatPatch(props.patch)} so far.`
                    }
                    isOwn={props.isOwn}
                    itemNote="A high win rate can also mean that winning players could afford the item."
                />
            )}
        </Show>
    );
};

/** Bench Advice, the build of the selected champion, and the tier list. */
const ModeBoard: Component<{
    mode: AbyssMode;
    champions: Record<string, RankedChampion>;
    children: (champion: RankedChampion, isOwn: () => boolean) => JSX.Element;
}> = (props) => {
    const { champSelectSession } = useLolClient();
    const selectMode = useAbyssSelect();
    const inSelect = () => selectMode() === props.mode;
    const own = createMemo(() =>
        inSelect() ? ownChampionId(champSelectSession) : undefined,
    );
    const cards = useChampionCards(() => inSelect() && own() === undefined);
    const options = createMemo(() =>
        inSelect()
            ? benchOptions(champSelectSession, cards.data ?? [], props)
            : [],
    );

    // Follows the Player's champion; a click looks at another one.
    const [selected, setSelected] = createSignal<number>();
    createEffect(
        on(own, (id) => {
            if (id !== undefined) setSelected(id);
        }),
    );
    const champion = () => props.champions[String(selected())];
    const isOwn = () => selected() !== undefined && own() === selected();

    return (
        <>
            <Show when={options().length > 0}>
                <section class="mb-3" aria-label="Champions you can take">
                    <div class="flex flex-wrap gap-2" data-testid="aram-bench">
                        <For each={options()}>
                            {(option) => (
                                <OptionCard
                                    option={option}
                                    selected={selected() === option.championId}
                                    onSelect={() =>
                                        setSelected(option.championId)
                                    }
                                />
                            )}
                        </For>
                    </div>
                </section>
            </Show>
            <div class="grid items-start gap-3 @4xl:grid-cols-[minmax(0,1fr)_22rem]">
                <section class="card min-w-0 p-4" aria-label="Build">
                    <Show
                        when={champion()}
                        keyed
                        fallback={
                            <p class="text-sm text-neutral-400">
                                {selected() === undefined
                                    ? "Select a champion to see its build."
                                    : "No data for this champion yet."}
                            </p>
                        }
                    >
                        {(c) => props.children(c, isOwn)}
                    </Show>
                </section>
                <TierList
                    champions={props.champions}
                    selected={selected()}
                    onSelect={setSelected}
                />
            </div>
        </>
    );
};

const OptionCard: Component<{
    option: BenchOption;
    selected: boolean;
    onSelect: () => void;
}> = (props) => {
    const { dataset } = useDataset();
    const { config } = useUser();
    const data = () => dataset()?.championData[String(props.option.championId)];
    return (
        <button
            class={cn(
                "flex items-center gap-2.5 rounded-md border border-line bg-surface p-2 pr-3 text-left transition-colors hover:border-line-strong",
                props.selected &&
                    "border-amber-300/60 hover:border-amber-300/60",
            )}
            aria-pressed={props.selected}
            onClick={() => props.onSelect()}
        >
            <Show when={data()}>
                <ChampionIcon
                    championKey={String(props.option.championId)}
                    size={40}
                />
            </Show>
            <span class="min-w-0">
                <span class="flex items-center gap-1.5 text-sm font-medium text-neutral-100">
                    {data()
                        ? championName(data()!, config)
                        : `Champion ${props.option.championId}`}
                    <span
                        class={cn(
                            "text-xs font-normal text-neutral-400",
                            props.option.source === "own" && "text-amber-200",
                        )}
                    >
                        {SOURCE_LABEL[props.option.source]}
                    </span>
                </span>
                <Show
                    when={props.option.stats}
                    fallback={
                        <span class="text-xs text-neutral-400">No data</span>
                    }
                >
                    {(s) => (
                        <span class="tnum flex items-baseline gap-2 text-sm text-neutral-300">
                            <TierLabel tier={s().tier} />
                            {percent(s().winRate)}
                            <Show when={props.option.gain !== undefined}>
                                <span
                                    class={
                                        props.option.gain! >= 0
                                            ? "text-pos"
                                            : "text-neg"
                                    }
                                    title="Win rate points against your champion"
                                >
                                    {points(props.option.gain!)}
                                </span>
                            </Show>
                        </span>
                    )}
                </Show>
            </span>
        </button>
    );
};

const TierList: Component<{
    champions: Record<string, RankedChampion>;
    selected: number | undefined;
    onSelect: (championId: number) => void;
}> = (props) => {
    const { dataset } = useDataset();
    const { config } = useUser();
    const [search, setSearch] = createSignal("");
    const rows = createMemo(() =>
        Object.values(props.champions)
            .flatMap((stats) => {
                const data = dataset()?.championData[String(stats.championId)];
                return data && championMatchesSearch(data, search(), config)
                    ? [{ stats, name: championName(data, config) }]
                    : [];
            })
            .sort((a, b) => a.stats.rank - b.stats.rank),
    );
    return (
        <section class="card min-w-0 overflow-hidden" aria-label="Tier list">
            <div class="border-b border-line p-2">
                <input
                    type="search"
                    class="h-8 w-full rounded-sm border border-line-strong bg-surface px-2.5 text-sm text-neutral-100 placeholder:text-neutral-500"
                    placeholder="Search champions"
                    aria-label="Search champions"
                    value={search()}
                    onInput={(e) => setSearch(e.currentTarget.value)}
                />
            </div>
            <div class="max-h-[34rem] overflow-y-auto">
                <table class="tnum w-full text-sm">
                    <thead class="sticky top-0 bg-primary">
                        <tr class="border-b border-line text-left text-xs text-neutral-400">
                            <th class="px-3 py-2 font-medium">Champion</th>
                            <th class="px-2 py-2 font-medium">Tier</th>
                            <th class="px-3 py-2 text-right font-medium">
                                Win rate
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        <For
                            each={rows()}
                            fallback={
                                <tr>
                                    <td
                                        colSpan={3}
                                        class="px-3 py-4 text-neutral-400"
                                    >
                                        No champion matches.
                                    </td>
                                </tr>
                            }
                        >
                            {(row) => (
                                <tr
                                    class={cn(
                                        "border-b border-line last:border-0",
                                        props.selected ===
                                            row.stats.championId &&
                                            "bg-white/[0.06]",
                                    )}
                                >
                                    <td class="px-3 py-1">
                                        <button
                                            class="flex w-full items-center gap-2 font-medium text-neutral-100 hover:text-amber-300"
                                            aria-pressed={
                                                props.selected ===
                                                row.stats.championId
                                            }
                                            onClick={() =>
                                                props.onSelect(
                                                    row.stats.championId,
                                                )
                                            }
                                        >
                                            <ChampionIcon
                                                championKey={String(
                                                    row.stats.championId,
                                                )}
                                                size={24}
                                            />
                                            {row.name}
                                        </button>
                                    </td>
                                    <td class="px-2 py-1">
                                        <TierLabel tier={row.stats.tier} />
                                    </td>
                                    <td class="px-3 py-1 text-right text-neutral-200">
                                        {percent(row.stats.winRate)}
                                    </td>
                                </tr>
                            )}
                        </For>
                    </tbody>
                </table>
            </div>
        </section>
    );
};
