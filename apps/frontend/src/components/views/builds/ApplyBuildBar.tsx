import {
    Component,
    Show,
    createEffect,
    createRoot,
    createSignal,
} from "solid-js";
import { BuildWpa } from "@lockin/core/src/coachless/wpa";
import { Role } from "@lockin/core/src/models/Role";
import {
    PathPick,
    PathStage,
    type Excludes,
    buildItemSet,
    chooseSummonerSpells,
    itemPathIds,
} from "@lockin/core/src/coachless/apply";
import type { SkipsItem } from "@lockin/core/src/coachless/item-fit";
import { useLolClient } from "../../../contexts/LolClientContext";
import { useDataset } from "../../../contexts/DatasetContext";
import {
    applyItemSet,
    applyRunePage,
    applySummonerSpells,
} from "../../../api/apply-build";
import { RunePageAdvice } from "@lockin/core/src/coachless/runes";
import { ClientState } from "../../../contexts/LolClientContext";
import { publishOwnBuildAdvice } from "../../../api/lockin-snapshot";
import { cn } from "../../../utils/style";
import { STORAGE_KEYS } from "../../../utils/storage-keys";
import { saveSetting } from "../../../utils/saved-settings";

const KEEP_FLASH_KEY = STORAGE_KEYS.keepFlash;

function readKeepFlash() {
    try {
        return localStorage.getItem(KEEP_FLASH_KEY) !== "false";
    } catch {
        return true;
    }
}

/** Keep Flash preference, shared by the build summary and the apply buttons. Remembered per machine. */
const keepFlashState = createRoot(() => {
    const [keepFlash, setSignal] = createSignal(readKeepFlash());
    const setKeepFlash = (v: boolean) => {
        setSignal(v);
        saveSetting(KEEP_FLASH_KEY, String(v));
    };
    return { keepFlash, setKeepFlash };
});
export const keepFlash = keepFlashState.keepFlash;
export const setKeepFlash = keepFlashState.setKeepFlash;

type Status = { tone: "ok" | "error" | "info"; text: string } | undefined;

/**
 * One-click apply of WPA picks to the League client: summoner spells (champion
 * select only, for the player's own champion) and an item set. Never automatic.
 */
