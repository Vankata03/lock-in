// Hand-written lock-in snapshot for the in-game tests and the UI check. Stream
// W3 writes real ones; this follows the LockInSnapshot type only.
import type { RankedWpa } from "../../coachless/wpa";
import type { RunePick, RuneSlot } from "../../coachless/runes";
import {
    LOCKIN_SNAPSHOT_VERSION,
    LockInSnapshot,
} from "../../snapshot/lockin-snapshot";

const ranked = (id: number, wpa: number, occurrence: number): RankedWpa => ({
    id,
    wpa,
    occurrence,
    confidence:
        occurrence >= 5000 ? "high" : occurrence >= 1000 ? "medium" : "low",
});

const pick = (slot: RuneSlot, id: number): RunePick => ({
    slot,
    stat: ranked(id, 0.5, 8000),
    fallback: false,
});

export const SNAPSHOT_FIXTURE: LockInSnapshot = {
    version: LOCKIN_SNAPSHOT_VERSION,
    gameId: 123,
    createdAt: 1_765_000_000_000,
    queueId: 420,
    championKey: "21",
    role: 3,
    allyChampionKeys: ["86", "64", "61", "21", "412"],
    enemyChampionKeys: ["54", "113", "103", "222", "16"],
    bans: { ally: [], enemy: [] },
    coachlessPatch: "15.23",
    buildWpa: {
        patch: {
            filter: { major: 15, patch: 23, patchAdditions: 0 },
            label: "15.23",
            previousPatch: true,
        },
        items: {
            starter: [ranked(1055, 0.42, 52000)],
            first: [ranked(6672, 1.12, 21000), ranked(3031, 0.31, 4000)],
            second: [ranked(3031, 0.85, 9000)],
            boots: [ranked(3006, 0.27, 30000)],
            third: [ranked(3036, 0.61, 2500), ranked(3033, 0.48, 1800)],
            late: [ranked(3033, 0.9, 600)],
        },
        keystones: [ranked(8005, 0.7, 30000)],
        summonerSpells: [ranked(4, 0.1, 60000)],
    },
    recommended: {
        runePage: {
            primaryStyleId: 8000,
            subStyleId: 8300,
            subStyleShare: 40,
            picks: [
                pick("keystone", 8005),
                pick("primary1", 9111),
                pick("primary2", 9104),
                pick("primary3", 8014),
                pick("secondaryA", 8345),
                pick("secondaryB", 8347),
                pick("offense", 5005),
                pick("flex", 5008),
                pick("defense", 5011),
            ],
            missing: [],
        },
        spells: [4, 7],
        itemPath: [1055, 6672, 3006, 3031, 3036, 3033],
    },
};
