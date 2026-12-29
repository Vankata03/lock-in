import { JSXElement, createContext, createMemo, useContext } from "solid-js";
import { analyzeDraftExtra } from "@lockin/core/src/draft/extra-analysis";
import { analyzeGamePlan } from "@lockin/core/src/draft/game-plan";
import { useDataset } from "./DatasetContext";
import { useUser } from "./UserContext";
import { useDraftAnalysis } from "./DraftAnalysisContext";

export function createExtraDraftAnalysisContext() {
    const { config } = useUser();
    const { allyTeamComp, opponentTeamComp, allyDraftAnalysis } =
        useDraftAnalysis();
    const { dataset, dataset30Days } = useDataset();

    const allyDraftExtraAnalysis = createMemo(() => {
        if (!dataset() || !dataset30Days()) return undefined;
        return analyzeDraftExtra(
            dataset()!,
            dataset30Days()!,
            allyTeamComp(),
            opponentTeamComp(),
            config,
        );
    });

    const opponentDraftExtraAnalysis = createMemo(() => {
        if (!dataset() || !dataset30Days()) return undefined;
        return analyzeDraftExtra(
            dataset()!,
            dataset30Days()!,
            opponentTeamComp(),
            allyTeamComp(),
            config,
        );
    });

    /** When the ally team is stronger, see `analyzeGamePlan`. */
    const gamePlan = createMemo(() => {
        const draft = allyDraftAnalysis();
        const ally = allyDraftExtraAnalysis();
        const enemy = opponentDraftExtraAnalysis();
        if (!draft || !ally || !enemy) return undefined;
        return analyzeGamePlan(draft, ally, enemy);
    });

    return {
        allyDraftExtraAnalysis,
        opponentDraftExtraAnalysis,
        gamePlan,
    };
}

export const ExtraDraftAnalysisContext =
    createContext<ReturnType<typeof createExtraDraftAnalysisContext>>();

export function ExtraDraftAnalysisProvider(props: { children: JSXElement }) {
    return (
        <ExtraDraftAnalysisContext.Provider
            value={createExtraDraftAnalysisContext()}
        >
            {props.children}
        </ExtraDraftAnalysisContext.Provider>
    );
}

export function useExtraDraftAnalysis() {
    const useCtx = useContext(ExtraDraftAnalysisContext);
    if (!useCtx) throw new Error("No DraftAnalysisContext found");

    return useCtx;
}
