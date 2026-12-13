import { describe, expect, test } from "bun:test";
import {
    RunePageAdvice,
    decideRunePageWrite,
    lcuRunePage,
    lcuRunePageUpdate,
} from "./runes";
import { RankedWpa } from "./wpa";

const r = (id: number): RankedWpa => ({
    id,
    wpa: 0.1,
    occurrence: 5000,
    confidence: "high",
});

const page: RunePageAdvice = {
    primaryStyleId: 8000,
    subStyleId: 8300,
    subStyleShare: 40,
    picks: [8008, 9111, 9104, 8017, 8347, 8304, 5005, 5008, 5011].map((id) => ({
        slot: "keystone",
        stat: r(id),
        fallback: false,
    })),
    missing: [],
};

const preset = (id: number) => ({
    id,
    name: `Preset ${id}`,
    isDeletable: false,
});
const custom = (id: number, name: string) => ({ id, name, isDeletable: true });

describe("lcuRunePageUpdate", () => {
    test("is the full page body with the existing id and current set", () => {
        expect(lcuRunePageUpdate(55, page, "Jinx")).toEqual({
            id: 55,
            name: "Lock-In Jinx",
            primaryStyleId: 8000,
            subStyleId: 8300,
            selectedPerkIds: [
                8008, 9111, 9104, 8017, 8347, 8304, 5005, 5008, 5011,
            ],
            current: true,
        });
    });

    test("name is cut to the client's limit", () => {
        expect(
            lcuRunePage(page, "A Very Long Champion Name").name,
        ).toHaveLength(25);
    });
});

describe("decideRunePageWrite", () => {
    test("our page exists: update it in place", () => {
        expect(
            decideRunePageWrite(
                [preset(1), custom(50, "Mine"), custom(51, "Lock-In Zeri")],
                { ownedPageCount: 2, canAddCustomPage: false },
            ),
        ).toEqual({ kind: "update", pageId: 51 });
    });

    test("a page with the pre-rename name is still ours", () => {
        expect(
            decideRunePageWrite(
                [preset(1), custom(50, "Mine"), custom(52, "WPA Helper Zeri")],
                { ownedPageCount: 2, canAddCustomPage: false },
            ),
        ).toEqual({ kind: "update", pageId: 52 });
    });

    test("a preset page named like ours is not ours", () => {
        expect(
            decideRunePageWrite(
                [{ id: 2, name: "Lock-In", isDeletable: false }],
                { ownedPageCount: 1, canAddCustomPage: false },
            ),
        ).toEqual({ kind: "no-slot" });
    });

    test("free slot: create", () => {
        expect(
            decideRunePageWrite([preset(1), custom(50, "Mine")], {
                ownedPageCount: 2,
                canAddCustomPage: true,
            }),
        ).toEqual({ kind: "create" });
    });

    test("no free slot: nothing is written", () => {
        expect(
            decideRunePageWrite([preset(1), custom(50, "Mine")], {
                ownedPageCount: 1,
                canAddCustomPage: false,
            }),
        ).toEqual({ kind: "no-slot" });
    });

    test("without canAddCustomPage, custom pages are counted against ownedPageCount", () => {
        expect(
            decideRunePageWrite([preset(1), custom(50, "Mine")], {
                ownedPageCount: 2,
            }),
        ).toEqual({ kind: "create" });
        expect(
            decideRunePageWrite([custom(50, "Mine"), custom(51, "Two")], {
                ownedPageCount: 2,
            }),
        ).toEqual({ kind: "no-slot" });
    });

    test("unknown inventory: try to create", () => {
        expect(decideRunePageWrite([custom(50, "Mine")], null)).toEqual({
            kind: "create",
        });
    });
});
