import { LcuItemSet, mergeItemSets } from "@draftgap/core/src/coachless/apply";
import {
    NO_RUNE_PAGE_SLOT_MESSAGE,
    RunePageAdvice,
    decideRunePageWrite,
    lcuRunePage,
    lcuRunePageUpdate,
} from "@draftgap/core/src/coachless/runes";
import {
    getCurrentSummoner,
    getPerkInventory,
    getRunePages,
    lcuRequest,
} from "./lcu-api";
import { recordItemSetSaved } from "../champ-select/applied-state";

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
    recordItemSetSaved(set.associatedChampions);
}

/**
 * Writes the rune page and makes it the current one. The app keeps a single
 * custom page whose name starts with "WPA Helper" and updates it in place
 * (PUT, same id). Without one, a page is created only when a custom slot is
 * free; otherwise nothing is written and the error asks the Player to rename
 * a page. The Player's other pages are never deleted or changed.
 */
export async function applyRunePage(
    advice: RunePageAdvice,
    championName: string,
) {
    const [pages, inventory] = await Promise.all([
        getRunePages(),
        getPerkInventory(),
    ]);
    if (!pages) throw new Error("Could not read rune pages from the client");
    const write = decideRunePageWrite(pages, inventory);
    switch (write.kind) {
        case "update":
            await lcuRequest(
                "PUT",
                `lol-perks/v1/pages/${write.pageId}`,
                lcuRunePageUpdate(write.pageId, advice, championName),
            );
            return;
        case "create":
            try {
                await lcuRequest(
                    "POST",
                    "lol-perks/v1/pages",
                    lcuRunePage(advice, championName),
                );
            } catch (e) {
                throw new Error(
                    `Could not create the rune page (${String(e)}). ${NO_RUNE_PAGE_SLOT_MESSAGE}`,
                );
            }
            return;
        case "no-slot":
            throw new Error(NO_RUNE_PAGE_SLOT_MESSAGE);
    }
}
