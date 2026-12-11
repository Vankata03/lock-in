/*
 * Patch-Changed diff between two Data Dragon versions. Pure: callers pass the
 * parsed JSON files. Anything whose numbers or text changed is Patch-Changed;
 * items, runes and champions that are new in the later version are skipped,
 * since the older data has no WPA for them anyway.
 */

export type DdragonItem = {
    gold?: { total?: number };
    stats?: Record<string, number>;
    description?: string;
};

/** `item.json` */
export type DdragonItemFile = { data: Record<string, DdragonItem> };

export type DdragonRune = { id: number; longDesc?: string };

/** `runesReforged.json` */
export type DdragonRuneTree = {
    id: number;
    slots: { runes: DdragonRune[] }[];
};

export type DdragonChampionSummary = {
    id: string;
    key: string;
    stats?: Record<string, number>;
};

/** `champion.json` */
export type DdragonChampionFile = {
    data: Record<string, DdragonChampionSummary>;
};

export type DdragonSpell = {
    id?: string;
    cooldown?: number[];
    cost?: number[];
    effect?: (number[] | null)[];
    tooltip?: string;
};

/** `champion/{id}.json` */
export type DdragonChampionDetailFile = {
    data: Record<string, { key: string; spells?: DdragonSpell[] }>;
};

/** JSON with sorted keys, so key order never counts as a change. */
function stable(value: unknown): string {
    if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
    if (value && typeof value === "object") {
        const obj = value as Record<string, unknown>;
        return `{${Object.keys(obj)
            .sort()
            .map((k) => `${JSON.stringify(k)}:${stable(obj[k])}`)
            .join(",")}}`;
    }
    return JSON.stringify(value ?? null);
}

/** Whitespace differences in descriptions are not changes. */
function text(value: string | undefined) {
    return (value ?? "").replace(/\s+/g, " ").trim();
}

/** Item ids whose total gold, stats or description changed. */
export function diffItems(
    from: DdragonItemFile,
    to: DdragonItemFile,
): number[] {
    const changed: number[] = [];
    for (const [id, after] of Object.entries(to.data)) {
        const before = from.data[id];
        if (!before) continue;
        if (
            before.gold?.total !== after.gold?.total ||
            stable(before.stats ?? {}) !== stable(after.stats ?? {}) ||
            text(before.description) !== text(after.description)
        ) {
            changed.push(Number(id));
        }
    }
    return changed.sort((a, b) => a - b);
}

function runeTexts(trees: DdragonRuneTree[]) {
    const out = new Map<number, string>();
    for (const tree of trees) {
        for (const slot of tree.slots) {
            for (const rune of slot.runes)
                out.set(rune.id, text(rune.longDesc));
        }
    }
    return out;
}

/** Rune ids whose long description (which holds every number) changed. */
export function diffRunes(
    from: DdragonRuneTree[],
    to: DdragonRuneTree[],
): number[] {
    const before = runeTexts(from);
    const changed: number[] = [];
    for (const [id, desc] of runeTexts(to)) {
        const old = before.get(id);
        if (old !== undefined && old !== desc) changed.push(id);
    }
    return changed.sort((a, b) => a - b);
}

/** Champion keys ("22") whose base stats changed. */
export function diffChampionStats(
    from: DdragonChampionFile,
    to: DdragonChampionFile,
): string[] {
    const beforeByKey = new Map(
        Object.values(from.data).map((c) => [c.key, c] as const),
    );
    const changed: string[] = [];
    for (const after of Object.values(to.data)) {
        const before = beforeByKey.get(after.key);
        if (!before) continue;
        if (stable(before.stats ?? {}) !== stable(after.stats ?? {}))
            changed.push(after.key);
    }
    return changed.sort((a, b) => Number(a) - Number(b));
}

function spellSignature(spell: DdragonSpell) {
    return stable({
        cooldown: spell.cooldown ?? [],
        cost: spell.cost ?? [],
        effect: spell.effect ?? [],
        tooltip: text(spell.tooltip),
    });
}

function onlyChampion(file: DdragonChampionDetailFile) {
    return Object.values(file.data)[0];
}

/** True when any ability's cooldown, cost, effect values or tooltip changed. */
export function championSpellsChanged(
    from: DdragonChampionDetailFile,
    to: DdragonChampionDetailFile,
): boolean {
    const before = onlyChampion(from)?.spells ?? [];
    const after = onlyChampion(to)?.spells ?? [];
    if (before.length !== after.length) return true;
    return before.some(
        (s, i) => spellSignature(s) !== spellSignature(after[i]!),
    );
}

/** Champion key ("22") → Data Dragon id ("Ashe"), for `champion/{id}.json`. */
export function championIdsByKey(
    file: DdragonChampionFile,
): Record<string, string> {
    const out: Record<string, string> = {};
    for (const c of Object.values(file.data)) out[c.key] = c.id;
    return out;
}

/**
 * Patch-Changed sets between two Data Dragon versions. Stored as plain
 * arrays so it survives JSON and IndexedDB.
 */
export type PatchDiff = {
    from: string;
    to: string;
    items: number[];
    runes: number[];
    /** Base stats changed, plus ability changes for `spellsChecked`. */
    champions: string[];
    /** Champion keys whose abilities were compared (fetched lazily). */
    spellsChecked: string[];
};

export function buildPatchDiff(input: {
    from: string;
    to: string;
    items: [DdragonItemFile, DdragonItemFile];
    runes: [DdragonRuneTree[], DdragonRuneTree[]];
    champions: [DdragonChampionFile, DdragonChampionFile];
}): PatchDiff {
    return {
        from: input.from,
        to: input.to,
        items: diffItems(...input.items),
        runes: diffRunes(...input.runes),
        champions: diffChampionStats(...input.champions),
        spellsChecked: [],
    };
}

/** Adds the result of one champion's ability comparison. */
export function withSpellCheck(
    diff: PatchDiff,
    championKey: string,
    changed: boolean,
): PatchDiff {
    if (diff.spellsChecked.includes(championKey)) return diff;
    return {
        ...diff,
        spellsChecked: [...diff.spellsChecked, championKey],
        champions:
            changed && !diff.champions.includes(championKey)
                ? [...diff.champions, championKey]
                : diff.champions,
    };
}

/** Champions in `wanted` whose abilities have not been compared yet. */
export function championsToSpellCheck(
    diff: PatchDiff,
    wanted: Iterable<string>,
): string[] {
    const done = new Set(diff.spellsChecked);
    return [...new Set(wanted)].filter((k) => k && !done.has(k));
}

/** Storage key for a cached diff, e.g. `patch-diff/16.23.1-16.24.1`. */
export function patchDiffKey(from: string, to: string) {
    return `patch-diff/${from}-${to}`;
}
