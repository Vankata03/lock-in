import { useQueryClient, createQuery } from "@tanstack/solid-query";
import {
    JSXElement,
    createContext,
    createEffect,
    createMemo,
    createSignal,
    useContext,
} from "solid-js";
import { analyzeBuild } from "@lockin/core/src/builds/analysis";
import { fetchBuildData } from "@lockin/core/src/builds/data";
import {
    PartialBuildDataset,
    FullBuildDataset,
} from "@lockin/core/src/models/build/BuildDataset";
import { getPickedChampionKey, useDraft } from "./DraftContext";
import { Team } from "@lockin/core/src/models/Team";
import { BuildEntity } from "@lockin/core/src/models/build/BuildEntity";
import { useDraftAnalysis } from "./DraftAnalysisContext";
import { useDataset } from "./DatasetContext";
import { useDraftView } from "./DraftViewContext";
import {
    NO_RUNE_CHOICE,
    RuneChoice,
} from "@lockin/core/src/coachless/rune-choice";

const LOLALYTICS_BUILDS_ENABLED = false;

export function createBuildContext() {
    const { allyTeam, opponentTeam } = useDraft();
    const { dataset, dataset30Days } = useDataset();
    const { allyTeamComp, opponentTeamComp, draftAnalysisConfig } =
        useDraftAnalysis();
    const { currentDraftView } = useDraftView();

    const [buildPick, _setBuildPick] = createSignal<{
        team: Team;
        index: number;
    }>();

    function setBuildPick(pick: { team: Team; index: number } | undefined) {
        const teamPicks = pick?.team === "ally" ? allyTeam : opponentTeam;
        const teamComp =
            pick?.team === "ally" ? allyTeamComp() : opponentTeamComp();
        // The pick can be set before the dataset has loaded (app opened
        // during champion select), so every lookup here is optional.
        const championKey = pick
            ? teamPicks[pick.index]?.championKey
            : undefined;
        gtag("event", "set_build_pick", {
            event_category: "build",
            team: pick?.team,
            index: pick?.index,
            champion_key: championKey,
            champion_name: championKey
                ? dataset()?.championData[championKey]?.name
                : undefined,
            role: championKey
                ? [...(teamComp?.entries() ?? [])].find(
                      ([, key]) => key === championKey,
                  )?.[0]
                : undefined,
        });

        _setBuildPick(pick);
    }

    createEffect(() => {
        if (!buildPick()) return;

        const team = buildPick()!.team === "ally" ? allyTeam : opponentTeam;
        const championKey = getPickedChampionKey(team[buildPick()!.index]);
        if (championKey) return;

        _setBuildPick(undefined);
    });

    const [selectedEntity, _setSelectedEntity] = createSignal<
        BuildEntity | undefined
    >();
    const [showSelectedEntity, setShowSelectedEntity] = createSignal(false);
    const setSelectedEntity = (entity: BuildEntity | undefined) => {
        if (!entity) {
            setShowSelectedEntity(false);
            return;
        }

        _setSelectedEntity(entity);
        setShowSelectedEntity(true);
    };

    const team = () => (buildPick()?.team === "ally" ? allyTeam : opponentTeam);
    const championKey = () =>
        buildPick()
            ? getPickedChampionKey(team()[buildPick()!.index])
            : undefined;
    const myTeamComp = () => {
        if (!buildPick()) return undefined;
        return buildPick()!.team === "ally"
            ? allyTeamComp()
            : opponentTeamComp();
    };
    const theirTeamComp = () => {
        if (!buildPick()) return undefined;
        return buildPick()!.team === "ally"
            ? opponentTeamComp()
            : allyTeamComp();
    };
    const championRole = () => {
        if (!buildPick() || !myTeamComp()) return undefined;
        return [...myTeamComp()!.entries()].find(
            ([, key]) => key === championKey(),
        )?.[0];
    };

    /**
     * The player's rune changes by champion. Kept here so other picks, role
     * guesses and leaving the Builds view do not lose them.
     */
    const [runeChoices, setRuneChoices] = createSignal<
        Record<string, RuneChoice>
    >({});
    const runeChoice = () =>
        runeChoices()[championKey() ?? ""] ?? NO_RUNE_CHOICE;
    const setRuneChoice = (choice: RuneChoice) => {
        const key = championKey();
        if (key === undefined) return;
        setRuneChoices((all) => ({ ...all, [key]: choice }));
    };
    const clearRuneChoices = () => setRuneChoices({});

    const queryClient = useQueryClient();
    const query = createQuery(() => ({
        queryKey: [
            "build",
            championKey(),
            championRole(),
            theirTeamComp() ? Object.fromEntries(theirTeamComp()!) : undefined,
            dataset(),
        ],
        queryFn: async (ctx) => {
            if (championKey() === undefined || !theirTeamComp() || !dataset()) {
                return null;
            }

            const cached = queryClient.getQueryCache().find({
                queryKey: ctx.queryKey,
            });
            if (cached?.state?.data && cached.state.error == null) {
                return cached.state.data as [
                    PartialBuildDataset,
                    FullBuildDataset,
                ];
            }

            return await fetchBuildData(
                queryClient,
                dataset()!,
                championKey()!,
                championRole()!,
                theirTeamComp()!,
            );
        },
        refetchInterval: false,
        refetchOnMount: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        retry: 1,
        get enabled() {
            // Fork: the LoLalytics endpoint this uses (ax.lolalytics.com/mega ep=champion)
            // returns 404 since late 2026, so skip the doomed retries entirely.
            if (!LOLALYTICS_BUILDS_ENABLED) return false;
            return buildPick() != null && currentDraftView().type === "builds";
        },
    }));
    createEffect(() => {
        if (query.isError) {
            console.error("Error while fetching build data", query.error);
        }
    });

    const partialBuildDataset = () => query.data?.[0];
    const fullBuildDataset = () => query.data?.[1];

    (window as any).LOCKIN_DEBUG.fullBuildDataset = fullBuildDataset;

    (window as any).LOCKIN_DEBUG.partialBuildDataset = partialBuildDataset;

    const buildAnalysisResult = createMemo(() => {
        if (!query.data || !dataset() || !dataset30Days()) {
            return;
        }
        return analyzeBuild(
            dataset()!,
            dataset30Days()!,
            ...query.data,
            draftAnalysisConfig(),
        );
    });

    return {
        query,
        championKey,
        championRole,
        partialBuildDataset,
        fullBuildDataset,
        buildAnalysisResult,
        buildPick,
        setBuildPick,
        runeChoice,
        setRuneChoice,
        clearRuneChoices,
        selectedEntity,
        showSelectedEntity,
        setSelectedEntity,
    };
}

const BuildContext = createContext<ReturnType<typeof createBuildContext>>();

export function BuildProvider(props: { children: JSXElement }) {
    const ctx = createBuildContext();

    return (
        <BuildContext.Provider value={ctx}>
            {props.children}
        </BuildContext.Provider>
    );
}

export const useBuild = () => {
    const useCtx = useContext(BuildContext);
    if (!useCtx) throw new Error("No BuildContext found");

    return useCtx;
};
