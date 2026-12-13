import { ChampionData } from "@lockin/core/src/models/dataset/ChampionData";
import { LockInConfig } from "@lockin/core/src/models/user/Config";
import { championName } from "./i18n";

function normalizeSearch(str: string) {
    return str.replaceAll(/[^a-zA-Z0-9一-鿿]/g, "").toLowerCase();
}

export function championMatchesSearch(
    champion: ChampionData,
    search: string,
    config: LockInConfig,
) {
    const str = normalizeSearch(search);
    return (
        normalizeSearch(champion.name).includes(str) ||
        normalizeSearch(championName(champion, config)).includes(str)
    );
}
