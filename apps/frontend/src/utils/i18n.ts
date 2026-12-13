import { ChampionData } from "@lockin/core/src/models/dataset/ChampionData";
import { LockInConfig } from "@lockin/core/src/models/user/Config";

export function championName(champion: ChampionData, config: LockInConfig) {
    if (config.language === "en_US") {
        return champion.name;
    }

    return champion.i18n[config.language]?.name ?? champion.name;
}
