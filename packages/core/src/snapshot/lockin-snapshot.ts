// Contract shared by streams W3 (writes the snapshot at lock-in), W5 (the
// in-game window reads it, so no new Coachless fetch is needed) and W6 (the
// decision log compares it with what was actually built).
import type { RunePageAdvice } from "../coachless/runes";
import type { BuildWpa } from "../coachless/wpa";

export const LOCKIN_SNAPSHOT_VERSION = 1;

/**
 * What the draft score said about a complete draft, kept to check it against
 * results later. Win chances of the Player's team, from 0 to 1.
 */
export type DraftPrediction = {
    /** Patch of the draft dataset, e.g. "16.24.1". */
    patch: string;
    winrate: number;
    /** Win chance per game length slot, see `PHASE_LABELS` in the game plan. */
    phases: number[];
    /** Win chance in games under 25 minutes, and in games over 30. */
    early: number;
    late: number;
};

/** Final draft and Build Advice for one game, saved when the Player locks in. */
export type LockInSnapshot = {
    version: typeof LOCKIN_SNAPSHOT_VERSION;
    gameId: number;
    /** Epoch ms when the snapshot was written. */
    createdAt: number;
    queueId?: number;
    /** The Player's champion (Data Dragon numeric key as a string). */
    championKey: string;
    /** DraftGap Role code: 0 top, 1 jungle, 2 middle, 3 bottom, 4 support. */
    role?: number;
    /** Champion keys per slot; null for an empty slot. */
    allyChampionKeys: (string | null)[];
    enemyChampionKeys: (string | null)[];
    bans: { ally: string[]; enemy: string[] };
    /** Coachless patch label the WPA numbers come from, e.g. "15.23". */
    coachlessPatch?: string;
    /** The Coachless WPA response used for Build Advice, unchanged. */
    buildWpa?: BuildWpa;
    /**
     * True when the Player saved or switched their rune page during this
     * champion select (in the client or with Apply runes). The in-game rune
     * check is then skipped: the runes are the Player's own choice.
     */
    runesSavedByPlayer?: boolean;
    /** Only when all ten champions are locked in. */
    prediction?: DraftPrediction;
    recommended: {
        runePage?: RunePageAdvice;
        spells?: [number, number];
        /** Recommended item path, in buy order (item ids). */
        itemPath: number[];
    };
};

/** Local store name (see the `local_store_*` Tauri commands). */
export function lockInSnapshotStoreName(gameId: number) {
    return `snapshots/${gameId}`;
}
