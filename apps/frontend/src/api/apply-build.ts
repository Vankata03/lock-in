import { LcuItemSet, mergeItemSets } from "@draftgap/core/src/coachless/apply";
import {
    RUNE_PAGE_PREFIX,
    RunePageAdvice,
    lcuRunePage,
} from "@draftgap/core/src/coachless/runes";
import { getCurrentSummoner, lcuRequest } from "./lcu-api";

/** Sets the player's summoner spells in the current champion select. */
export async function applySummonerSpells(spells: [number, number]) {
    await lcuRequest("PATCH", "lol-champ-select/v1/session/my-selection", {
        spell1Id: spells[0],
        spell2Id: spells[1],
    });
}

type ItemSetsDocument = {
    accountId: number;
    itemSets: LcuItemSet[];
    timestamp: number;
};

/** Adds or replaces this app's item set for the champion; the player's own sets are kept. */
export async function applyItemSet(set: LcuItemSet) {
    const summoner = await getCurrentSummoner();
    if (!summoner) throw new Error("League client not found");
    const path = `lol-item-sets/v1/item-sets/${summoner.summonerId}/sets`;
    const doc = await lcuRequest<ItemSetsDocument>("GET", path);
    await lcuRequest("PUT", path, {
        ...doc,
        itemSets: mergeItemSets(doc?.itemSets ?? [], set),
        timestamp: Date.now(),
    });
}

type LcuRunePage = {
    id: number;
    name: string;
    isDeletable: boolean;
    current: boolean;
};

/**
 * Writes the rune page and makes it the current one. The app keeps a single
 * page whose name starts with "WPA Helper" and replaces it each time; the
 * player's other pages are never touched.
 */
export async function applyRunePage(
    advice: RunePageAdvice,
    championName: string,
) {
    const pages =
        (await lcuRequest<LcuRunePage[]>("GET", "lol-perks/v1/pages")) ?? [];
    const ours = pages.find(
        (p) => p.isDeletable && p.name.startsWith(RUNE_PAGE_PREFIX),
    );
    if (ours) {
        await lcuRequest("DELETE", `lol-perks/v1/pages/${ours.id}`);
    }
    try {
        await lcuRequest(
            "POST",
            "lol-perks/v1/pages",
            lcuRunePage(advice, championName),
        );
    } catch (e) {
        if (!ours) {
            throw new Error(
                `No free rune page slot. Rename one of your pages to start with "${RUNE_PAGE_PREFIX}" and the app will reuse it. (${String(e)})`,
            );
        }
        throw e;
    }
}
