import {
    Component,
    For,
    JSX,
    Match,
    Show,
    Switch,
    createMemo,
    createSignal,
} from "solid-js";
import { createQuery } from "@tanstack/solid-query";
import { useBuild } from "../../../contexts/BuildContext";
import { useDataset } from "../../../contexts/DatasetContext";
import { useMedia } from "../../../hooks/useMedia";
import { useDraftAnalysis } from "../../../contexts/DraftAnalysisContext";
import {
    coachlessRequest,
    logoutCoachless,
    openCoachlessLogin,
} from "../../../api/coachless-api";
import { useCoachlessStatus } from "../../../hooks/useCoachlessStatus";
import {
    CONFIDENCE_THRESHOLDS,
    RankedWpa,
    fetchBuildWpa,
    reliableFirst,
} from "@draftgap/core/src/coachless/wpa";
import {
    COACHLESS_TIER_PRESETS,
    CoachlessTierPreset,
} from "@draftgap/core/src/coachless/types";
import { displayNameByRole } from "@draftgap/core/src/models/Role";
import {
    FitBadge,
    ItemTraits,
    enemyProfile,
    fitBadges,
    itemTraitsFromDdragon,
} from "@draftgap/core/src/coachless/enemy-fit";
import { getTeamDamageDistribution } from "@draftgap/core/src/damage-distribution/damage-distribution";
import { cn } from "../../../utils/style";

const TIER_LABELS: Record<CoachlessTierPreset, string> = {
    gold_plus: "Gold+",
    platinum_plus: "Platinum+",
    emerald_plus: "Emerald+",
    diamond_plus: "Diamond+",
    master_plus: "Master+",
};

type DdragonStatic = {
    itemTraits: Record<number, ItemTraits>;
    championTags: Record<string, string[]>;
};

/** Item tags/descriptions and champion classes from Data Dragon, for enemy fit. */
async function fetchDdragonStatic(version: string): Promise<DdragonStatic> {
    const base = `https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US`;
    const [items, champions] = await Promise.all([
        fetch(`${base}/item.json`).then((r) => r.json()),
        fetch(`${base}/champion.json`).then((r) => r.json()),
    ]);
    const itemTraits: Record<number, ItemTraits> = {};
    for (const [id, item] of Object.entries(
        items.data as Record<string, { tags?: string[]; description?: string }>,
    )) {
        itemTraits[Number(id)] = itemTraitsFromDdragon(item);
    }
    const championTags: Record<string, string[]> = {};
    for (const c of Object.values(
        champions.data as Record<string, { key: string; tags: string[] }>,
    )) {
        championTags[c.key] = c.tags;
    }
    return { itemTraits, championTags };
}

/** Item, keystone and summoner spell WPA from Coachless for the champion being viewed. Desktop only. */
export const CoachlessWpaStats: Component = () => {
    const { isDesktop } = useMedia();
    return (
        <Show when={isDesktop}>
            <CoachlessWpaPanel />
        </Show>
    );
};

const CoachlessWpaPanel: Component = () => {
    const status = useCoachlessStatus();

    return (
        <section class="flex flex-col gap-4">
            <div class="flex items-end justify-between">
                <div>
                    <h2 class="text-2xl uppercase font-semibold leading-none">
                        Win probability added
                    </h2>
                    <p class="font-body text-xs text-neutral-500 mt-1">
                        How much buying or picking each option changes the
                        chance to win, in percentage points. Data: Coachless.
                    </p>
                </div>
                <Show when={status()?.loggedIn}>
                    <button
                        class="font-body text-xs text-neutral-500 hover:text-neutral-200"
                        onClick={() => logoutCoachless()}
                    >
                        Log out of Coachless
                    </button>
                </Show>
            </div>
            <Switch>
                <Match when={status.error}>
                    <Notice tone="error">
                        Could not read Coachless login state:{" "}
                        {String(status.error)}
                    </Notice>
                </Match>
                <Match when={status() && !status()!.loggedIn}>
                    <div class="rounded-md border border-neutral-800 bg-primary p-6 flex items-center justify-between gap-6">
                        <p class="font-body text-sm text-neutral-400">
                            Log in to Coachless to see item, rune and spell WPA.
                            A Coachless window opens and closes by itself once
                            you are logged in. You can also log in under
                            Settings.
                        </p>
                        <button
                            class="shrink-0 rounded-md bg-neutral-100 text-neutral-900 hover:bg-white px-4 py-2 font-body text-sm font-semibold"
                            onClick={() => openCoachlessLogin()}
                        >
                            Log in to Coachless
                        </button>
                    </div>
                </Match>
                <Match when={status()?.loggedIn}>
                    <WpaContent subscribed={status()!.subscribed} />
                </Match>
            </Switch>
        </section>
    );
};

