import type {
    DdragonChampionDetailFile,
    DdragonChampionFile,
    DdragonItemFile,
    DdragonRuneTree,
} from "@draftgap/core/src/patch/diff";

const DDRAGON = "https://ddragon.leagueoflegends.com";

// One request per URL per session; versioned files never change.
const cache = new Map<string, Promise<unknown>>();

function getJson<T>(url: string): Promise<T> {
    let p = cache.get(url);
    if (!p) {
        p = fetch(url).then((r) => {
            if (!r.ok) throw new Error(`Data Dragon ${r.status} for ${url}`);
            return r.json();
        });
        // A failed request may be retried later.
        p.catch(() => cache.delete(url));
        cache.set(url, p);
    }
    return p as Promise<T>;
}

/** Newest first, e.g. ["16.24.1", "16.23.1", ...]. Not cached: it changes on patch day. */
export async function fetchDdragonVersions(): Promise<string[]> {
    const r = await fetch(`${DDRAGON}/api/versions.json`);
    if (!r.ok) throw new Error(`Data Dragon ${r.status} for versions.json`);
    return (await r.json()) as string[];
}

const data = (version: string, file: string) =>
    `${DDRAGON}/cdn/${version}/data/en_US/${file}`;

export const fetchItems = (version: string) =>
    getJson<DdragonItemFile>(data(version, "item.json"));

export const fetchRunes = (version: string) =>
    getJson<DdragonRuneTree[]>(data(version, "runesReforged.json"));

export const fetchChampions = (version: string) =>
    getJson<DdragonChampionFile>(data(version, "champion.json"));

/** `id` is the Data Dragon id, e.g. "MissFortune". */
export const fetchChampionDetail = (version: string, id: string) =>
    getJson<DdragonChampionDetailFile>(data(version, `champion/${id}.json`));
