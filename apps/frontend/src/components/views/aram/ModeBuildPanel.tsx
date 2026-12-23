import { Component, For, JSX, Show, createSignal } from "solid-js";
import { orderSpellsKeepingFlash } from "@lockin/core/src/coachless/apply";
import type { AramRunes } from "@lockin/core/src/aram/stats";
import {
    ABYSS_MODE_LABEL,
    abyssItemSet,
    type AbyssMode,
} from "@lockin/core/src/mayhem/item-set";
import type { ModeBuild, RankedChampion } from "@lockin/core/src/mayhem/stats";
import {
    applyItemSet,
    applyRunePage,
    applySummonerSpells,
} from "../../../api/apply-build";
import { useDataset } from "../../../contexts/DatasetContext";
import { ClientState, useLolClient } from "../../../contexts/LolClientContext";
import { useUser } from "../../../contexts/UserContext";
import { useAbyssSelect } from "../../../aram/useAram";
import { championName } from "../../../utils/i18n";
import { formatPatch } from "../../../utils/strings";
import { cn } from "../../../utils/style";
import { Button } from "../../common/Button";
import { ChampionIcon } from "../../icons/ChampionIcon";
import { Rates } from "./Rates";
import { RunePages } from "./RunePages";
import { TierLabel } from "./TierLabel";

const percent = (v: number) => `${(v * 100).toFixed(1)}%`;

type Status = { ok: boolean; text: string };

