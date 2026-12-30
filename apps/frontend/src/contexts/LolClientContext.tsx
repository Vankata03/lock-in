import {
    batch,
    createContext,
    createMemo,
    createSignal,
    JSX,
    onCleanup,
    useContext,
} from "solid-js";
import { createStore } from "solid-js/store";
import {
    getChampSelectSession,
    getCurrentSummoner,
    getGameflowPhase,
    getGameflowSession,
    getGridChampions,
    getLobby,
    getPickableChampionIds,
} from "../api/lcu-api";
import { LcuGameflowSession, LcuLobby } from "../types/LcuClientData";
import { createLcuEventBridge } from "../hooks/createLcuEventBridge";
import {
    getClientDataSource,
    getFallbackReads,
    POLL_INTERVAL_MS,
    shouldPollChampSelect,
} from "@lockin/core/src/client/session-source";
import { getRoleFromString, Role } from "@lockin/core/src/models/Role";
import {
    getFollowTarget,
    getPickOrder,
} from "@lockin/core/src/draft/pick-order";
import { Team } from "@lockin/core/src/models/Team";
import {
    LolChampSelectChampSelectPlayerSelection,
    LolChampSelectChampSelectSession,
    LolSummonerSummoner,
} from "../types/Lcu";
import {
    createImportFavouritePicksSuccessToast,
    createImportFavouritePicksToast,
} from "../utils/toast";
import { getPickedChampionKey, useDraft } from "./DraftContext";
import { useMedia } from "../hooks/useMedia";
import { useUser } from "./UserContext";
import { useDraftFilters } from "./DraftFiltersContext";
import { LolalyticsRole } from "../../../dataset/src/lolalytics/roles";
import { STORAGE_KEYS } from "../utils/storage-keys";

const createChampSelectSession = (): LolChampSelectChampSelectSession => ({
    actions: [],
    allowBattleBoost: false,
    allowDuplicatePicks: false,
    allowLockedEvents: false,
    allowSkinSelection: false,
    bans: {
        myTeamBans: [],
        numBans: 0,
        theirTeamBans: [],
    },
    benchChampionIds: [],
    benchEnabled: false,
    boostableSkinCount: 0,
    chatDetails: {
        chatRoomName: "",
        chatRoomPassword: "",
    },
    counter: 0,
    entitledFeatureState: {
        additionalRerolls: 0,
        unlockedSkinIds: [],
    },
    gameId: 0,
    hasSimultaneousBans: false,
    hasSimultaneousPicks: false,
    isCustomGame: false,
    isSpectating: false,
    localPlayerCellId: 0,
    lockedEventIndex: 0,
    myTeam: [],
    recoveryCounter: 0,
    rerollsRemaining: 0,
    skipChampionSelect: false,
    theirTeam: [],
    timer: {
        adjustedTimeLeftInPhase: 0,
        internalNowInEpochMs: 0,
        isInfinite: false,
        phase: "",
        totalTimeInPhase: 0,
    },
    trades: [],
});

export const ClientState = {
    NotFound: "NotFound",
    MainMenu: "MainMenu",
    InChampSelect: "InChampSelect",
    Disabled: "Disabled",
} as const;

export type ClientState = (typeof ClientState)[keyof typeof ClientState];

