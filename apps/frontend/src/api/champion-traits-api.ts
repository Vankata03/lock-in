import { championTraits } from "@lockin/core/src/draft/weak-spot";

/** Riot's own ratings of one champion. `key` is the numeric champion key. */
export async function fetchChampionTraits(key: string) {
    const response = await fetch(
        `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/champions/${key}.json`,
    );
    if (!response.ok)
        throw new Error(`CommunityDragon ${response.status} for ${key}`);
    return championTraits(await response.json());
}