const WpaContent: Component<{ subscribed: boolean }> = (props) => {
    const { championKey, championRole, buildPick } = useBuild();
    const { dataset } = useDataset();
    const { allyTeamComp, opponentTeamComp } = useDraftAnalysis();

    const enemyComp = () =>
        buildPick()?.team === "ally" ? opponentTeamComp() : allyTeamComp();
    const enemyIds = () => {
        const comp = enemyComp();
        return comp
            ? [...comp.values()].map(Number).filter((n) => !Number.isNaN(n))
            : [];
    };

    const [tierPreset, setTierPreset] =
        createSignal<CoachlessTierPreset>("emerald_plus");
    // Coachless answers 403 to matchup filters on free accounts (Premium feature).
    const [vsEnemies, setVsEnemies] = createSignal(true);
    const matchupIds = () =>
        props.subscribed && vsEnemies() ? enemyIds() : [];

    const query = createQuery(() => ({
        queryKey: [
            "coachless-wpa",
            championKey(),
            championRole(),
            matchupIds(),
            tierPreset(),
            props.subscribed,
        ],
        queryFn: () =>
            fetchBuildWpa(coachlessRequest, {
                championId: Number(championKey()),
                role: championRole()!,
                enemyChampionIds: matchupIds(),
                tierPreset: tierPreset(),
                subscribed: props.subscribed,
            }),
        // One fetch per champion + filters per session; Coachless data changes once a patch.
        staleTime: Infinity,
        gcTime: Infinity,
        refetchOnWindowFocus: false,
        retry: 0,
        get enabled() {
            return championKey() !== undefined && championRole() !== undefined;
        },
    }));

    const ddragon = createQuery(() => ({
        queryKey: ["ddragon-static", dataset()?.version],
        queryFn: () => fetchDdragonStatic(dataset()!.version),
        staleTime: Infinity,
        gcTime: Infinity,
        get enabled() {
            return dataset() !== undefined;
        },
    }));

    const profile = createMemo(() => {
        const comp = enemyComp();
        if (!comp || !dataset() || !ddragon.data) return undefined;
        return enemyProfile(
            getTeamDamageDistribution(dataset()!, comp),
            [...comp.values()].map(
                (key) => ddragon.data!.championTags[key] ?? [],
            ),
        );
    });

    const itemBadges = (id: number): FitBadge[] => {
        const traits = ddragon.data?.itemTraits[id];
        const p = profile();
        return traits && p ? fitBadges(traits, p) : [];
    };

    const version = () => dataset()!.version;
    const item: EntityLookup = {
        name: (id) => dataset()?.itemData[id]?.name ?? `Item ${id}`,
        icon: (id) =>
            `https://ddragon.leagueoflegends.com/cdn/${version()}/img/item/${id}.png`,
        badges: itemBadges,
    };
    const rune: EntityLookup = {
        name: (id) => dataset()?.runeData[id]?.name ?? `Rune ${id}`,
        icon: (id) => {
            const r = dataset()?.runeData[id];
            return r
                ? `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/${r.icon.toLowerCase()}`
                : "";
        },
    };
    const spell: EntityLookup = {
        name: (id) => dataset()?.summonerSpellData[id]?.name ?? `Spell ${id}`,
        icon: (id) => {
            const s = dataset()?.summonerSpellData[id];
            return s
                ? `https://ddragon.leagueoflegends.com/cdn/${version()}/img/spell/${s.id}.png`
                : "";
        },
    };

    return (
        <div class="flex flex-col gap-4">
            <div class="flex flex-wrap items-center gap-2 font-body text-sm">
                <Chip>
                    {championRole() !== undefined
                        ? displayNameByRole[championRole()!]
                        : "No role"}
                </Chip>
                <label class="rounded-full border border-neutral-700 bg-neutral-800/60 pl-3 pr-1 py-0.5 flex items-center gap-1">
                    <span class="text-neutral-400">Rank</span>
                    <select
                        class="bg-transparent text-neutral-100 py-0.5 outline-none cursor-pointer"
                        value={tierPreset()}
                        onChange={(e) =>
                            setTierPreset(
                                e.currentTarget.value as CoachlessTierPreset,
                            )
                        }
                    >
                        <For
                            each={
                                Object.keys(
                                    COACHLESS_TIER_PRESETS,
                                ) as CoachlessTierPreset[]
                            }
                        >
                            {(t) => (
                                <option value={t} class="bg-neutral-900">
                                    {TIER_LABELS[t]}
                                </option>
                            )}
                        </For>
                    </select>
                </label>
                <Show when={query.data}>
                    <Chip
                        tone={
                            query.data!.patch.previousPatch ? "warn" : "plain"
                        }
                        title={
                            query.data!.patch.previousPatch
                                ? "Free Coachless accounts get the previous patch"
                                : undefined
                        }
                    >
                        Patch {query.data!.patch.label}
                        {query.data!.patch.previousPatch ? " · previous" : ""}
                    </Chip>
                </Show>
                <Toggle
                    checked={props.subscribed && vsEnemies()}
                    disabled={!props.subscribed}
                    onChange={setVsEnemies}
                    title={
                        props.subscribed
                            ? undefined
                            : "Matchup filtering is a Coachless Premium feature"
                    }
                >
                    vs enemies ({enemyIds().length})
                    {props.subscribed ? "" : " · Premium"}
                </Toggle>
                <Show when={profile() && profile()!.known > 0}>
                    <span class="ml-auto text-neutral-400">
                        Enemy damage{" "}
                        <span class="text-orange-300">
                            {Math.round(profile()!.physicalShare * 100)}% AD
                        </span>{" "}
                        ·{" "}
                        <span class="text-sky-300">
                            {Math.round(profile()!.magicShare * 100)}% AP
                        </span>{" "}
                        · {profile()!.tanks} tank
                        {profile()!.tanks === 1 ? "" : "s"}
                    </span>
                </Show>
            </div>

            <Switch>
                <Match when={query.isLoading}>
                    <div class="grid gap-3 grid-cols-[repeat(auto-fill,minmax(17rem,1fr))]">
                        <For each={new Array(8).fill(0)}>
                            {() => (
                                <div class="h-72 rounded-md border border-neutral-800 bg-primary animate-pulse" />
                            )}
                        </For>
                    </div>
                </Match>
                <Match when={query.isError}>
                    <Notice tone="error">
                        Coachless request failed: {String(query.error)}
                    </Notice>
                </Match>
                <Match when={query.isSuccess && !query.data}>
                    <Notice>Coachless returned no patches.</Notice>
                </Match>
                <Match when={query.data}>
                    {(data) => (
                        <div class="grid gap-3 grid-cols-[repeat(auto-fill,minmax(17rem,1fr))]">
                            <WpaCard
                                title="Keystone"
                                countLabel="Picks"
                                stats={data().keystones}
                                lookup={rune}
                            />
                            <WpaCard
                                title="Starter"
                                stats={data().items.starter}
                                lookup={item}
                            />
                            <WpaCard
                                title="1st item"
                                stats={data().items.first}
                                lookup={item}
                            />
                            <WpaCard
                                title="2nd item"
                                stats={data().items.second}
                                lookup={item}
                            />
                            <WpaCard
                                title="Summoner spells"
                                countLabel="Picks"
                                stats={data().summonerSpells}
                                lookup={spell}
                            />
                            <WpaCard
                                title="Boots"
                                stats={data().items.boots}
                                lookup={item}
                            />
                            <WpaCard
                                title="3rd item"
                                stats={data().items.third}
                                lookup={item}
                            />
                            <WpaCard
                                title="4th+ item"
                                stats={data().items.late}
                                lookup={item}
                            />
                        </div>
                    )}
                </Match>
            </Switch>

            <p class="font-body text-xs text-neutral-500">
                Faded rows have fewer than {CONFIDENCE_THRESHOLDS.medium} games,
                are unreliable and are listed last. Blue tags mark items that
                suit the enemy team; they never change the WPA value.
            </p>
        </div>
    );
};

