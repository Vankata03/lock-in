import { Component, For, Show } from "solid-js";
import type { AramRunes } from "@lockin/core/src/aram/stats";
import { SHARD_NAMES, shardIconUrl } from "@lockin/core/src/coachless/runes";
import { useDataset } from "../../../contexts/DatasetContext";
import { cn } from "../../../utils/style";
import { Rates } from "./Rates";

const CDRAGON =
    "https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/";

/** Complete rune pages to choose from; the pressed one is applied. */
export const RunePages: Component<{
    pages: AramRunes[];
    selected: number;
    onSelect: (index: number) => void;
}> = (props) => {
    const { dataset } = useDataset();
    const name = (id: number) =>
        SHARD_NAMES[id] ?? dataset()?.runeData[id]?.name ?? `Rune ${id}`;
    const icon = (id: number) => {
        const shard = shardIconUrl(id);
        if (shard) return shard;
        const rune = dataset()?.runeData[id];
        return rune ? CDRAGON + rune.icon.toLowerCase() : undefined;
    };
    const Icon = (p: { id: number; class: string }) => (
        <Show when={icon(p.id)}>
            <img src={icon(p.id)} alt="" title={name(p.id)} class={p.class} />
        </Show>
    );
    return (
        <div class="flex flex-col gap-2">
            <For each={props.pages}>
                {(page, i) => (
                    <button
                        class={cn(
                            "flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-line p-1.5 pr-2.5 hover:border-line-strong",
                            props.selected === i() &&
                                "border-amber-300/60 hover:border-amber-300/60",
                        )}
                        aria-pressed={props.selected === i()}
                        aria-label={`Rune page: ${page.perkIds.map(name).join(", ")}`}
                        onClick={() => props.onSelect(i())}
                    >
                        <Icon id={page.perkIds[0]!} class="h-9 w-9" />
                        <span class="flex items-center gap-1">
                            <For each={page.perkIds.slice(1, 4)}>
                                {(id) => <Icon id={id} class="h-6 w-6" />}
                            </For>
                        </span>
                        <span class="flex items-center gap-1">
                            <For each={page.perkIds.slice(4, 6)}>
                                {(id) => <Icon id={id} class="h-6 w-6" />}
                            </For>
                        </span>
                        <span class="flex items-center gap-0.5">
                            <For each={page.perkIds.slice(6)}>
                                {(id) => <Icon id={id} class="h-4 w-4" />}
                            </For>
                        </span>
                        <Rates rate={page} />
                    </button>
                )}
            </For>
        </div>
    );
};
