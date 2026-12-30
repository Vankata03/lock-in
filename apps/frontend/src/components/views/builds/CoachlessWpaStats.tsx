import {
    Component,
    For,
    JSX,
    Match,
    Show,
    Switch,
    createEffect,
    createMemo,
    createSignal,
    on,
} from "solid-js";
import { createQuery, useQueryClient } from "@tanstack/solid-query";
import { useBuild } from "../../../contexts/BuildContext";
import { useDataset } from "../../../contexts/DatasetContext";
import { useMedia } from "../../../hooks/useMedia";
import { useDraftAnalysis } from "../../../contexts/DraftAnalysisContext";
import {
    logoutCoachless,
    openCoachlessLogin,
} from "../../../api/coachless-api";
import {
    WpaQueryInput,
    coachlessTier,
    patchQueryOptions,
    runeTreesQueryOptions,
    runesAndSpellsQueryOptions,
    setCoachlessTier,
    stageItemsQueryOptions,
} from "../../../api/coachless-queries";
import { useCoachlessStatus } from "../../../hooks/useCoachlessStatus";
import {
    BuildPath,
    BuildWpa,
    CONFIDENCE_THRESHOLDS,
    ITEM_STAGES_IN_ORDER,
    ItemStage,
    ItemWpaByStage,
    PathKey,
    RankedWpa,
    SelectedPatch,
    reliableFirst,
    selectInPath,
    stageConditions,
} from "@lockin/core/src/coachless/wpa";
import {
    COACHLESS_TIER_PRESETS,
    CoachlessTierPreset,
} from "@lockin/core/src/coachless/types";
import { pickBest, runePageFor } from "@lockin/core/src/coachless/runes";
import {
    NO_RUNE_CHOICE,
    keystoneForChoice,
    withKeystone,
    withOverrides,
} from "@lockin/core/src/coachless/rune-choice";
import {
    FitBadge,
    ItemTraits,
    enemyProfile,
    fitBadges,
    itemTraitsFromDdragon,
} from "@lockin/core/src/coachless/enemy-fit";
import {
    type ItemFitLabel,
    type SkipsItem,
    draftFit,
    itemFit,
    skippedItems,
} from "@lockin/core/src/coachless/item-fit";
import { skippedSpells, spellFits } from "@lockin/core/src/coachless/spell-fit";
import {
    type DdragonItem,
    type ItemBook,
    itemBookFromDdragon,
} from "@lockin/core/src/overlay/items";
import { shopExclusions } from "@lockin/core/src/overlay/next-items";
import { getTeamDamageDistribution } from "@lockin/core/src/damage-distribution/damage-distribution";
import { cn } from "../../../utils/style";
import { useLolClient } from "../../../contexts/LolClientContext";
import { ApplyBuildBar } from "./ApplyBuildBar";
import { RunePageBoard } from "./RunePageBoard";
import { BuildSummary } from "./BuildSummary";
import {
    itemsBefore,
    recommendedItemPath,
} from "@lockin/core/src/coachless/apply";
import { formatCount, formatWpa } from "../../../utils/wpa-format";
import type { PatchTag } from "@lockin/core/src/patch/confidence";
import {
    itemTag,
    patchChangedNote,
    runeTag,
} from "../../../data-freshness/state";
import { PatchChangedTag } from "./PatchChangedTag";
import { gameItemId } from "@lockin/core/src/coachless/items";

/** Stands in for the patch until it loads; queries using it stay disabled. */
const NO_PATCH: SelectedPatch = {
    filter: { major: 0, patch: 0, patchAdditions: 0 },
    label: "",
    previousPatch: false,
};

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
    book: ItemBook;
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
        items.data as Record<string, DdragonItem & { description?: string }>,
    )) {
        itemTraits[Number(id)] = itemTraitsFromDdragon(item);
    }
    const championTags: Record<string, string[]> = {};
    for (const c of Object.values(
        champions.data as Record<string, { key: string; tags: string[] }>,
    )) {
        championTags[c.key] = c.tags;
    }
    return {
        itemTraits,
        championTags,
        book: itemBookFromDdragon(items.data),
    };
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
            <Switch>
                <Match when={status.error}>
                    <Notice tone="error">
                        Could not read Coachless login state:{" "}
                        {String(status.error)}
                    </Notice>
                </Match>
                <Match when={status() && !status()!.loggedIn}>
                    <div class="card p-8 flex flex-col items-center text-center gap-4">
                        <div class="w-12 h-12 rounded-sm bg-amber-300/10 border border-amber-300/30 grid place-items-center text-amber-300 text-xl">
                            ★
                        </div>
                        <div>
                            <h2 class="text-lg font-semibold tracking-tight">
                                Connect Coachless to see builds
                            </h2>
                            <p class="font-body text-sm text-neutral-400 mt-2 max-w-lg">
                                Runes, spells and items are ranked by win
                                probability added (WPA), using Coachless data. A
                                Coachless login window opens and closes by
                                itself once you are logged in. A free account is
                                enough.
                            </p>
                        </div>
                        <button
                            class="rounded-full bg-amber-300 text-neutral-950 hover:bg-amber-200 px-5 py-2 font-body text-sm font-semibold"
                            onClick={() => openCoachlessLogin()}
                        >
                            Log in to Coachless
                        </button>
                    </div>
                </Match>
                <Match when={status()?.loggedIn}>
                    <WpaContent subscribed={status()!.subscribed} />
                    <div class="flex justify-end">
                        <button
                            class="font-body text-xs text-neutral-500 hover:text-neutral-200"
                            onClick={() => logoutCoachless()}
                        >
                            Log out of Coachless
                        </button>
                    </div>
                </Match>
            </Switch>
        </section>
    );
};

