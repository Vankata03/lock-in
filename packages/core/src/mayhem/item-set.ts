import { ITEM_SET_TITLE_PREFIX, type LcuItemSet } from "../coachless/apply";
import { ARAM_MAP_ID } from "../champ-select/queue";
import type { MayhemChampion } from "./stats";

/** Not the Summoner's Rift uid, so saving one never replaces the other. */
export function mayhemItemSetUid(championId: number) {
    return `0a7e1b00-0000-4000-8001-${String(championId).padStart(12, "0")}`;
}

const percent = (v: number) => `${Math.round(v * 100)}%`;

/** Item set for the Howling Abyss shop: core builds, boots, popular items. */
export function mayhemItemSet(
    champion: MayhemChampion,
    opts: { championName: string; patch: string },
): LcuItemSet {
    const block = (type: string, ids: number[]) => ({
        type,
        items: ids.map((id) => ({ id: String(id), count: 1 })),
    });
    const inCores = new Set(champion.cores.flatMap((c) => c.items));
    const blocks = [
        ...champion.cores.map((core, i) =>
            block(
                i === 0
                    ? `Core · patch ${opts.patch}`
                    : `Core ${i + 1} · ${percent(core.pickRate)} pick`,
                core.items,
            ),
        ),
        block(
            "Boots",
            champion.boots.map((b) => b.id),
        ),
        block(
            "Other popular items",
            champion.items.map((i) => i.id).filter((id) => !inCores.has(id)),
        ),
    ].filter((b) => b.items.length > 0);
    return {
        title: `${ITEM_SET_TITLE_PREFIX} Mayhem ${opts.championName}`,
        associatedChampions: [champion.championId],
        associatedMaps: [ARAM_MAP_ID],
        blocks,
        map: "any",
        mode: "any",
        preferredItemSlots: [],
        sortrank: 0,
        startedFrom: "blank",
        type: "custom",
        uid: mayhemItemSetUid(champion.championId),
    };
}