type EntityLookup = {
    name: (id: number) => string;
    icon: (id: number) => string;
    badges?: (id: number) => FitBadge[];
};

type SortKey = "wpa" | "occurrence";

const ROWS_COLLAPSED = 6;

const WpaCard: Component<{
    title: string;
    countLabel?: string;
    stats: RankedWpa[];
    lookup: EntityLookup;
}> = (props) => {
    const [sortKey, setSortKey] = createSignal<SortKey>("wpa");

    const badges = (id: number) => props.lookup.badges?.(id) ?? [];
    const rows = createMemo(() => {
        const key = sortKey();
        const sorted = [...props.stats].sort((a, b) =>
            key === "wpa" ? b.wpa - a.wpa : b.occurrence - a.occurrence,
        );
        return reliableFirst(sorted);
    });
    const [expanded, setExpanded] = createSignal(false);
    const visible = () =>
        expanded() ? rows() : rows().slice(0, ROWS_COLLAPSED);
    const hidden = () => rows().length - ROWS_COLLAPSED;
    // Scale bars to reliable rows so one tiny-sample outlier does not flatten the rest.
    const maxAbsWpa = createMemo(() =>
        Math.max(
            0.01,
            ...props.stats
                .filter((s) => s.confidence !== "low")
                .map((s) => Math.abs(s.wpa)),
        ),
    );
    const maxCount = createMemo(() =>
        Math.max(1, ...props.stats.map((s) => s.occurrence)),
    );

    return (
        <div class="rounded-md border border-neutral-800 bg-primary flex flex-col overflow-hidden">
            <div class="grid grid-cols-[1fr_4.5rem_4.5rem] items-center gap-2 px-3 py-2.5 border-b border-neutral-800">
                <h3 class="text-base uppercase font-semibold leading-none">
                    {props.title}
                </h3>
                <SortHeader
                    active={sortKey() === "wpa"}
                    onClick={() => setSortKey("wpa")}
                >
                    WPA
                </SortHeader>
                <SortHeader
                    active={sortKey() === "occurrence"}
                    onClick={() => setSortKey("occurrence")}
                >
                    {props.countLabel ?? "Buys"}
                </SortHeader>
            </div>
            <Show
                when={rows().length > 0}
                fallback={
                    <p class="font-body text-sm text-neutral-500 px-3 py-6 text-center">
                        No data
                    </p>
                }
            >
                <div>
                    <For each={visible()}>
                        {(s) => (
                            <div
                                class="grid grid-cols-[1fr_4.5rem_4.5rem] items-center gap-2 px-3 py-1.5 border-b border-neutral-800/60 last:border-b-0 hover:bg-neutral-800/40"
                                classList={{
                                    "opacity-45": s.confidence === "low",
                                }}
                                title={`${props.lookup.name(s.id)}: ${formatWpa(s.wpa)} percentage points, ${s.occurrence.toLocaleString()} games (${s.confidence} confidence)`}
                            >
                                <div class="flex items-center gap-2.5 min-w-0">
                                    <img
                                        src={props.lookup.icon(s.id)}
                                        alt=""
                                        class="w-8 h-8 rounded shrink-0 bg-neutral-800"
                                    />
                                    <div class="min-w-0">
                                        <div class="font-body text-[13px] leading-tight text-neutral-100 truncate">
                                            {props.lookup.name(s.id)}
                                        </div>
                                        <Show when={badges(s.id).length > 0}>
                                            <div class="flex gap-1 mt-0.5">
                                                <For each={badges(s.id)}>
                                                    {(b) => (
                                                        <span class="font-body rounded bg-sky-500/15 text-sky-300 px-1 text-[10px] leading-4">
                                                            {b}
                                                        </span>
                                                    )}
                                                </For>
                                            </div>
                                        </Show>
                                    </div>
                                </div>
                                <ValueCell
                                    text={formatWpa(s.wpa)}
                                    class={
                                        s.wpa > 0
                                            ? "text-emerald-400"
                                            : s.wpa < 0
                                              ? "text-rose-400"
                                              : "text-neutral-300"
                                    }
                                    fill={Math.min(
                                        1,
                                        Math.abs(s.wpa) / maxAbsWpa(),
                                    )}
                                    barClass={
                                        s.wpa >= 0
                                            ? "bg-emerald-400"
                                            : "bg-rose-400"
                                    }
                                />
                                <ValueCell
                                    text={formatCount(s.occurrence)}
                                    class="text-neutral-300"
                                    fill={s.occurrence / maxCount()}
                                    barClass="bg-neutral-400"
                                />
                            </div>
                        )}
                    </For>
                </div>
                <Show when={hidden() > 0}>
                    <button
                        class="mt-auto font-body text-xs text-neutral-400 hover:text-neutral-100 hover:bg-neutral-800/40 py-2 border-t border-neutral-800"
                        onClick={() => setExpanded(!expanded())}
                    >
                        {expanded() ? "Show less" : `Show ${hidden()} more`}
                    </button>
                </Show>
            </Show>
        </div>
    );
};

