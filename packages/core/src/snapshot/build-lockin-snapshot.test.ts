import { describe, expect, test } from "bun:test";
import fixture from "./fixtures/champ-select-finalization.json";
import {
    ChampSelectDraftSource,
    OwnBuildAdvice,
    buildLockInSnapshot,
    clientRunePageSignature,
    draftFromChampSelect,
    lockInSnapshotSignature,
} from "./build-lockin-snapshot";
import { lockInSnapshotStoreName } from "./lockin-snapshot";
import { BuildWpa, RankedWpa } from "../coachless/wpa";

const session = fixture as ChampSelectDraftSource;

const r = (id: number, wpa: number): RankedWpa => ({
    id,
    wpa,
    occurrence: 5000,
    confidence: "high",
});

const buildWpa: BuildWpa = {
    patch: {
        filter: { major: 15, patch: 23, patchAdditions: 0 },
        label: "15.23",
        previousPatch: false,
    },
    items: {
        starter: [r(1055, 0.1)],
        first: [r(6672, 0.4)],
        boots: [r(3006, 0.2)],
        second: [r(3031, 0.3)],
        third: [r(3094, 0.1)],
        late: [],
    },
    keystones: [r(8008, 0.5)],
    summonerSpells: [r(4, 0.1), r(7, 0.2)],
};

const advice: OwnBuildAdvice = {
    championKey: "222",
    role: 3,
    buildWpa,
    spells: [7, 4],
    itemPath: [1055, 6672, 3006, 3031, 3094],
};

describe("draftFromChampSelect", () => {
    test("locked picks by slot, unlocked enemy slots empty, bans by side", () => {
        expect(draftFromChampSelect(session)).toEqual({
            allyChampionKeys: ["86", "64", "103", "222", "412"],
            enemyChampionKeys: ["122", "254", "157", null, null],
            bans: { ally: ["238"], enemy: ["145"] },
        });
    });

    test("an enemy last pick completing changes the draft", () => {
        const later = structuredClone(session);
        later.actions[3]![1]!.completed = true;
        expect(draftFromChampSelect(later).enemyChampionKeys[3]).toBe("51");
    });

    test("a trade shows: the slot's champion wins over the action's", () => {
        const traded = structuredClone(session);
        traded.myTeam[3]!.championId = 412;
        traded.myTeam[4]!.championId = 222;
        expect(draftFromChampSelect(traded).allyChampionKeys.slice(3)).toEqual([
            "412",
            "222",
        ]);
    });

    test("falls back to the bans lists when actions have no bans", () => {
        const noBanActions = {
            ...session,
            actions: session.actions.map((turn) =>
                turn.filter((a) => a.type !== "ban"),
            ),
        };
        expect(draftFromChampSelect(noBanActions).bans).toEqual({
            ally: ["238"],
            enemy: ["145"],
        });
    });
});

describe("buildLockInSnapshot", () => {
    const base = {
        gameId: session.gameId,
        createdAt: 1000,
        queueId: 420,
        championKey: "222",
        role: 3,
        draft: draftFromChampSelect(session),
    };

    test("holds the draft and the Build Advice for the Player's champion", () => {
        const snap = buildLockInSnapshot({ ...base, advice });
        expect(snap).toMatchObject({
            version: 1,
            gameId: 7412345678,
            queueId: 420,
            championKey: "222",
            role: 3,
            coachlessPatch: "15.23",
            recommended: {
                spells: [7, 4],
                itemPath: [1055, 6672, 3006, 3031, 3094],
            },
        });
        expect(snap.buildWpa).toBe(buildWpa);
        expect(lockInSnapshotStoreName(snap.gameId)).toBe(
            "snapshots/7412345678",
        );
    });

    test("advice for another champion is left out", () => {
        const snap = buildLockInSnapshot({
            ...base,
            advice: { ...advice, championKey: "51" },
        });
        expect(snap.buildWpa).toBeUndefined();
        expect(snap.coachlessPatch).toBeUndefined();
        expect(snap.recommended).toEqual({
            runePage: undefined,
            spells: undefined,
            itemPath: [],
        });
    });

    test("signature ignores the write time, not the draft", () => {
        const a = buildLockInSnapshot({ ...base, advice });
        const b = buildLockInSnapshot({ ...base, advice, createdAt: 2000 });
        expect(lockInSnapshotSignature(a)).toBe(lockInSnapshotSignature(b));
        const later = structuredClone(session);
        later.actions[3]![1]!.completed = true;
        const c = buildLockInSnapshot({
            ...base,
            advice,
            draft: draftFromChampSelect(later),
        });
        expect(lockInSnapshotSignature(c)).not.toBe(lockInSnapshotSignature(a));
    });

    test("marks runes the Player saved; the mark changes the signature", () => {
        const plain = buildLockInSnapshot({ ...base, advice });
        expect(plain.runesSavedByPlayer).toBeUndefined();
        const saved = buildLockInSnapshot({
            ...base,
            advice,
            runesSavedByPlayer: true,
        });
        expect(saved.runesSavedByPlayer).toBe(true);
        expect(lockInSnapshotSignature(saved)).not.toBe(
            lockInSnapshotSignature(plain),
        );
    });
});

describe("clientRunePageSignature", () => {
    const page = {
        id: 5,
        primaryStyleId: 8000,
        subStyleId: 8400,
        selectedPerkIds: [8010, 9111, 9104, 8299, 8444, 8451, 5005, 5008, 5001],
    };

    test("changes when the page is edited or another page is chosen", () => {
        const sig = clientRunePageSignature(page);
        expect(clientRunePageSignature({ ...page })).toBe(sig);
        expect(
            clientRunePageSignature({
                ...page,
                selectedPerkIds: [8005, ...page.selectedPerkIds.slice(1)],
            }),
        ).not.toBe(sig);
        expect(clientRunePageSignature({ ...page, id: 6 })).not.toBe(sig);
        expect(clientRunePageSignature(null)).toBeNull();
    });
});
