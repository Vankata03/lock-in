import { Component, For, JSX, Show, createSignal } from "solid-js";
import { orderSpellsKeepingFlash } from "@lockin/core/src/coachless/apply";
import { mayhemItemSet } from "@lockin/core/src/mayhem/item-set";
import type { MayhemChampion, MayhemRate } from "@lockin/core/src/mayhem/stats";
import { applyItemSet, applySummonerSpells } from "../../../api/apply-build";
import { useDataset } from "../../../contexts/DatasetContext";
import { ClientState, useLolClient } from "../../../contexts/LolClientContext";
import { useUser } from "../../../contexts/UserContext";
import { useInMayhemSelect } from "../../../mayhem/useMayhem";
import { championName } from "../../../utils/i18n";
import { formatPatch } from "../../../utils/strings";
import { cn } from "../../../utils/style";
import { Button } from "../../common/Button";
import { ChampionIcon } from "../../icons/ChampionIcon";
import { TierLabel } from "./MayhemView";

const percent = (v: number) => `${(v * 100).toFixed(1)}%`;

type Status = { ok: boolean; text: string };

/** Spells and items for one champion, with buttons that send them. */
export const MayhemBuild: Component<{
    champion: MayhemChampion;
    patch: string;
    /** The Player holds this champion in champion select. */
    isOwn: boolean;
}> = (props) => {
    const { dataset } = useDataset();
    const { config } = useUser();
    const { champSelectSession, clientState } = useLolClient();
    const inSelect = useInMayhemSelect();
    const [pair, setPair] = createSignal(0);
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
        if (!inSelect()) return "Only in a Mayhem champion select";
        if (!props.isOwn) return "Only for your own champion";
        if (!props.champion.spells[pair()]) return "No spell data";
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
        const ids = orderSpellsKeepingFlash(
            props.champion.spells[pair()]!.ids,
            [me?.spell1Id ?? 0, me?.spell2Id ?? 0],
        );
        void run(`Spells set: ${spellNames(ids)}`, () =>
            applySummonerSpells(ids),
        );
    };
    const onItemSet = () => {
        const set = mayhemItemSet(props.champion, {
            championName: name(),
            patch: formatPatch(props.patch),
        });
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

            <Block title="Summoner spells">
                <div class="flex flex-wrap gap-2">
                    <For each={props.champion.spells}>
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
            <Block
                title="Core items, in order"
                note="Mostly games of the top 5% of players that reached three items, so win rates run high. Compare them with each other only."
            >
                <ul class="space-y-2">
                    <For each={props.champion.cores}>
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
                    <For each={props.champion.boots}>
                        {(b) => (
                            <span class="flex items-center gap-2">
                                <ItemIcon id={b.id} />
                                <Rates rate={b} />
                            </span>
                        )}
                    </For>
                </div>
            </Block>
            <Block
                title="Most bought items"
                note="Held at the end of the game. A high win rate can also mean that winning players could afford the item."
            >
                <div class="flex flex-wrap gap-x-4 gap-y-2">
                    <For each={props.champion.items}>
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

/** Pick rate first: it orders the lists. */
const Rates: Component<{ rate: MayhemRate }> = (props) => (
    <span
        class="tnum text-left text-xs leading-tight text-neutral-400"
        title={`${props.rate.games.toLocaleString()} games, ${props.rate.confidence} confidence`}
    >
        <span class="block text-neutral-200">
            {percent(props.rate.pickRate)} pick
        </span>
        <span class="block">{percent(props.rate.winRate)} win</span>
        <Show when={props.rate.confidence !== "high"}>
            <span class="block text-amber-200/80">
                {props.rate.confidence} confidence
            </span>
        </Show>
    </span>
);