const SortHeader: Component<{
    active: boolean;
    onClick: () => void;
    children: JSX.Element;
}> = (props) => (
    <button
        class={cn(
            "font-body text-xs text-right flex items-center justify-end gap-1",
            props.active
                ? "text-neutral-100"
                : "text-neutral-500 hover:text-neutral-300",
        )}
        onClick={() => props.onClick()}
    >
        <Show when={props.active}>
            <span class="text-[9px]">▼</span>
        </Show>
        {props.children}
    </button>
);

const ValueCell: Component<{
    text: string;
    class: string;
    fill: number;
    barClass: string;
}> = (props) => (
    <div class="flex flex-col items-end gap-1">
        <span
            class={cn(
                "font-body text-[13px] font-semibold tabular-nums leading-none",
                props.class,
            )}
        >
            {props.text}
        </span>
        <div class="h-1 w-12 rounded-full bg-neutral-800 overflow-hidden">
            <div
                class={cn("h-full rounded-full", props.barClass)}
                style={{ width: `${Math.max(4, props.fill * 100)}%` }}
            />
        </div>
    </div>
);

const Chip: Component<{
    tone?: "plain" | "warn";
    title?: string;
    children: JSX.Element;
}> = (props) => (
    <span
        title={props.title}
        class={cn(
            "rounded-full border px-3 py-1",
            props.tone === "warn"
                ? "border-amber-700/60 bg-amber-500/10 text-amber-300"
                : "border-neutral-700 bg-neutral-800/60 text-neutral-100",
        )}
    >
        {props.children}
    </span>
);

