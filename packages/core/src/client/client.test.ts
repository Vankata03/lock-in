import { describe, expect, test } from "bun:test";
import { lcuEventMatches, lcuEventValue } from "./lcu-events";
import {
    POLL_INTERVAL_MS,
    getClientDataSource,
    getFallbackReads,
    shouldPollChampSelect,
} from "./session-source";

describe("lcuEventMatches", () => {
    test("matches the same uri, with or without the leading slash", () => {
        expect(
            lcuEventMatches(
                "/lol-champ-select/v1/session",
                "lol-champ-select/v1/session",
            ),
        ).toBe(true);
        expect(
            lcuEventMatches(
                "/lol-champ-select/v1/session",
                "/lol-champ-select/v1/session",
            ),
        ).toBe(true);
    });

    test("exact patterns skip sub-resources; prefixes match only below them", () => {
        expect(
            lcuEventMatches(
                "/lol-lobby/v2/lobby/members",
                "/lol-lobby/v2/lobby",
            ),
        ).toBe(false);
        expect(
            lcuEventMatches("/lol-lobby/v2/lobbyx", "/lol-lobby/v2/lobby"),
        ).toBe(false);
        expect(
            lcuEventMatches("/lol-lobby/v2/lobby?x=1", "/lol-lobby/v2/lobby"),
        ).toBe(true);
        expect(
            lcuEventMatches(
                "/lol-champ-select/v1/session/timer",
                "/lol-champ-select/v1/session/",
            ),
        ).toBe(true);
        expect(
            lcuEventMatches(
                "/lol-champ-select/v1/session",
                "/lol-champ-select/v1/session/",
            ),
        ).toBe(false);
    });
});

describe("lcuEventValue", () => {
    test("Delete means the resource is gone", () => {
        expect(
            lcuEventValue({ uri: "/x", eventType: "Delete", data: { a: 1 } }),
        ).toBeNull();
    });
    test("Create and Update carry the new value", () => {
        expect(
            lcuEventValue({ uri: "/x", eventType: "Update", data: "Lobby" }),
        ).toBe("Lobby");
        expect(
            lcuEventValue({ uri: "/x", eventType: "Create", data: null }),
        ).toBeNull();
    });
});

describe("getClientDataSource", () => {
    test("web build never reads the client", () => {
        expect(
            getClientDataSource({
                isDesktop: false,
                bridgeAvailable: true,
                wsConnected: true,
            }),
        ).toBe("off");
    });
    test("events only when the bridge is available and connected", () => {
        expect(
            getClientDataSource({
                isDesktop: true,
                bridgeAvailable: true,
                wsConnected: true,
            }),
        ).toBe("events");
        expect(
            getClientDataSource({
                isDesktop: true,
                bridgeAvailable: true,
                wsConnected: false,
            }),
        ).toBe("polling");
        expect(
            getClientDataSource({
                isDesktop: true,
                bridgeAvailable: false,
                wsConnected: true,
            }),
        ).toBe("polling");
    });
});

describe("shouldPollChampSelect", () => {
    test("only the polling source fetches the session", () => {
        expect(shouldPollChampSelect("polling")).toBe(true);
        expect(shouldPollChampSelect("events")).toBe(false);
        expect(shouldPollChampSelect("off")).toBe(false);
    });
    test("tick delays are unchanged", () => {
        expect(POLL_INTERVAL_MS).toEqual({
            MainMenu: 1000,
            InChampSelect: 500,
            NotFound: 2000,
            Disabled: 2000,
        });
    });
});

describe("getFallbackReads", () => {
    test("first tick reads everything", () => {
        expect(getFallbackReads(undefined, "None")).toEqual({
            gameflowSession: true,
            lobby: true,
        });
    });
    test("lobby is re-read every tick while it can change", () => {
        expect(getFallbackReads("Lobby", "Lobby")).toEqual({
            gameflowSession: false,
            lobby: true,
        });
        expect(getFallbackReads("Matchmaking", "Matchmaking").lobby).toBe(true);
    });
    test("nothing extra inside a stable phase", () => {
        expect(getFallbackReads("InProgress", "InProgress")).toEqual({
            gameflowSession: false,
            lobby: false,
        });
    });
    test("client gone counts as a phase change", () => {
        expect(getFallbackReads("Lobby", undefined)).toEqual({
            gameflowSession: true,
            lobby: true,
        });
    });
});
