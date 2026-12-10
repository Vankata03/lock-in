import { Component, Match, Switch } from "solid-js";
import { RuneTable } from "./RuneTable";
import { useBuild } from "../../../contexts/BuildContext";
import { BootsStats } from "./BootsStats";
import { ItemStats } from "./ItemStats";
import { StarterItemStats } from "./StarterItemStats";
import { SummonerSpellsStats } from "./SummonerSpellsStats";
import { SkillStats } from "./SkillStats";
import { CoachlessWpaStats } from "./CoachlessWpaStats";

export const BuildView: Component = () => {
    const { query, buildAnalysisResult } = useBuild();

    return (
        <>
            <div class="flex flex-col gap-20">
                {/* Coachless WPA does not depend on the LoLalytics build data below. */}
                <CoachlessWpaStats />
                <Switch>
                    <Match when={query.isLoading}>
                        <div class="text-neutral-400 text-center">
                            Loading LoLalytics build data...
                        </div>
                    </Match>
                    <Match when={query.isError}>
                        <div class="text-neutral-500 text-sm text-center">
                            LoLalytics build data unavailable (upstream DraftGap
                            endpoint no longer works). Coachless WPA above is
                            unaffected.
                        </div>
                    </Match>
                    <Match when={query.isSuccess && buildAnalysisResult}>
                        <div class="flex flex-col gap-20">
                            <div class="flex flex-col gap-8">
                                <h2 class="text-lg font-semibold tracking-tight leading-none text-center">
                                    Pre-game
                                </h2>
                                {/* <RecommendedBuild /> */}
                                <RuneTable />
                                <SummonerSpellsStats />
                            </div>
                            <div class="flex flex-col gap-8">
                                <h2 class="text-lg font-semibold tracking-tight leading-none text-center">
                                    In-game
                                </h2>
                                <StarterItemStats />
                                <SkillStats />
                                {/* <ItemSetStats /> */}
                                <BootsStats />
                                <ItemStats />
                            </div>
                        </div>
                    </Match>
                </Switch>
            </div>
        </>
    );
};
