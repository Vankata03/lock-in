import {
    Component,
    For,
    Show,
    createEffect,
    createResource,
    createSignal,
    onCleanup,
} from "solid-js";
import { classifyQueue } from "@lockin/core/src/champ-select/queue";
import {
    AUGMENT_CARDS,
    offeredAugments,
    type OfferedAugment,
} from "@lockin/core/src/mayhem/augments";
import type { Tier } from "@lockin/core/src/mayhem/stats";
import { getGameflowSession } from "../api/lcu-api";
import { loadMayhemAugments, readAugmentTitles } from "../api/mayhem-api";

/** Pause between two reads of the screen: without and with cards open. */
const IDLE_MS = 1000;
const OPEN_MS = 400;
/** The cards count as closed after this many reads without them. */
const MISSES_TO_CLOSE = 2;

const QUEUE_ATTEMPTS = 6;
const QUEUE_RETRY_MS = 5000;

const TIER_COLOR: Record<Tier, string> = {
    S: "#ffcf5c",
    A: "#2fd5c5",
    B: "#4ea6ff",
    C: "#b3bac6",
    D: "#ff6b6b",
};

/** Retries while the client does not answer yet. */
async function isMayhemGame() {
    for (let attempt = 0; attempt < QUEUE_ATTEMPTS; attempt++) {
        if (attempt > 0)
            await new Promise((r) => setTimeout(r, QUEUE_RETRY_MS));
        const data = (await getGameflowSession().catch(() => null))?.gameData;
        if (!data?.queue) continue;
        return (
            classifyQueue(data.queue.id, data.queue.mapId, !!data.isCustomGame)
                .kind === "mayhem"
        );
    }
    return false;
}

type Props = {
    /** The game has focus and the setting is on. */
    active: boolean;
    championId: string | undefined;
};

/**
 * A tier on each augment on offer in ARAM: Mayhem. Reads the screen only in
 * that mode and only while `active`. An augment it does not recognize, or
 * that has too few games on this champion, gets no tier.
 */
export const AugmentTiers: Component<Props> = (props) => {
    // The overlay window lives for one game, so both are loaded once.
    const [isMayhem] = createResource(isMayhemGame);
    const [data] = createResource(
        () => isMayhem() || undefined,
        () =>
            loadMayhemAugments().catch((e) => {
                console.error("Mayhem augments", e);
                return null;
            }),
    );
    const [offered, setOffered] = createSignal<OfferedAugment[]>([]);

    createEffect(() => {
        const names = data()?.names;
        if (!props.active || !names) return;
        let timer: number | undefined;
        let stopped = false;
        let misses = 0;
        const read = async () => {
            const words = await readAugmentTitles().catch((e) => {
                console.error("mayhem_read_titles", e);
                return null;
            });
            if (stopped) return;
            const found = words ? offeredAugments(words, names) : [];
            misses = found.length > 0 ? 0 : misses + 1;
            if (found.length > 0 || misses >= MISSES_TO_CLOSE)
                setOffered(found);
            timer = window.setTimeout(
                read,
                offered().length > 0 ? OPEN_MS : IDLE_MS,
            );
        };
        void read();
        onCleanup(() => {
            stopped = true;
            window.clearTimeout(timer);
            setOffered([]);
        });
    });

    const tierOf = (id: string) =>
        props.championId ? data()?.tiers[props.championId]?.[id] : undefined;

    return (
        <For each={offered()}>
            {(augment) => (
                <Show when={tierOf(augment.id)}>
                    {(tier) => (
                        <div
                            class="absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-[1.6vh] font-extrabold leading-none shadow-[0_4px_16px_rgba(0,0,0,0.6)]"
                            style={{
                                left: `calc(50% + ${augment.x * 100}vh)`,
                                // On the card's top edge, clear of the titles
                                // that are read from the screen.
                                top: `${AUGMENT_CARDS.top * 100}vh`,
                                width: "6vh",
                                height: "5vh",
                                "font-size": "3.6vh",
                                color: TIER_COLOR[tier()],
                                background: "linear-gradient(#2a3442, #141b25)",
                                border: `0.25vh solid ${TIER_COLOR[tier()]}`,
                            }}
                        >
                            {tier()}
                        </div>
                    )}
                </Show>
            )}
        </For>
    );
};