export const ApplyBuildBar: Component<{
    data: BuildWpa;
    championKey: string;
    role: Role;
    /** True when the viewed champion is the player's own pick. */
    isOwnPick: boolean;
    /** Undefined while the rune page is loading or unavailable. */
    runePage?: RunePageAdvice;
    /** Recommended item path, one pick per stage. */
    itemPath: Partial<Record<PathStage, PathPick>>;
    /** Summoner spells that do not suit the enemy team, see `spellFits`. */
    skipSpells?: ReadonlySet<number>;
    /** Items the shop refuses together, kept out of the item set's swaps. */
    excludes?: Excludes;
    /** Items that do not suit the draft, also kept out of the swaps. */
    skipItems?: SkipsItem;
    /** Enemy Fit and Item Fit labels for an item, written into the item set's titles. */
    itemBadges?: (id: number) => readonly string[];
}> = (props) => {
    const { clientState, champSelectSession } = useLolClient();
    const { dataset } = useDataset();
    const [status, setStatus] = createSignal<Status>();
    const [busy, setBusy] = createSignal(false);

    const inChampSelect = () => clientState() === ClientState.InChampSelect;
    const clientConnected = () =>
        clientState() === ClientState.InChampSelect ||
        clientState() === ClientState.MainMenu;

    const currentSpells = (): [number, number] => {
        const s = champSelectSession;
        const me = s.myTeam.find((p) => p.cellId === s.localPlayerCellId);
        return [me?.spell1Id ?? 0, me?.spell2Id ?? 0];
    };

    const spells = () =>
        chooseSummonerSpells(props.data.summonerSpells, {
            role: props.role,
            keepFlash: keepFlash(),
            current: currentSpells(),
            skip: props.skipSpells,
        });

    // Hand the advice shown for the Player's own champion to the lock-in
    // snapshot. Nothing is applied here.
    createEffect(() => {
        if (!props.isOwnPick) return;
        publishOwnBuildAdvice({
            championKey: props.championKey,
            role: props.role,
            buildWpa: props.data,
            runePage: props.runePage,
            spells: spells(),
            itemPath: itemPathIds(props.itemPath),
        });
    });

    const spellName = (id: number) =>
        dataset()?.summonerSpellData[id]?.name ?? `Spell ${id}`;
    const championName = () =>
        dataset()?.championData[props.championKey]?.name ?? props.championKey;

    const run = async (label: string, fn: () => Promise<void>) => {
        setBusy(true);
        setStatus(undefined);
        try {
            await fn();
            setStatus({ tone: "ok", text: label });
        } catch (e) {
            setStatus({ tone: "error", text: String(e) });
        } finally {
            setBusy(false);
        }
    };

    const onApplySpells = () => {
        const pair = spells();
        if (!pair) return;
        void run(
            `Spells set: ${spellName(pair[0])} + ${spellName(pair[1])}`,
            () => applySummonerSpells(pair),
        );
    };

    const onApplyItemSet = () => {
        const name = championName();
        const set = buildItemSet(
            {
                path: props.itemPath,
                items: props.data.items,
                badges: props.itemBadges,
                excludes: props.excludes,
                skips: props.skipItems,
            },
            {
                championId: Number(props.championKey),
                championName: name,
                patchLabel: props.data.patch.label,
            },
        );
        void run(
            `Item set "${set.title}" saved. Find it in the in-game shop.`,
            () => applyItemSet(set),
        );
    };

    const onApplyRunes = () => {
        const page = props.runePage;
        if (!page) return;
        const name = championName();
        void run(`Rune page "Lock-In ${name}" set as current.`, () =>
            applyRunePage(page, name),
        );
    };

    const spellsDisabledReason = () => {
        if (!inChampSelect()) return "Only in champion select";
        if (!props.isOwnPick) return "Only for your own champion";
        if (!spells()) return "Not enough reliable spell data";
        return undefined;
    };

    const runesDisabledReason = () => {
        if (!clientConnected()) return "League client not running";
        if (!props.runePage) return "Rune page is loading or incomplete";
        return undefined;
    };

    /** One line under the buttons: the last result, else why buttons are off. */
    const hint = () => {
        if (busy())
            return {
                tone: "info" as const,
                text: "Sending to the League client…",
            };
        const s = status();
        if (s) return s;
        if (!clientConnected())
            return {
                tone: "info" as const,
                text: "Open the League client to send this build to it.",
            };
        if (!inChampSelect())
            return {
                tone: "info" as const,
                text: "Runes and the item set can be sent now. Spells can be set once champion select starts.",
            };
        if (!props.isOwnPick)
            return {
                tone: "info" as const,
                text: "This is not your champion, so spells stay as they are.",
            };
        return undefined;
    };

    return (
        <div class="flex flex-col gap-2 font-body text-sm" data-apply-bar>
            <div class="flex flex-wrap items-center gap-2">
                <button
                    class={cn(buttonClass, primaryClass)}
                    disabled={busy() || runesDisabledReason() !== undefined}
                    title={
                        runesDisabledReason() ??
                        'Updates your "Lock-In" rune page (or creates it in a free slot) and makes it current'
                    }
                    onClick={onApplyRunes}
                >
                    Apply runes
                </button>
                <button
                    class={buttonClass}
                    disabled={busy() || spellsDisabledReason() !== undefined}
                    title={
                        spellsDisabledReason() ??
                        `${spellName(spells()![0])} + ${spellName(spells()![1])}`
                    }
                    onClick={onApplySpells}
                >
                    Apply spells
                </button>
                <button
                    class={buttonClass}
                    disabled={busy() || !clientConnected()}
                    title={
                        clientConnected()
                            ? "Saves a WPA item set for this champion in the client"
                            : "League client not running"
                    }
                    onClick={onApplyItemSet}
                >
                    Save item set
                </button>
                <label class="ml-1 flex items-center gap-2 text-neutral-400 hover:text-neutral-200 cursor-pointer">
                    <input
                        type="checkbox"
                        class="accent-amber-300 w-3.5 h-3.5"
                        checked={keepFlash()}
                        onChange={(e) => setKeepFlash(e.currentTarget.checked)}
                    />
                    Always keep Flash
                </label>
            </div>
            <Show when={hint()}>
                <p
                    class={cn(
                        "text-xs",
                        hint()!.tone === "ok"
                            ? "text-emerald-400"
                            : hint()!.tone === "error"
                              ? "text-rose-400"
                              : "text-neutral-500",
                    )}
                    role="status"
                >
                    {hint()!.tone === "ok" ? "✓ " : ""}
                    {hint()!.text}
                </p>
            </Show>
        </div>
    );
};

const buttonClass =
    "rounded-full bg-white/[0.1] px-4 py-1.5 font-medium text-neutral-100 transition-colors hover:bg-white/[0.17] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-neutral-800";

const primaryClass =
    "border-amber-300 bg-amber-300 text-neutral-950 hover:bg-amber-200 disabled:border-neutral-700 disabled:bg-neutral-800 disabled:text-neutral-300 disabled:hover:bg-neutral-800";