export const createLolClientContext = () => {
    const { isDesktop } = useMedia();
    const {
        pickChampion,
        hoverChampion,
        select,
        resetAll,
        allyTeam,
        opponentTeam,
        setTeamBans,
        setOwnedChampions,
        selection,
        selectNextPick,
    } = useDraft();
    const { isFavourite, setFavourite } = useUser();
    const { setRoleFilter } = useDraftFilters();

    const [clientState, setClientState] = createSignal<ClientState>(
        ClientState.NotFound,
    );
    const [clientError, setClientError] = createSignal<string | undefined>();
    const [champSelectSession, setChampSelectSession] =
        createStore<LolChampSelectChampSelectSession>(
            createChampSelectSession(),
        );
    const [hasCurrentSummoner, setHasCurrentSummoner] = createSignal(false);
    const [currentSummoner, setCurrentSummoner] =
        createStore<LolSummonerSummoner>({
            displayName: "",
            internalName: "",
            percentCompleteForNextLevel: 0,
            profileIconId: 0,
            puuid: "",
            rerollPoints: {
                currentPoints: 0,
                maxRolls: 0,
                numberOfRolls: 0,
                pointsCostToRoll: 0,
                pointsToReroll: 0,
            },
            summonerId: 0,
            summonerLevel: 0,
            xpSinceLastLevel: 0,
            xpUntilNextLevel: 0,
            accountId: "",
            nameChangeFlag: false,
            privacy: "",
        });

    let lastSelectedBanActionId: number | undefined;
    let lastFollowKey: string | undefined;

    const updateChampSelectSession = (
        session: LolChampSelectChampSelectSession,
        firstTime = false,
    ) => {
        const nextPick = session.actions
            .flat()
            .find((a) => a.type === "pick" && !a.completed);
        const allyBansInProgress = session.actions
            .flat()
            .filter(
                (a) => a.type === "ban" && a.isInProgress && a.isAllyAction,
            );
        const currentBan =
            allyBansInProgress.find(
                (a) => a.actorCellId === session.localPlayerCellId,
            ) ?? allyBansInProgress[0];

        const getRole = (role: string) => {
            return {
                top: Role.Top,
                jungle: Role.Jungle,
                bottom: Role.Bottom,
                middle: Role.Middle,
                utility: Role.Support,
            }[role];
        };

        const processSelection = (
            selection: LolChampSelectChampSelectPlayerSelection,
            team: Team,
            index: number,
        ) => {
            const teamPicks = team === "ally" ? allyTeam : opponentTeam;

            const role = selection.assignedPosition
                ? getRole(selection.assignedPosition)
                : undefined;

            if (selection.championId) {
                const championKey = selection.championId.toString();
                if (getPickedChampionKey(teamPicks[index]) === championKey) {
                    return false;
                }
                const resetFilters =
                    hasCurrentSummoner() &&
                    currentSummoner.summonerId === selection.summonerId;
                pickChampion(team, index, championKey, role, {
                    updateSelection: false,
                    resetFilters,
                });

                return true;
            } else {
                let championKey = undefined;
                if (
                    selection.championPickIntent &&
                    selection.summonerId !== currentSummoner.summonerId
                ) {
                    championKey = selection.championPickIntent.toString();
                }
                const pick = teamPicks[index];
                const hoverKey = pick.hover ? pick.championKey : undefined;
                if (hoverKey !== championKey) {
                    hoverChampion(team, index, championKey, role);
                }
            }

            return false;
        };

        batch(() => {
            let draftChanged = firstTime;
            for (let i = 0; i < session.myTeam.length; i++) {
                const selection = session.myTeam[i];
                draftChanged =
                    processSelection(selection, "ally", i) || draftChanged;
            }
            for (let i = 0; i < session.theirTeam.length; i++) {
                const selection = session.theirTeam[i];
                draftChanged =
                    processSelection(selection, "opponent", i) || draftChanged;
            }

            // Handle bans
            // Place each ban in the slot of the player who banned it, like the client does
            const getBannedChampions = (isAllyAction: boolean) => {
                const teamSelections = isAllyAction
                    ? session.myTeam
                    : session.theirTeam;
                const banActions = session.actions
                    .flat()
                    .filter(
                        (a) =>
                            a.type === "ban" && a.isAllyAction === isAllyAction,
                    );
                const bans: (string | undefined)[] = [];
                banActions.forEach((a, actionIndex) => {
                    if (!a.completed || a.championId <= 0) return;
                    const playerIndex = teamSelections.findIndex(
                        (s) => s.cellId === a.actorCellId,
                    );
                    const index =
                        playerIndex !== -1 ? playerIndex : actionIndex;
                    bans[index] = String(a.championId);
                });
                return bans;
            };
            setTeamBans("ally", getBannedChampions(true));
            setTeamBans("opponent", getBannedChampions(false));

            // Move selection to the next pick once all ally bans are done
            const allyBansRemaining = session.actions
                .flat()
                .some(
                    (a) => a.type === "ban" && a.isAllyAction && !a.completed,
                );
            if (
                !currentBan &&
                !allyBansRemaining &&
                lastSelectedBanActionId !== undefined
            ) {
                lastSelectedBanActionId = undefined;
                draftChanged = true;
            }

            // While the local player still has to pick, the view follows the
            // live draft: their own slot during planning and bans, then each
            // pick turn as it starts. It moves only when the followed slot
            // changes, so a slot the player clicks stays selected until the
            // next turn. Once they lock in, the view stops moving.
            const order = getPickOrder(session);
            const target = getFollowTarget(order);
            const allBansDone = !session.actions
                .flat()
                .some((a) => a.type === "ban" && !a.completed);

            if (currentBan) {
                if (currentBan.id !== lastSelectedBanActionId) {
                    lastSelectedBanActionId = currentBan.id;
                    lastFollowKey = undefined;
                    select("ally", undefined, {
                        type: "ban",
                        resetFilters: false,
                    });
                }
            } else if (target) {
                const key = `${target.team}:${target.slotIndex}`;
                const leavingBans = selection.type === "ban" && allBansDone;
                if (key !== lastFollowKey || leavingBans) {
                    lastFollowKey = key;
                    select(target.team, target.slotIndex, {
                        resetFilters: false,
                    });
                    // Ally slots show their lane; enemy lanes are unknown.
                    const position =
                        target.team === "ally"
                            ? session.myTeam[target.slotIndex]?.assignedPosition
                            : undefined;
                    setRoleFilter(position ? getRole(position) : undefined);
                }
            } else if (order.myPick) {
                // Locked in: leave the view alone (Builds opens on lock-in).
            } else if (selection.type === "ban" && allBansDone) {
                // All bans are placed, move from banning to picking
                selectNextPick("ally", { resetFilters: false });
            } else if (nextPick && draftChanged) {
                // No own pick (spectating, some custom games): upstream behaviour.
                const nextPickTeamSelection = nextPick.isAllyAction
                    ? session.myTeam
                    : session.theirTeam;
                const index = nextPickTeamSelection.findIndex(
                    (s) => s.cellId === nextPick.actorCellId,
                );
                if (nextPick.isAllyAction) {
                    select("ally", index, { resetFilters: false });
                }
            }

            setChampSelectSession(session);
        });
    };

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const checkImportFavourites = async () => {
        const IMPORT_FAVOURITES_LAST_ASKED =
            STORAGE_KEYS.importFavouritesLastAsked;
        const lastAsked = localStorage.getItem(
            IMPORT_FAVOURITES_LAST_ASKED,
        );
        if (lastAsked) {
            const lastAskedDate = new Date(lastAsked);
            const now = new Date();
            const ONE_WEEK = 1000 * 60 * 60 * 24 * 7;
            if (now.getTime() - lastAskedDate.getTime() < ONE_WEEK) {
                return;
            }
        }

        const gridChampions = await getGridChampions();
        if (!gridChampions) {
            console.error("Failed to get grid champions");
            return;
        }

        const lolFavourites = gridChampions?.flatMap((c) =>
            c.positionsFavorited.map((p) => ({
                championKey: c.id.toString(),
                role: getRoleFromString(p as LolalyticsRole),
            })),
        );

        const nonFavouritePicks = lolFavourites.filter(
            (f) => !isFavourite(f.championKey, f.role),
        );

        if (!nonFavouritePicks.length) {
            return;
        }

        createImportFavouritePicksToast(() => {
            for (const nonFavourite of nonFavouritePicks) {
                setFavourite(nonFavourite.championKey, nonFavourite.role, true);
            }

            createImportFavouritePicksSuccessToast(nonFavouritePicks.length);
        });

        localStorage.setItem(
            IMPORT_FAVOURITES_LAST_ASKED,
            new Date().toISOString(),
        );
    };

    const updateUnownedChampions = async () => {
        const ownedChampions = await getPickableChampionIds();
        if (!ownedChampions) {
            console.error("Failed to get owned champions");
            return;
        }

        setOwnedChampions(new Set(ownedChampions.map((c) => String(c))));
    };

    const [integrationTimeout, setIntegrationTimeout] = createSignal<
        NodeJS.Timeout | undefined
    >();

    /** Applies a champ select session from polling or events; null = not in champ select. */
    const applyChampSelectSession = (
        session: LolChampSelectChampSelectSession | null,
    ) => {
        if (session == null) {
            if (clientState() !== ClientState.MainMenu) {
                setTeamBans("ally", []);
                setTeamBans("opponent", []);
                setOwnedChampions(new Set<string>());
            }

            setClientState(ClientState.MainMenu);
        } else {
            batch(() => {
                if (clientState() !== ClientState.InChampSelect) {
                    updateUnownedChampions();
                    // Disabled: favourites import prompt repeats, likely because WebView2 drops recent localStorage writes.
                    // checkImportFavourites();
                    resetAll();
                    lastSelectedBanActionId = undefined;
                    lastFollowKey = undefined;
                }

                updateChampSelectSession(
                    session,
                    clientState() !== ClientState.InChampSelect,
                );
                setClientState(ClientState.InChampSelect);
            });
        }
    };

    // Gameflow state: pushed by WebSocket events, polled as a fallback.
    const [gameflowPhase, setGameflowPhase] = createSignal<string>();
    const [gameflowSession, setGameflowSession] =
        createSignal<LcuGameflowSession>();
    const [lobby, setLobby] = createSignal<LcuLobby>();

    const clearGameflow = () =>
        batch(() => {
            setGameflowPhase(undefined);
            setGameflowSession(undefined);
            setLobby(undefined);
        });

    const pollGameflow = async () => {
        try {
            const phase = (await getGameflowPhase()) ?? undefined;
            const reads = getFallbackReads(gameflowPhase(), phase);
            const [session, currentLobby] = await Promise.all([
                reads.gameflowSession
                    ? getGameflowSession()
                    : gameflowSession(),
                reads.lobby ? getLobby() : lobby(),
            ]);
            batch(() => {
                setGameflowPhase(phase);
                setGameflowSession(session ?? undefined);
                setLobby(currentLobby ?? undefined);
            });
        } catch {
            clearGameflow();
        }
    };

    let integrationActive = false;
    let tickInFlight = false;
    // Last champ select session pushed by events; undefined when none is known.
    let lastEventSession: LolChampSelectChampSelectSession | null | undefined;

    const lcuEvents = createLcuEventBridge({
        onChampSelectSession: (session) => {
            if (!integrationActive) return;
            lastEventSession = session;
            applyChampSelectSession(session);
            setClientError(undefined);
        },
        onGameflowPhase: (phase) => setGameflowPhase(phase ?? undefined),
        onGameflowSession: (session) =>
            setGameflowSession(session ?? undefined),
        onLobby: (value) => setLobby(value ?? undefined),
        onConnectedChange: (connected) => {
            if (!integrationActive) return;
            lastEventSession = undefined;
            if (connected) void syncFromEvents();
            // Disconnected: resume polling right away.
            else runTickNow();
        },
    });

    const dataSource = () =>
        getClientDataSource({
            isDesktop,
            bridgeAvailable: lcuEvents.bridgeAvailable(),
            wsConnected: lcuEvents.connected(),
        });

    /** Events only report changes, so read the current state once on connect. */
    const syncFromEvents = async () => {
        try {
            const [session, phase, currentGameflowSession, currentLobby] =
                await Promise.all([
                    getChampSelectSession(),
                    getGameflowPhase(),
                    getGameflowSession(),
                    getLobby(),
                ]);
            if (!integrationActive || dataSource() !== "events") return;
            batch(() => {
                lastEventSession ??= session;
                applyChampSelectSession(lastEventSession);
                setGameflowPhase(phase ?? undefined);
                setGameflowSession(currentGameflowSession ?? undefined);
                setLobby(currentLobby ?? undefined);
                setClientError(undefined);
            });
        } catch {
            // The heartbeat or the polling fallback recovers.
        }
    };

    const update = async () => {
        tickInFlight = true;
        const polling = shouldPollChampSelect(dataSource());
        // With events, re-apply the last pushed session instead of fetching it.
        if (!polling && lastEventSession !== undefined) {
            applyChampSelectSession(lastEventSession);
        }
        try {
            if (!hasCurrentSummoner()) {
                const summoner = await getCurrentSummoner();
                if (summoner) {
                    setCurrentSummoner(summoner);
                    setHasCurrentSummoner(true);
                }
            }

            if (polling) {
                const [session] = await Promise.all([
                    getChampSelectSession(),
                    pollGameflow(),
                ]);
                applyChampSelectSession(session);
            }
            setClientError(undefined);
        } catch (e) {
            if (polling) {
                setClientState(ClientState.NotFound);
                clearGameflow();
            }

            setClientError((e as any).toString());
        }

        tickInFlight = false;
        if (!integrationActive) return;
        setIntegrationTimeout(
            setTimeout(() => update(), POLL_INTERVAL_MS[clientState()]),
        );
    };

    const runTickNow = () => {
        if (tickInFlight) return;
        clearTimeout(integrationTimeout());
        void update();
    };

    const startLolClientIntegration = () => {
        if (!isDesktop) return;

        integrationActive = true;
        lcuEvents.start();
        runTickNow();
    };

    const stopLolClientIntegration = () => {
        integrationActive = false;
        lcuEvents.stop();
        if (integrationTimeout() != null) {
            clearTimeout(integrationTimeout());
        }
        setClientState(ClientState.Disabled);
    };

    const pickOrder = createMemo(() => getPickOrder(champSelectSession));

    onCleanup(() => {
        stopLolClientIntegration();
        setClientState(ClientState.NotFound);
    });

    return {
        clientState,
        champSelectSession,
        pickOrder,
        startLolClientIntegration,
        stopLolClientIntegration,
        clientError,
        /** Gameflow phase ("Lobby", "ChampSelect", "InProgress", ...); undefined when unknown. */
        currentSummoner,
        gameflowPhase,
        gameflowSession,
        lobby,
        /** True while the LCU WebSocket bridge is connected (events drive the state). */
        lcuWsConnected: lcuEvents.connected,
    };
};

export const LolClientContext =
    createContext<ReturnType<typeof createLolClientContext>>();

export function LolClientProvider(props: { children: JSX.Element }) {
    const ctx = createLolClientContext();

    return (
        <LolClientContext.Provider value={ctx}>
            {props.children}
        </LolClientContext.Provider>
    );
}

export const useLolClient = () => {
    const useCtx = useContext(LolClientContext);
    if (!useCtx) throw new Error("No LolClientContext found");

    return useCtx;
};
