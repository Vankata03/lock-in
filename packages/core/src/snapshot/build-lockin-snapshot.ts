// Builds the LockInSnapshot from champion select data and the Build Advice
// the Builds view shows. Pure; the app does the writing.
import type { RunePageAdvice } from "../coachless/runes";
import type { BuildWpa } from "../coachless/wpa";
import { LOCKIN_SNAPSHOT_VERSION, LockInSnapshot } from "./lockin-snapshot";

/** The champion select session fields the draft needs (LCU `lol-champ-select/v1/session`). */
export type ChampSelectDraftSource = {
    gameId: number;
    localPlayerCellId: number;
    myTeam: { cellId: number; championId: number }[];
    theirTeam: { cellId: number; championId: number }[];
    actions: {
        actorCellId: number;
        championId: number;
        completed: boolean;
        isAllyAction: boolean;
        type: string;
    }[][];
    bans?: { myTeamBans: number[]; theirTeamBans: number[] };
};

export type LockInDraft = Pick<
    LockInSnapshot,
    "allyChampionKeys" | "enemyChampionKeys" | "bans"
>;

/**
 * Champion keys per slot and bans, locked picks only. A slot counts as
 * picked when its player's pick action is completed, or when there is no
 * pick action for it (the client hides some). The slot's own `championId`
 * is used rather than the action's, so trades during finalization show.
 */
export function draftFromChampSelect(
    session: ChampSelectDraftSource,
): LockInDraft {
    const actions = session.actions.flat();
    const slotKey = (member: { cellId: number; championId: number }) => {
        if (!member.championId) return null;
        const picks = actions.filter(
            (a) => a.type === "pick" && a.actorCellId === member.cellId,
        );
        const locked = picks.length === 0 || picks.some((a) => a.completed);
        return locked ? String(member.championId) : null;
    };
    const bansFrom = (ally: boolean, fallback: number[] | undefined) => {
        const fromActions = actions
            .filter(
                (a) =>
                    a.type === "ban" &&
                    a.completed &&
                    a.championId > 0 &&
                    a.isAllyAction === ally,
            )
            .map((a) => String(a.championId));
        if (fromActions.length > 0) return fromActions;
        return (fallback ?? []).filter((id) => id > 0).map(String);
    };
    return {
        allyChampionKeys: session.myTeam.map(slotKey),
        enemyChampionKeys: session.theirTeam.map(slotKey),
        bans: {
            ally: bansFrom(true, session.bans?.myTeamBans),
            enemy: bansFrom(false, session.bans?.theirTeamBans),
        },
    };
}

/** Build Advice shown for the Player's own champion. */
export type OwnBuildAdvice = {
    championKey: string;
    role: number;
    buildWpa: BuildWpa;
    runePage?: RunePageAdvice;
    spells?: [number, number];
    itemPath: number[];
};

export type LockInSnapshotInput = {
    gameId: number;
    createdAt: number;
    queueId?: number;
    championKey: string;
    role?: number;
    draft: LockInDraft;
    /** Ignored unless it is for `championKey`. */
    advice?: OwnBuildAdvice;
    /** See `LockInSnapshot.runesSavedByPlayer`. */
    runesSavedByPlayer?: boolean;
};

export function buildLockInSnapshot(
    input: LockInSnapshotInput,
): LockInSnapshot {
    const advice =
        input.advice?.championKey === input.championKey
            ? input.advice
            : undefined;
    return {
        version: LOCKIN_SNAPSHOT_VERSION,
        gameId: input.gameId,
        createdAt: input.createdAt,
        queueId: input.queueId,
        championKey: input.championKey,
        role: advice?.role ?? input.role,
        allyChampionKeys: input.draft.allyChampionKeys,
        enemyChampionKeys: input.draft.enemyChampionKeys,
        bans: input.draft.bans,
        coachlessPatch: advice?.buildWpa.patch.label,
        buildWpa: advice?.buildWpa,
        ...(input.runesSavedByPlayer ? { runesSavedByPlayer: true } : {}),
        recommended: {
            runePage: advice?.runePage,
            spells: advice?.spells,
            itemPath: advice?.itemPath ?? [],
        },
    };
}

/** The client rune page fields (LCU `lol-perks/v1/currentpage`) a save changes. */
export type ClientRunePage = {
    id: number;
    primaryStyleId: number;
    subStyleId: number;
    selectedPerkIds: number[];
};

/**
 * Identifies the client's current rune page and its contents. Two reads
 * differ when the Player saved changes or switched to another page.
 */
export function clientRunePageSignature(page: ClientRunePage | null) {
    if (!page) return null;
    return JSON.stringify([
        page.id,
        page.primaryStyleId,
        page.subStyleId,
        page.selectedPerkIds,
    ]);
}

/**
 * Everything in the snapshot except when it was written. A snapshot is
 * written again only when this changes.
 */
export function lockInSnapshotSignature(snapshot: LockInSnapshot) {
    const { createdAt: _createdAt, ...rest } = snapshot;
    return JSON.stringify(rest);
}