const WpaContent: Component<{ subscribed: boolean }> = (props) => {
    const { championKey, championRole, buildPick, runeChoice, setRuneChoice } =
        useBuild();
    const { dataset } = useDataset();
    const { allyTeamComp, opponentTeamComp } = useDraftAnalysis();
    const { champSelectSession } = useLolClient();
    const isOwnPick = () => {
        const pick = buildPick();
        const s = champSelectSession;
        const myIndex = s.myTeam.findIndex(
            (p) => p.cellId === s.localPlayerCellId,
        );
        return (
            pick?.team === "ally" && myIndex !== -1 && pick.index === myIndex
        );
    };

    const enemyComp = () =>
        buildPick()?.team === "ally" ? opponentTeamComp() : allyTeamComp();
    const enemyIds = () => {
        const comp = enemyComp();
        return comp
            ? [...comp.values()].map(Number).filter((n) => !Number.isNaN(n))
            : [];
    };

    const tierPreset = coachlessTier;
    const setTierPreset = setCoachlessTier;
    const [vsEnemies, setVsEnemies] = createSignal(true);
    const matchupIds = () =>
        props.subscribed && vsEnemies() ? enemyIds() : [];

    const [itemChoices, setItemChoices] = createSignal<BuildPath>({});
    // A different champion or role starts a fresh item path. The memo compares
    // values: the accessors also fire on every other pick in the draft.
    const pickId = createMemo(() => `${championKey()}:${championRole()}`);
    createEffect(on(pickId, () => setItemChoices({}), { defer: true }));

    const path = createMemo((): BuildPath => {
        const keystone = runeChoice().keystone;
        return keystone === undefined
            ? itemChoices()
            : { ...itemChoices(), keystone };
    });
    const chooseKeystoneId = (id: number | undefined) =>
        setRuneChoice(
            withKeystone(runeChoice(), id, runesQuery.data?.keystones ?? []),
        );
    const choose = (key: PathKey, id: number) => {
        const next = selectInPath(path(), key, id);
        if (key === "keystone") chooseKeystoneId(next.keystone);
        else {
            delete next.keystone;
            setItemChoices(next);
        }
    };

    const input = (): WpaQueryInput => ({
        championKey: championKey() ?? "",
        role: championRole() ?? 0,
        matchupIds: matchupIds(),
        tierPreset: tierPreset(),
    });
    const ready = () =>
        championKey() !== undefined && championRole() !== undefined;

    const patchQuery = createQuery(() => ({
        ...patchQueryOptions(props.subscribed),
        get enabled() {
            return ready();
        },
    }));
    const patch = () => patchQuery.data ?? undefined;

    const loaded = () => ready() && patch() !== undefined;

    const runesQuery = createQuery(() => ({
        ...runesAndSpellsQueryOptions(input(), patch() ?? NO_PATCH),
        enabled: loaded(),
    }));

    /**
     * While a card loads data for a new pick, keep showing its old numbers
     * (dimmed) instead of a skeleton, but never another champion's or role's.
     */
    const keepIfSamePick =
        (championAt: number) =>
        <T,>(
            prev: T | undefined,
            prevQuery?: { queryKey: readonly unknown[] },
        ): T | undefined =>
            prevQuery &&
            prevQuery.queryKey[championAt] === championKey() &&
            prevQuery.queryKey[championAt + 1] === championRole()
                ? prev
                : undefined;

    const stageQuery = (stage: ItemStage) =>
        createQuery(() => ({
            ...stageItemsQueryOptions(
                input(),
                patch() ?? NO_PATCH,
                stage,
                path(),
            ),
            enabled: loaded(),
            // ["coachless-stage", stage, championKey, role, ...]
            placeholderData: keepIfSamePick(2),
        }));
    const stageQueries = {
        starter: stageQuery("starter"),
        first: stageQuery("first"),
        boots: stageQuery("boots"),
        second: stageQuery("second"),
        third: stageQuery("third"),
        late: stageQuery("late"),
    } satisfies Record<ItemStage, unknown>;

    /** The player's keystone, else the best reliable one. */
    const pageKeystone = createMemo(() => {
        const ks = runesQuery.data?.keystones;
        return ks ? keystoneForChoice(ks, runeChoice()) : undefined;
    });
    /** The page's keystone is the player's, not just the best one. */
    const keystoneChosen = () => {
        const { keystone, pinnedKeystone } = runeChoice();
        if (keystone !== undefined) return true;
        const best = keystoneForChoice(
            runesQuery.data?.keystones ?? [],
            NO_RUNE_CHOICE,
        );
        return pinnedKeystone !== undefined && pinnedKeystone !== best?.id;
    };
    const runeTreesQuery = createQuery(() => ({
        ...runeTreesQueryOptions(input(), patch() ?? NO_PATCH, pageKeystone()),
        enabled: loaded() && pageKeystone() !== undefined,
        // ["coachless-rune-trees", championKey, role, ...]
        placeholderData: keepIfSamePick(1),
    }));

    /** Runes the player swapped on the board; the rest stay recommended. */
    const runeOverrides = () => runeChoice().overrides;
    const runePage = createMemo(() => {
        const data = runeTreesQuery.data;
        if (!data) return { page: undefined, error: undefined };
        try {
            return {
                page: runePageFor(data, runeOverrides()),
                error: undefined,
            };
        } catch (e) {
            return { page: undefined, error: e };
        }
    });

    const queryClient = useQueryClient();
    /** Fetches what a pick would show, so clicking it is instant. */
    const prefetchPick = (key: PathKey, id: number) => {
        const p = patch();
        if (!p || !ready()) return;
        const next = selectInPath(path(), key, id);
        for (const stage of ITEM_STAGES_IN_ORDER) {
            void queryClient.prefetchQuery(
                stageItemsQueryOptions(input(), p, stage, next),
            );
        }
        const ks = runesQuery.data?.keystones;
        const keystone = ks
            ? keystoneForChoice(
                  ks,
                  key === "keystone"
                      ? withKeystone(runeChoice(), next.keystone, ks)
                      : runeChoice(),
              )
            : undefined;
        if (keystone) {
            void queryClient.prefetchQuery(
                runeTreesQueryOptions(input(), p, keystone),
            );
        }
    };

    // Warm-up: once the 1st item card loads with nothing picked, fetch the
    // later cards for its top three reliable items in the background.
    createEffect(
        on(
            () => [stageQueries.first.data, path().first] as const,
            ([first, picked]) => {
                if (!first || picked !== undefined) return;
                if (stageQueries.first.isPlaceholderData) return;
                first
                    .filter((s) => s.confidence !== "low")
                    .slice(0, 3)
                    .forEach((s) => prefetchPick("first", s.id));
            },
        ),
    );

    const ddragon = createQuery(() => ({
        queryKey: ["ddragon-static", dataset()?.version],
        queryFn: () => fetchDdragonStatic(dataset()!.version),
        staleTime: Infinity,
        gcTime: Infinity,
        get enabled() {
            return dataset() !== undefined;
        },
    }));

    /** Items the shop refuses together. No rule until Data Dragon has loaded. */
    const excludes = createMemo(() => {
        const book = ddragon.data?.book;
        return book ? shopExclusions(book) : undefined;
    });

    const ownComp = () =>
        buildPick()?.team === "ally" ? allyTeamComp() : opponentTeamComp();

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

    /** Both teams as the item rules see them. */
    const draft = createMemo(() => {
        const key = championKey();
        const role = championRole();
        const enemyDamage = profile();
        const d = dataset();
        if (key === undefined || role === undefined || !enemyDamage || !d)
            return undefined;
        return draftFit({
            championKey: key,
            role,
            ownTeam: ownComp(),
            enemyTeam: enemyComp(),
            enemyDamage,
            damageOf: (champion, championRole) =>
                d.championData[champion]?.statsByRole[championRole]
                    ?.damageProfile,
            tagsOf: (champion) => ddragon.data?.championTags[champion] ?? [],
        });
    });

    const fitOf = (id: number, stage: ItemStage) => {
        const d = draft();
        const tags = ddragon.data?.book[gameItemId(id)]?.tags;
        return d && tags ? itemFit(gameItemId(id), tags, d, stage) : undefined;
    };
    const skips: SkipsItem = (id, stage) => {
        const fit = fitOf(id, stage);
        return fit?.verdict === "skip" ? fit : undefined;
    };

    /**
     * One item per stage, the player's picks first, never the same item twice
     * or two that exclude each other. Items that do not suit the draft make
     * way for the next best one.
     */
    const itemPath = createMemo(() =>
        recommendedItemPath(
            {
                starter: stageQueries.starter.data,
                first: stageQueries.first.data,
                boots: stageQueries.boots.data,
                second: stageQueries.second.data,
                third: stageQueries.third.data,
            },
            {
                starter: path().starter,
                first: path().first,
                second: path().second,
            },
            excludes(),
            skips,
        ),
    );
    // Same rules as `recommendedItemPath`, so the star matches the summary.
    const inBuildBefore = (stage: ItemStage) => {
        const { first, second } = path();
        const picks = [first, second].filter((id) => id !== undefined);
        return new Set([...itemsBefore(itemPath(), stage), ...picks]);
    };
    const isBlocked = (stage: ItemStage, id: number) =>
        !!excludes()?.(id, [...inBuildBefore(stage)]);
    /** Items of a stage that do not suit the draft, with the reason. */
    const skippedAt = (stage: ItemStage) => {
        const before = inBuildBefore(stage);
        return skippedItems(
            (stageQueries[stage].data ?? []).filter(
                (s) => !before.has(s.id) && !isBlocked(stage, s.id),
            ),
            stage,
            skips,
        );
    };

    const firstError = () =>
        patchQuery.error ??
        runesQuery.error ??
        ITEM_STAGES_IN_ORDER.map((s) => stageQueries[s].error).find(Boolean);

    /** Everything loaded, in the shape the apply bar uses. */
    const assembled = createMemo((): BuildWpa | undefined => {
        const p = patch();
        const rs = runesQuery.data;
        if (!p || !rs) return undefined;
        const items = {} as ItemWpaByStage;
        for (const stage of ITEM_STAGES_IN_ORDER) {
            const q = stageQueries[stage];
            // Never apply the dimmed numbers of the previous pick.
            if (!q.data || q.isPlaceholderData) return undefined;
            const d = q.data;
            items[stage] = d;
        }
        return { patch: p, items, ...rs };
    });

    /** "after Kraken Slayer + Infinity Edge" for a stage that depends on picks. */
    const conditionText = (stage: ItemStage) => {
        const c = stageConditions(stage, path());
        const parts = [c.starterId, c.firstLegendaryId, c.secondLegendaryId]
            .filter((id): id is number => id != null)
            .map((id) => item.name(id));
        const ks = c.keystone != null ? rune.name(c.keystone) : undefined;
        if (parts.length === 0 && !ks) return undefined;
        return [
            parts.length > 0 ? `after ${parts.join(" + ")}` : undefined,
            ks ? `with ${ks}` : undefined,
        ]
            .filter(Boolean)
            .join(", ");
    };

    // Only for the Player's side: the advice is about facing the enemy team.
    const spellFit = createMemo(() => {
        const role = championRole();
        const comp = enemyComp();
        if (buildPick()?.team !== "ally" || role === undefined || !comp)
            return [];
        return spellFits(role, comp);
    });

    const itemBadges = (id: number): ItemBadge[] => {
        const traits = ddragon.data?.itemTraits[gameItemId(id)];
        const p = profile();
        // The latest stage has no lane exception, so it shows the plain verdict.
        const fit = fitOf(id, "late");
        if (!traits || !p || fit?.verdict === "skip") return [];
        return [
            ...new Set<ItemBadge>([
                ...(fit ? [fit.label] : []),
                ...fitBadges(traits, p),
            ]),
        ];
    };

    const version = () => dataset()!.version;
    const item: EntityLookup = {
        name: (id) => dataset()?.itemData[gameItemId(id)]?.name ?? `Item ${id}`,
        icon: (id) =>
            `https://ddragon.leagueoflegends.com/cdn/${version()}/img/item/${gameItemId(id)}.png`,
        badges: itemBadges,
        tag: (stat) => itemTag({ ...stat, id: gameItemId(stat.id) }),
    };
    const rune: EntityLookup = {
        name: (id) => dataset()?.runeData[id]?.name ?? `Rune ${id}`,
        icon: (id) => {
            const r = dataset()?.runeData[id];
            return r
                ? `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/${r.icon.toLowerCase()}`
                : "";
        },
        tag: runeTag,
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

    const jump = (id: string) =>
        document
            .getElementById(id)
            ?.scrollIntoView({ behavior: "smooth", block: "center" });

    const treeIcon = (styleId: number | undefined) => {
        const p =
            styleId !== undefined
                ? dataset()?.runePathData[styleId]
                : undefined;
        return p
            ? `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/${p.icon.toLowerCase()}`
            : undefined;
    };
    const subStyleId = () =>
        runeTreesQuery.isPlaceholderData
            ? undefined
            : runePage().page?.subStyleId;

    const controls = (
        <>
            <label class="rounded-full bg-white/[0.08] pl-3 pr-1.5 py-0.5 flex items-center gap-1 hover:bg-white/[0.12] transition-colors">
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
            <Show when={patch()}>
                <Chip
                    tone={patch()!.previousPatch ? "warn" : "plain"}
                    title={
                        patch()!.previousPatch
                            ? "Free Coachless accounts get the previous patch. Anything changed since then may be off."
                            : undefined
                    }
                >
                    Patch {patch()!.label}
                    {patch()!.previousPatch ? " (previous)" : ""}
                </Chip>
            </Show>
            <Toggle
                checked={props.subscribed && vsEnemies()}
                disabled={!props.subscribed}
                onChange={setVsEnemies}
                title={
                    props.subscribed
                        ? "Rate options only in games against these enemy champions"
                        : "Matchup filtering needs Coachless Premium"
                }
            >
                Vs. these enemies ({enemyIds().length})
                {props.subscribed ? "" : " · Premium"}
            </Toggle>
        </>
    );

    return (
        <div class="flex flex-col gap-8">
            <Switch>
                <Match when={firstError()}>
                    <div class="font-body text-sm rounded-lg bg-rose-500/15 px-4 py-3 flex flex-wrap items-center gap-3">
                        <div class="flex-1 min-w-[14rem]">
                            <div class="text-rose-200 font-semibold">
                                Could not load data from Coachless
                            </div>
                            <div class="text-rose-300/80 text-xs mt-0.5">
                                {String(firstError())}. If this keeps happening,
                                your login may have expired.
                            </div>
                        </div>
                        <button
                            class="rounded-full bg-white/[0.1] px-3 py-1.5 text-neutral-100 hover:bg-white/[0.17]"
                            onClick={() =>
                                void queryClient.resetQueries({
                                    predicate: (q) =>
                                        String(q.queryKey[0]).startsWith(
                                            "coachless",
                                        ),
                                })
                            }
                        >
                            Try again
                        </button>
                        <button
                            class="rounded-full bg-amber-300 text-neutral-950 px-3 py-1.5 font-semibold hover:bg-amber-200"
                            onClick={() => openCoachlessLogin()}
                        >
                            Log in again
                        </button>
                    </div>
                </Match>
                <Match when={patchQuery.isSuccess && !patch()}>
                    <Notice>Coachless returned no patches.</Notice>
                </Match>
            </Switch>
            <BuildSummary
                championKey={championKey()!}
                championName={
                    dataset()?.championData[championKey()!]?.name ?? ""
                }
                role={championRole()}
                team={buildPick()?.team}
                keystone={pageKeystone()}
                keystoneChosen={keystoneChosen()}
                secondaryTreeIcon={treeIcon(subStyleId())}
                secondaryTreeName={
                    subStyleId() !== undefined
                        ? dataset()?.runePathData[subStyleId()!]?.name
                        : undefined
                }
                spells={runesQuery.data?.summonerSpells}
                spellFits={spellFit()}
                items={{
                    starter: stageQueries.starter.data,
                    first: stageQueries.first.data,
                    boots: stageQueries.boots.data,
                    second: stageQueries.second.data,
                    third: stageQueries.third.data,
                }}
                itemPath={itemPath()}
                item={item}
                rune={rune}
                spell={spell}
                onJump={jump}
                controls={controls}
                actions={
                    <Show
                        when={assembled()}
                        fallback={
                            <p class="font-body text-xs text-neutral-500">
                                {firstError()
                                    ? "The build could not be loaded, so nothing can be sent to the client yet."
                                    : "Loading the build from Coachless…"}
                            </p>
                        }
                    >
                        <ApplyBuildBar
                            data={assembled()!}
                            championKey={championKey()!}
                            role={championRole()!}
                            isOwnPick={isOwnPick()}
                            itemPath={itemPath()}
                            itemBadges={itemBadges}
                            excludes={excludes()}
                            skipItems={skips}
                            skipSpells={skippedSpells(spellFit())}
                            runePage={
                                runeTreesQuery.isPlaceholderData ||
                                runePage().page?.missing.length
                                    ? undefined
                                    : runePage().page
                            }
                        />
                    </Show>
                }
            />

            <Show when={profile() && profile()!.known > 0}>
                <EnemyProfileBar
                    physical={profile()!.physicalShare}
                    magic={profile()!.magicShare}
                    trueDamage={profile()!.trueShare}
                    tanks={profile()!.tanks}
                />
            </Show>

            <div class="flex flex-col gap-4" id="wpa-runes">
                <SectionHeader
                    step={1}
                    title="Runes and spells"
                    hint="★ marks the best rune in each row. Click any rune to swap it; the summary and Apply runes follow your page."
                />
                <div class="flex flex-wrap gap-3 items-start">
                    <RunePageBoard
                        data={runeTreesQuery.data}
                        page={runePage().page}
                        keystones={runesQuery.data?.keystones}
                        overrides={runeOverrides()}
                        onOverrides={(next) =>
                            setRuneChoice(
                                withOverrides(
                                    runeChoice(),
                                    next,
                                    pageKeystone()?.id,
                                ),
                            )
                        }
                        onKeystone={(id) => choose("keystone", id)}
                        onKeystoneHover={(id) => prefetchPick("keystone", id)}
                        keystoneChosen={keystoneChosen()}
                        onResetKeystone={() => setRuneChoice(NO_RUNE_CHOICE)}
                        stale={runeTreesQuery.isPlaceholderData}
                        error={runeTreesQuery.error ?? runePage().error}
                    />
                    <div class="flex-1 min-w-[18rem] self-start grid gap-3 grid-cols-[repeat(auto-fit,minmax(18rem,1fr))] mt-8">
                        <WpaCard
                            title="Keystone"
                            countLabel="Games"
                            stats={runesQuery.data?.keystones}
                            lookup={rune}
                            selectedId={path().keystone}
                            onSelect={(id) => choose("keystone", id)}
                            onHover={(id) => prefetchPick("keystone", id)}
                        />
                        <WpaCard
                            id="wpa-spells"
                            title="Summoner spells"
                            countLabel="Games"
                            stats={runesQuery.data?.summonerSpells}
                            lookup={spell}
                        />
                    </div>
                </div>
            </div>

            <div class="flex flex-col gap-4">
                <SectionHeader
                    step={2}
                    title="Items"
                    hint="Click a starter, 1st or 2nd item to lock it in. The later cards then show what works best after it."
                />
                <Show when={Object.keys(path()).length > 0}>
                    <BuildPathBar
                        path={path()}
                        item={item}
                        rune={rune}
                        onRemove={(key, id) => choose(key, id)}
                        onClear={() => {
                            setItemChoices({});
                            chooseKeystoneId(undefined);
                        }}
                    />
                </Show>
                <div class="grid gap-3 grid-cols-[repeat(auto-fill,minmax(18rem,1fr))]">
                    <WpaCard
                        id="wpa-card-starter"
                        title="Starter"
                        stats={stageQueries.starter.data}
                        stale={stageQueries.starter.isPlaceholderData}
                        subtitle={conditionText("starter")}
                        lookup={item}
                        selectedId={path().starter}
                        onSelect={(id) => choose("starter", id)}
                        onHover={(id) => prefetchPick("starter", id)}
                    />
                    <WpaCard
                        id="wpa-card-first"
                        title="1st item"
                        stats={stageQueries.first.data}
                        stale={stageQueries.first.isPlaceholderData}
                        subtitle={conditionText("first")}
                        takenIds={inBuildBefore("first")}
                        skipped={skippedAt("first")}
                        isBlocked={(id) => isBlocked("first", id)}
                        lookup={item}
                        selectedId={path().first}
                        onSelect={(id) => choose("first", id)}
                        onHover={(id) => prefetchPick("first", id)}
                    />
                    <WpaCard
                        id="wpa-card-boots"
                        title="Boots"
                        stats={stageQueries.boots.data}
                        stale={stageQueries.boots.isPlaceholderData}
                        subtitle={conditionText("boots")}
                        takenIds={inBuildBefore("boots")}
                        skipped={skippedAt("boots")}
                        lookup={item}
                    />
                    <WpaCard
                        id="wpa-card-second"
                        title="2nd item"
                        stats={stageQueries.second.data}
                        stale={stageQueries.second.isPlaceholderData}
                        subtitle={conditionText("second")}
                        takenIds={inBuildBefore("second")}
                        skipped={skippedAt("second")}
                        isBlocked={(id) => isBlocked("second", id)}
                        lookup={item}
                        selectedId={path().second}
                        onSelect={(id) => choose("second", id)}
                        onHover={(id) => prefetchPick("second", id)}
                    />
                    <WpaCard
                        id="wpa-card-third"
                        title="3rd item"
                        stats={stageQueries.third.data}
                        stale={stageQueries.third.isPlaceholderData}
                        subtitle={conditionText("third")}
                        takenIds={inBuildBefore("third")}
                        skipped={skippedAt("third")}
                        isBlocked={(id) => isBlocked("third", id)}
                        lookup={item}
                    />
                    <WpaCard
                        id="wpa-card-late"
                        title="4th+ item"
                        stats={stageQueries.late.data}
                        stale={stageQueries.late.isPlaceholderData}
                        subtitle={conditionText("late")}
                        takenIds={inBuildBefore("late")}
                        skipped={skippedAt("late")}
                        isBlocked={(id) => isBlocked("late", id)}
                        lookup={item}
                    />
                </div>
            </div>

            <Legend />
        </div>
    );
};

const SectionHeader: Component<{
    step: number;
    title: string;
    hint: string;
}> = (props) => (
    <div class="flex items-start gap-3">
        <span class="mt-0.5 grid place-items-center w-7 h-7 shrink-0 rounded-full border border-amber-300/40 bg-amber-300/10 text-amber-200 text-sm font-semibold">
            {props.step}
        </span>
        <div>
            <h3 class="text-base font-semibold tracking-tight leading-tight">
                {props.title}
            </h3>
            <p class="font-body text-xs text-neutral-400 mt-0.5">
                {props.hint}
            </p>
        </div>
    </div>
);

const EnemyProfileBar: Component<{
    physical: number;
    magic: number;
    trueDamage: number;
    tanks: number;
}> = (props) => {
    const pct = (v: number) => Math.round(v * 100);
    return (
        <div class="font-body text-xs flex flex-wrap items-center gap-x-4 gap-y-2 card px-4 py-3">
            <span class="text-neutral-400 text-xs">Enemy team</span>
            <div class="flex-1 min-w-[12rem] flex flex-col gap-1">
                <div class="flex h-2 rounded-full overflow-hidden bg-neutral-800">
                    <div
                        class="bg-orange-400"
                        style={{ width: `${pct(props.physical)}%` }}
                    />
                    <div
                        class="bg-sky-400"
                        style={{ width: `${pct(props.magic)}%` }}
                    />
                    <div
                        class="bg-neutral-100"
                        style={{ width: `${pct(props.trueDamage)}%` }}
                    />
                </div>
                <div class="flex justify-between text-neutral-400">
                    <span>
                        <span class="text-orange-300">
                            {pct(props.physical)}%
                        </span>{" "}
                        physical
                    </span>
                    <span>
                        <span class="text-sky-300">{pct(props.magic)}%</span>{" "}
                        magic
                    </span>
                    <span>
                        <span class="text-neutral-100">
                            {pct(props.trueDamage)}%
                        </span>{" "}
                        true
                    </span>
                </div>
            </div>
            <span class="text-neutral-300">
                {props.tanks} tank{props.tanks === 1 ? "" : "s"}
            </span>
            <span class="text-neutral-500">
                Blue tags mark items that suit this draft. Skipped items do not.
            </span>
        </div>
    );
};

const Legend: Component = () => (
    <div class="font-body text-xs text-neutral-500 flex flex-wrap gap-x-6 gap-y-2 border-t border-neutral-800 pt-4">
        <span>
            <span class="text-neutral-300 font-semibold">WPA</span> = how much
            the pick changes the chance to win, in percentage points.{" "}
            <span class="text-emerald-400">+1.20</span> means 1.2 points more
            wins than expected.
        </span>
        <span>
            Faded rows have fewer than{" "}
            {CONFIDENCE_THRESHOLDS.medium.toLocaleString()} games and are listed
            last: their numbers are guesses.
        </span>
        <span>Data: Coachless.</span>
    </div>
);

type EntityLookup = {
    name: (id: number) => string;
    icon: (id: number) => string;
    badges?: (id: number) => ItemBadge[];
    /** Patch-Changed tag and the Confidence to show. Absent for spells. */
    tag?: (stat: RankedWpa) => PatchTag;
};

type ItemBadge = FitBadge | ItemFitLabel;

type SortKey = "wpa" | "occurrence";

const ROWS_COLLAPSED = 6;

const WpaCard: Component<{
    id?: string;
    title: string;
    countLabel?: string;
    /** Undefined while loading. */
    stats: RankedWpa[] | undefined;
    lookup: EntityLookup;
    /** Earlier picks this card is rated given, e.g. "after Kraken Slayer". */
    subtitle?: string;
    /** Rows are clickable when set; clicking picks that option for the build path. */
    onSelect?: (id: number) => void;
    /** Pointer over a selectable row: prefetch what clicking it would show. */
    onHover?: (id: number) => void;
    selectedId?: number;
    /** Showing the previous pick's numbers while the new ones load. */
    stale?: boolean;
    /** Items already in the recommended build: listed last, never starred. */
    takenIds?: Set<number>;
    /** Items the shop refuses next to that build: treated the same way. */
    isBlocked?: (id: number) => boolean;
    /** Items that do not suit the draft, with the reason: never starred. */
    skipped?: Map<number, string>;
}> = (props) => {
    const stats = () => props.stats ?? [];
    const [sortKey, setSortKey] = createSignal<SortKey>("wpa");

    const badges = (id: number) => props.lookup.badges?.(id) ?? [];
    const tagOf = (s: RankedWpa): PatchTag =>
        props.lookup.tag?.(s) ?? {
            patchChanged: false,
            displayConfidence: s.confidence,
        };
    const isTaken = (id: number) =>
        props.selectedId !== id &&
        !!(props.takenIds?.has(id) || props.isBlocked?.(id));
    const rows = createMemo(() => {
        const key = sortKey();
        const sorted = [...stats()].sort((a, b) =>
            key === "wpa" ? b.wpa - a.wpa : b.occurrence - a.occurrence,
        );
        const ordered = reliableFirst(sorted);
        return [
            ...ordered.filter((r) => !isTaken(r.id)),
            ...ordered.filter((r) => isTaken(r.id)),
        ];
    });
    const [expanded, setExpanded] = createSignal(false);
    const visible = () =>
        expanded() ? rows() : rows().slice(0, ROWS_COLLAPSED);
    const hidden = () => rows().length - ROWS_COLLAPSED;
    // Scale bars to reliable rows so one tiny-sample outlier does not flatten the rest.
    const maxAbsWpa = createMemo(() =>
        Math.max(
            0.01,
            ...stats()
                .filter((s) => s.confidence !== "low")
                .map((s) => Math.abs(s.wpa)),
        ),
    );
    const maxCount = createMemo(() =>
        Math.max(1, ...stats().map((s) => s.occurrence)),
    );
    /** The recommended row: best WPA among reliable rows. */
    const bestId = createMemo(
        () =>
            pickBest(
                stats().filter(
                    (s) => !isTaken(s.id) && !props.skipped?.has(s.id),
                ),
            )?.stat.id,
    );

    return (
        <div
            id={props.id}
            class={cn(
                "card flex flex-col overflow-hidden transition-opacity scroll-mt-4",
                props.stale && "opacity-50",
            )}
            aria-busy={props.stale}
        >
            <div class="grid grid-cols-[1fr_3.5rem_3.5rem] items-center gap-2 px-3 py-2.5 border-b border-neutral-800 bg-white/[0.02]">
                <div class="min-w-0">
                    <h3 class="text-[15px] font-semibold leading-none tracking-tight">
                        {props.title}
                    </h3>
                    <Show when={props.subtitle}>
                        <p
                            class="font-body text-[11px] text-sky-300/80 mt-1 truncate"
                            title={props.subtitle}
                        >
                            {props.subtitle}
                        </p>
                    </Show>
                </div>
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
                    <Show
                        when={props.stats !== undefined}
                        fallback={<CardSkeleton />}
                    >
                        <p class="font-body text-sm text-neutral-500 px-3 py-6 text-center">
                            No data
                        </p>
                    </Show>
                }
            >
                <div>
                    <For each={visible()}>
                        {(s) => (
                            <div
                                class="grid grid-cols-[1fr_3.5rem_3.5rem] items-center gap-2 px-3 py-1.5 border-b border-neutral-800/60 last:border-b-0 border-l-2 border-l-transparent hover:bg-neutral-800/40 transition-colors"
                                classList={{
                                    "opacity-45":
                                        (s.confidence === "low" ||
                                            isTaken(s.id)) &&
                                        props.selectedId !== s.id,
                                    "cursor-pointer": !!props.onSelect,
                                    "bg-sky-500/10 !border-l-sky-400":
                                        props.selectedId === s.id,
                                }}
                                role={props.onSelect ? "button" : undefined}
                                aria-pressed={
                                    props.onSelect
                                        ? props.selectedId === s.id
                                        : undefined
                                }
                                onClick={() => props.onSelect?.(s.id)}
                                onMouseEnter={() => props.onHover?.(s.id)}
                                title={`${props.lookup.name(s.id)}: ${formatWpa(s.wpa)} percentage points, ${s.occurrence.toLocaleString()} games (${tagOf(s).displayConfidence} confidence${tagOf(s).patchChanged ? `, lowered: Patch-Changed. ${patchChangedNote() ?? ""}` : ""})${props.onSelect ? (props.selectedId === s.id ? ". Click to remove from the build path." : ". Click to see the next items given this choice.") : ""}`}
                            >
                                <div class="flex items-center gap-2.5 min-w-0">
                                    <div class="relative shrink-0">
                                        <img
                                            src={props.lookup.icon(s.id)}
                                            alt=""
                                            class={cn(
                                                "w-8 h-8 rounded bg-neutral-800",
                                                bestId() === s.id &&
                                                    "ring-2 ring-amber-300/70",
                                            )}
                                        />
                                        <Show when={bestId() === s.id}>
                                            <span
                                                class="absolute -top-1.5 -right-1.5 text-[11px] leading-none text-amber-300 drop-shadow"
                                                title="Best WPA with enough games"
                                            >
                                                ★
                                            </span>
                                        </Show>
                                    </div>
                                    <div class="min-w-0">
                                        <div class="font-body text-[13px] leading-tight text-neutral-100 line-clamp-2">
                                            {props.lookup.name(s.id)}
                                        </div>
                                        <Show
                                            when={
                                                badges(s.id).length > 0 ||
                                                isTaken(s.id) ||
                                                props.skipped?.has(s.id) ||
                                                tagOf(s).patchChanged
                                            }
                                        >
                                            <div class="flex flex-wrap gap-1 mt-0.5">
                                                <Show
                                                    when={tagOf(s).patchChanged}
                                                >
                                                    <PatchChangedTag
                                                        confidence={
                                                            s.confidence
                                                        }
                                                        displayConfidence={
                                                            tagOf(s)
                                                                .displayConfidence
                                                        }
                                                    />
                                                </Show>
                                                <Show when={isTaken(s.id)}>
                                                    <span
                                                        class="font-body rounded-full bg-neutral-700/60 text-neutral-300 px-1.5 text-[11px] leading-4"
                                                        title={
                                                            props.takenIds?.has(
                                                                s.id,
                                                            )
                                                                ? "Already in the recommended build"
                                                                : "The shop does not sell this together with an item in the build"
                                                        }
                                                    >
                                                        {props.takenIds?.has(
                                                            s.id,
                                                        )
                                                            ? "In build"
                                                            : "Excluded"}
                                                    </span>
                                                </Show>
                                                <Show
                                                    when={
                                                        !isTaken(s.id) &&
                                                        props.skipped?.get(s.id)
                                                    }
                                                >
                                                    {(reason) => (
                                                        <span
                                                            class="font-body rounded-full bg-amber-300/15 text-amber-300 px-1.5 text-[11px] leading-4"
                                                            title={`Skipped: ${reason()}`}
                                                        >
                                                            Skipped
                                                        </span>
                                                    )}
                                                </Show>
                                                <For each={badges(s.id)}>
                                                    {(b) => (
                                                        <span class="font-body rounded-full bg-sky-500/15 text-sky-300 px-1.5 text-[11px] leading-4">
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

const CardSkeleton: Component = () => (
    <div class="animate-pulse">
        <For each={Array.from({ length: ROWS_COLLAPSED })}>
            {() => (
                <div class="flex items-center gap-2.5 px-3 py-1.5 border-b border-neutral-800/60 last:border-b-0">
                    <div class="w-8 h-8 rounded bg-neutral-800" />
                    <div class="h-3 flex-1 rounded bg-neutral-800" />
                    <div class="h-3 w-10 rounded bg-neutral-800" />
                    <div class="h-3 w-10 rounded bg-neutral-800" />
                </div>
            )}
        </For>
    </div>
);

const PATH_STEPS: { key: PathKey; label: string }[] = [
    { key: "keystone", label: "Keystone" },
    { key: "starter", label: "Starter" },
    { key: "first", label: "1st" },
    { key: "second", label: "2nd" },
];

/** The picks the cards are conditioned on, each removable. */
const BuildPathBar: Component<{
    path: BuildPath;
    item: EntityLookup;
    rune: EntityLookup;
    onRemove: (key: PathKey, id: number) => void;
    onClear: () => void;
}> = (props) => {
    const steps = () =>
        PATH_STEPS.filter((s) => props.path[s.key] !== undefined);
    const lookup = (key: PathKey) =>
        key === "keystone" ? props.rune : props.item;
    return (
        <div class="flex flex-wrap items-center gap-2 font-body text-sm card px-3 py-2 min-h-11">
            <span class="text-neutral-400">Locked in</span>
            <Show
                when={steps().length > 0}
                fallback={
                    <span class="text-neutral-500 text-xs">
                        Click a keystone, starter, 1st or 2nd item to see the
                        later cards rated for that choice.
                    </span>
                }
            >
                <For each={steps()}>
                    {(step) => {
                        const id = () => props.path[step.key]!;
                        return (
                            <button
                                class="flex items-center gap-1.5 rounded-full border border-transparent bg-sky-500/20 text-sky-100 pl-1 pr-2 py-0.5 hover:border-rose-400/60 hover:bg-rose-500/10"
                                title="Remove from the build path"
                                onClick={() => props.onRemove(step.key, id())}
                            >
                                <img
                                    src={lookup(step.key).icon(id())}
                                    alt=""
                                    class="w-5 h-5 rounded-full bg-neutral-800"
                                />
                                <span class="text-neutral-400 text-xs">
                                    {step.label}
                                </span>
                                {lookup(step.key).name(id())}
                                <span class="text-neutral-500">×</span>
                            </button>
                        );
                    }}
                </For>
                <button
                    class="ml-auto text-xs text-neutral-400 hover:text-neutral-100"
                    onClick={() => props.onClear()}
                >
                    Clear
                </button>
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
                : "border-line bg-white/[0.05] text-neutral-400",
        )}
    >
        {props.children}
    </p>
);
