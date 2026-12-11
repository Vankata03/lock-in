import {
    ChampionBook,
    DdragonChampion,
    championBookFromDdragon,
} from "@draftgap/core/src/ingame/enemy-fit-items";
import {
    DdragonItem,
    ItemBook,
    itemBookFromDdragon,
} from "@draftgap/core/src/ingame/items";

const DDRAGON = "https://ddragon.leagueoflegends.com";

export type InGameStatic = {
    version: string;
    items: ItemBook;
    champions: ChampionBook;
    /** Rune, rune tree and shard names by id. */
    runeNames: Record<number, string>;
};

/** Stat shard names (not in runesReforged.json). */
const SHARD_NAMES: Record<number, string> = {
    5001: "Health Scaling",
    5005: "Attack Speed",
    5007: "Ability Haste",
    5008: "Adaptive Force",
    5010: "Move Speed",
    5011: "Health",
    5013: "Tenacity and Slow Resist",
};

type RuneTreeWire = {
    id: number;
    name: string;
    slots: { runes: { id: number; name: string }[] }[];
};

/** Item, champion and rune data for the live patch. Null when Data Dragon is unreachable. */
export async function fetchInGameStatic(): Promise<InGameStatic | null> {
    try {
        const versions = (await fetch(`${DDRAGON}/api/versions.json`).then(
            (r) => r.json(),
        )) as string[];
        const version = versions[0];
        if (!version) return null;
        const base = `${DDRAGON}/cdn/${version}/data/en_US`;
        const [items, champions, runes] = await Promise.all([
            fetch(`${base}/item.json`).then((r) => r.json()),
            fetch(`${base}/champion.json`).then((r) => r.json()),
            fetch(`${base}/runesReforged.json`)
                .then((r) => r.json())
                .catch(() => []),
        ]);
        const runeNames: Record<number, string> = { ...SHARD_NAMES };
        for (const tree of (runes ?? []) as RuneTreeWire[]) {
            runeNames[tree.id] = tree.name;
            for (const slot of tree.slots ?? [])
                for (const rune of slot.runes ?? [])
                    runeNames[rune.id] = rune.name;
        }
        return {
            version,
            items: itemBookFromDdragon(
                items.data as Record<string, DdragonItem>,
            ),
            champions: championBookFromDdragon(
                champions.data as Record<string, DdragonChampion>,
            ),
            runeNames,
        };
    } catch {
        return null;
    }
}

export const itemIconUrl = (version: string, id: number) =>
    `${DDRAGON}/cdn/${version}/img/item/${id}.png`;