/** Runes, spells and items for one champion, with buttons that send them. */
export const ModeBuildPanel: Component<{
    mode: AbyssMode;
    champion: RankedChampion;
    build: ModeBuild;
    /** Empty in Mayhem, where runes are off. */
    runes?: AramRunes[];
    /** The patch the build comes from. */
    patch: string;
    /** Shown above the build. */
    note?: string;
    coreNote?: string;
    itemNote: string;
    /** The Player holds this champion in champion select. */
    isOwn: boolean;
}> = (props) => {
    const { dataset } = useDataset();
    const { config } = useUser();
    const { champSelectSession, clientState } = useLolClient();
    const selectMode = useAbyssSelect();
    const [pair, setPair] = createSignal(0);
    const [page, setPage] = createSignal(0);
    const [busy, setBusy] = createSignal(false);
    const [status, setStatus] = createSignal<Status>();

    const cdn = () =>
        `https://ddragon.leagueoflegends.com/cdn/${dataset()!.version}/img`;
    const data = () =>
        dataset()?.championData[String(props.champion.championId)];
    const name = () =>
        data()
            ? championName(data()!, config)
            : `Champion ${props.champion.championId}`;
    const spell = (id: number) => dataset()?.summonerSpellData[id];
    const spellNames = (ids: readonly number[]) =>
        ids.map((id) => spell(id)?.name ?? `Spell ${id}`).join(" + ");
    const itemName = (id: number) =>
        dataset()?.itemData[id]?.name ?? `Item ${id}`;

    const connected = () =>
        clientState() === ClientState.InChampSelect ||
        clientState() === ClientState.MainMenu;
    const spellsOff = () => {
        if (selectMode() !== props.mode)
            return `Only in ${props.mode === "aram" ? "an ARAM" : "a Mayhem"} champion select`;
        if (!props.isOwn) return "Only for your own champion";
        if (!props.build.spells[pair()]) return "No spell data";
        return undefined;
    };

    const run = async (done: string, send: () => Promise<void>) => {
        setBusy(true);
        setStatus(undefined);
        try {
            await send();
            setStatus({ ok: true, text: done });
        } catch (e) {
            setStatus({ ok: false, text: String(e) });
        } finally {
            setBusy(false);
        }
    };
    const onSpells = () => {
        const me = champSelectSession.myTeam.find(
            (p) => p.cellId === champSelectSession.localPlayerCellId,
        );
        const ids = orderSpellsKeepingFlash(props.build.spells[pair()]!.ids, [
            me?.spell1Id ?? 0,
            me?.spell2Id ?? 0,
        ]);
        void run(`Spells set: ${spellNames(ids)}`, () =>
            applySummonerSpells(ids),
        );
    };
    const onRunes = () => {
        const runes = props.runes![page()]!;
        const title = `${ABYSS_MODE_LABEL[props.mode]} ${name()}`;
        void run("Rune page applied.", () =>
            applyRunePage(
                {
                    primaryStyleId: runes.primaryStyleId,
                    subStyleId: runes.subStyleId,
                    picks: runes.perkIds.map((id) => ({ stat: { id } })),
                    missing: [],
                },
                title,
            ),
        );
    };
    const onItemSet = () => {
        const set = abyssItemSet(
            props.mode,
            { ...props.build, championId: props.champion.championId },
            { championName: name(), patch: formatPatch(props.patch) },
        );
        void run(
            `Item set "${set.title}" saved. Find it in the in-game shop.`,
            () => applyItemSet(set),
        );
    };

    const ItemIcon = (p: { id: number; size?: string }) => (
        <img
            src={`${cdn()}/item/${p.id}.png`}
            alt={itemName(p.id)}
            title={itemName(p.id)}
            loading="lazy"
            class={cn("h-9 w-9 rounded-sm", p.size)}
        />
    );

    return (
        <>
            <div class="flex flex-wrap items-center gap-3">
                <Show when={data()}>
                    <ChampionIcon
                        championKey={String(props.champion.championId)}
                        size={44}
                    />
                </Show>
                <div class="min-w-0 flex-1">
                    <h3 class="display truncate text-xl text-neutral-50">
                        {name()}
                    </h3>
                    <p class="tnum text-sm text-neutral-400">
                        <TierLabel tier={props.champion.tier} /> tier,{" "}
                        {percent(props.champion.winRate)} win rate, #
                        {props.champion.rank}
                    </p>
                </div>
                <div class="flex flex-wrap gap-2">
                    <Show when={props.runes?.length}>
                        <Button
                            disabled={busy() || !connected()}
                            title={
                                connected()
                                    ? undefined
                                    : "League client not running"
                            }
                            onClick={onRunes}
                        >
                            Apply runes
                        </Button>
                    </Show>
                    <Button
                        disabled={busy() || spellsOff() !== undefined}
                        title={spellsOff()}
                        onClick={onSpells}
                    >
                        Apply spells
                    </Button>
                    <Button
                        variant="secondary"
                        disabled={busy() || !connected()}
                        title={
                            connected()
                                ? undefined
                                : "League client not running"
                        }
                        onClick={onItemSet}
                    >
                        Save item set
                    </Button>
                </div>
            </div>
            <Show when={status()}>
                {(s) => (
                    <p
                        role="status"
                        class={cn(
                            "mt-2 text-sm",
                            s().ok ? "text-emerald-400" : "text-rose-400",
                        )}
                    >
                        {s().text}
                    </p>
                )}
            </Show>

            <Show when={props.note}>
                <p class="mt-3 text-sm text-neutral-400">{props.note}</p>
            </Show>
            <Show when={props.runes?.length}>
                <Block title="Runes">
                    <RunePages
                        pages={props.runes!}
                        selected={page()}
                        onSelect={setPage}
                    />
                </Block>
            </Show>
            <Block title="Summoner spells">
                <div class="flex flex-wrap gap-2">
                    <For each={props.build.spells}>
                        {(s, i) => (
                            <button
                                class={cn(
                                    "flex items-center gap-2 rounded-md border border-line p-1.5 pr-2.5 hover:border-line-strong",
                                    pair() === i() &&
                                        "border-amber-300/60 hover:border-amber-300/60",
                                )}
                                aria-pressed={pair() === i()}
                                aria-label={spellNames(s.ids)}
                                title={spellNames(s.ids)}
                                onClick={() => setPair(i())}
                            >
                                <For each={s.ids}>
                                    {(id) => (
                                        <Show when={spell(id)}>
                                            <img
                                                src={`${cdn()}/spell/${spell(id)!.id}.png`}
                                                alt=""
                                                class="h-8 w-8 rounded-sm"
                                            />
                                        </Show>
                                    )}
                                </For>
                                <Rates rate={s} />
                            </button>
                        )}
                    </For>
                </div>
            </Block>
            <Block title="Core items, in order" note={props.coreNote}>
                <ul class="space-y-2">
                    <For each={props.build.cores}>
                        {(core) => (
                            <li class="flex items-center gap-3">
                                <span class="flex gap-1">
                                    <For each={core.items}>
                                        {(id) => <ItemIcon id={id} />}
                                    </For>
                                </span>
                                <Rates rate={core} />
                            </li>
                        )}
                    </For>
                </ul>
            </Block>
            <Block title="Boots">
                <div class="flex flex-wrap gap-4">
                    <For each={props.build.boots}>
                        {(b) => (
                            <span class="flex items-center gap-2">
                                <ItemIcon id={b.id} />
                                <Rates rate={b} />
                            </span>
                        )}
                    </For>
                </div>
            </Block>
            <Block title="Most bought items" note={props.itemNote}>
                <div class="flex flex-wrap gap-x-4 gap-y-2">
                    <For each={props.build.items}>
                        {(item) => (
                            <span class="flex items-center gap-2">
                                <ItemIcon id={item.id} />
                                <Rates rate={item} />
                            </span>
                        )}
                    </For>
                </div>
            </Block>
        </>
    );
};

const Block: Component<{
    title: string;
    note?: string;
    children: JSX.Element;
}> = (props) => (
    <div class="mt-4">
        <h4 class="mb-1.5 text-sm font-semibold text-neutral-200">
            {props.title}
        </h4>
        {props.children}
        <Show when={props.note}>
            <p class="mt-1.5 text-xs text-neutral-500">{props.note}</p>
        </Show>
    </div>
);