const Toggle: Component<{
    checked: boolean;
    disabled?: boolean;
    onChange: (v: boolean) => void;
    title?: string;
    children: JSX.Element;
}> = (props) => (
    <button
        type="button"
        title={props.title}
        disabled={props.disabled}
        aria-pressed={props.checked}
        onClick={() => props.onChange(!props.checked)}
        class={cn(
            "rounded-full border px-3 py-1 transition-colors",
            props.checked
                ? "border-sky-500/60 bg-sky-500/15 text-sky-200"
                : "border-neutral-700 bg-neutral-800/60 text-neutral-400 hover:text-neutral-200",
            props.disabled &&
                "opacity-50 cursor-not-allowed hover:text-neutral-400",
        )}
    >
        {props.children}
    </button>
);

const Notice: Component<{ tone?: "error"; children: JSX.Element }> = (
    props,
) => (
    <p
        class={cn(
            "font-body text-sm rounded-md border px-4 py-3",
            props.tone === "error"
                ? "border-rose-900/60 bg-rose-500/10 text-rose-300"
                : "border-neutral-800 bg-primary text-neutral-400",
        )}
    >
        {props.children}
    </p>
);

/** WPA is already in percentage points; shown like +1.04. */
function formatWpa(wpa: number) {
    return `${wpa > 0 ? "+" : ""}${wpa.toFixed(2)}`;
}

function formatCount(n: number) {
    if (n >= 1000) return `${(n / 1000).toFixed(n >= 100000 ? 0 : 1)}K`;
    return String(n);
}
