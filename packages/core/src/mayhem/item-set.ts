import { ITEM_SET_TITLE_PREFIX, type LcuItemSet } from "../coachless/apply";
import { ARAM_MAP_ID } from "../champ-select/queue";
import type { ModeBuild } from "./stats";

export type AbyssMode = "aram" | "mayhem";

export const ABYSS_MODE_LABEL: Record<AbyssMode, string> = {
    aram: "ARAM",
    mayhem: "Mayhem",
};

const UID_GROUP: Record<AbyssMode, string> = { mayhem: "8001", aram: "8002" };

/** One uid per mode, so a set never replaces that of another mode. */
export function abyssItemSetUid(mode: AbyssMode, championId: number) {
    return `0a7e1b00-0000-4000-${UID_GROUP[mode]}-${String(championId).padStart(12, "0")}`;
}

const percent = (v: number) => `${Math.round(v * 100)}%`;

/** Item set for the Howling Abyss shop: core builds, boots, popular items. */
export function abyssItemSet(
    mode: AbyssMode,
    champion: ModeBuild & { championId: number },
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
        title: `${ITEM_SET_TITLE_PREFIX} ${ABYSS_MODE_LABEL[mode]} ${opts.championName}`,
        associatedChampions: [champion.championId],
        associatedMaps: [ARAM_MAP_ID],
        blocks,
        map: "any",
        mode: "any",
        preferredItemSlots: [],
        sortrank: 0,
        startedFrom: "blank",
        type: "custom",
        uid: abyssItemSetUid(mode, champion.championId),
    };
}
