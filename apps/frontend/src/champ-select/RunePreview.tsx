import { Component, For, Show, createMemo } from "solid-js";
import { createQuery } from "@tanstack/solid-query";
import { Role } from "@draftgap/core/src/models/Role";
import {
    KEYSTONE_STYLE,
    RuneSlot,
    SHARD_NAMES,
    chooseKeystone,
    runePageFor,
    shardIconUrl,
} from "@draftgap/core/src/coachless/runes";
import {
    coachlessTier,
    patchQueryOptions,
    runeTreesQueryOptions,
    runesAndSpellsQueryOptions,
    WpaQueryInput,
} from "../api/coachless-queries";
import { useDataset } from "../contexts/DatasetContext";
import { useCoachlessStatus } from "../hooks/useCoachlessStatus";

const CDRAGON =
    "https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/";

const NO_PATCH = {
    filter: { major: 0, patch: 0, patchAdditions: 0 },
    label: "",
    previousPatch: false,
};

/**
 * Read-only preview of the WPA rune page for the champion the Player hovers.
 * It only reads the query cache: the keystones come from the hover prefetch
 * in ChampSelectAutoFocus, the rest of the page only when Builds has already
 * loaded it. It never sends a Coachless request of its own.
 */
export const RunePreview: Component<{ championKey: string; role: Role }> = (
    props,
) => {
    const { dataset } = useDataset();
    const coachless = useCoachlessStatus();
    const subscribed = () => coachless()?.subscribed ?? false;

    const input = (): WpaQueryInput => ({
        championKey: props.championKey,
        role: props.role,
        matchupIds: [],
        tierPreset: coachlessTier(),
    });

    const patchQuery = createQuery(() => ({
        ...patchQueryOptions(subscribed()),
        enabled: false,
    }));
    const patch = () => patchQuery.data ?? undefined;
    const runesQuery = createQuery(() => ({
        ...runesAndSpellsQueryOptions(input(), patch() ?? NO_PATCH),
        enabled: false,
    }));
    const keystone = createMemo(() => {
        const ks = runesQuery.data?.keystones;
        return ks ? chooseKeystone(ks) : undefined;
    });
    const treesQuery = createQuery(() => ({
        ...runeTreesQueryOptions(input(), patch() ?? NO_PATCH, keystone()),
        enabled: false,
    }));
    const page = createMemo(() => {
        const data = treesQuery.data;
        if (!data) return undefined;
        try {
            return runePageFor(data);
        } catch {
            return undefined;
        }
    });

    const runeName = (id: number) =>
        SHARD_NAMES[id] ?? dataset()?.runeData[id]?.name ?? `Rune ${id}`;
    const runeIcon = (id: number) => {
        const shard = shardIconUrl(id);
        if (shard) return shard;
        const r = dataset()?.runeData[id];
        return r ? CDRAGON + r.icon.toLowerCase() : "";
    };
    const treeName = (styleId: number) =>
        dataset()?.runePathData[styleId]?.name ?? `Tree ${styleId}`;
    const treeIcon = (styleId: number) => {
        const p = dataset()?.runePathData[styleId];
        return p ? CDRAGON + p.icon.toLowerCase() : "";
    };
    const pickIds = (slots: RuneSlot[]) =>
        page()
            ?.picks.filter((p) => slots.includes(p.slot))
            .map((p) => p.stat.id) ?? [];

    const Icon = (p: { id: number; size: number; tree?: boolean }) => (
        <img
            src={p.tree ? treeIcon(p.id) : runeIcon(p.id)}
            alt={p.tree ? treeName(p.id) : runeName(p.id)}
            title={p.tree ? treeName(p.id) : runeName(p.id)}
            class="shrink-0"
            style={{ width: `${p.size}px`, height: `${p.size}px` }}
        />
    );

    return (
        <div
            class="flex items-center gap-3 rounded-xl bg-white/[0.025] ring-1 ring-inset ring-white/[0.06] px-3 py-2 text-xs text-neutral-300"
            data-testid="rune-preview"
        >
            <span class="text-[11px] font-semibold uppercase tracking-[0.08em] text-neutral-500">
                WPA runes
            </span>
            <span class="text-neutral-200">
                {dataset()?.championData[props.championKey]?.name}
            </span>
            <Show
                when={keystone()}
                fallback={
                    <span class="text-neutral-500">
                        {coachless()?.loggedIn
                            ? "Waiting for Coachless data…"
                            : "Log in to Coachless to see the WPA rune page."}
                    </span>
                }
            >
                {(ks) => (
                    <>
                        <div class="flex items-center gap-1.5">
                            <Icon id={ks().id} size={28} />
                            <span class="font-medium text-neutral-100">
                                {runeName(ks().id)}
                            </span>
                        </div>
                        <Show
                            when={page()}
                            fallback={
                                <>
                                    <Show when={KEYSTONE_STYLE[ks().id]} keyed>
                                        {(styleId) => (
                                            <div class="flex items-center gap-1">
                                                <Icon
                                                    id={styleId}
                                                    size={18}
                                                    tree
                                                />
                                                <span>{treeName(styleId)}</span>
                                            </div>
                                        )}
                                    </Show>
                                    <span class="text-neutral-500">
                                        Full page in Builds after lock-in.
                                    </span>
                                </>
                            }
                        >
                            {(p) => (
                                <>
                                    <div class="flex items-center gap-1">
                                        <Icon
                                            id={p().primaryStyleId}
                                            size={18}
                                            tree
                                        />
                                        <For
                                            each={pickIds([
                                                "primary1",
                                                "primary2",
                                                "primary3",
                                            ])}
                                        >
                                            {(id) => <Icon id={id} size={20} />}
                                        </For>
                                    </div>
                                    <div class="flex items-center gap-1">
                                        <Icon
                                            id={p().subStyleId}
                                            size={18}
                                            tree
                                        />
                                        <For
                                            each={pickIds([
                                                "secondaryA",
                                                "secondaryB",
                                            ])}
                                        >
                                            {(id) => <Icon id={id} size={20} />}
                                        </For>
                                    </div>
                                    <div class="flex items-center gap-0.5">
                                        <For
                                            each={pickIds([
                                                "offense",
                                                "flex",
                                                "defense",
                                            ])}
                                        >
                                            {(id) => <Icon id={id} size={16} />}
                                        </For>
                                    </div>
                                </>
                            )}
                        </Show>
                    </>
                )}
            </Show>
        </div>
    );
};
