import { ChampSelectAutoFocus } from "./components/ChampSelectAutoFocus";
import { Icon } from "solid-heroicons";
import {
    Component,
    createEffect,
    createSignal,
    For,
    Match,
    Show,
    Switch,
} from "solid-js";
import DraftTable from "./components/draft/DraftTable";
import BanTable from "./components/draft/BanTable";
import { RoleFilter } from "./components/draft/RoleFilter";
import { Search } from "./components/draft/Search";
import { TeamSelector } from "./components/draft/TeamSelector";
import { TeamSidebar } from "./components/draft/TeamSidebar";
import { MobileTeamStrip } from "./components/draft/MobileTeamStrip";
import { cog_6Tooth } from "solid-heroicons/solid";
import AnalysisView from "./components/views/analysis/AnalysisView";
import { LolClientStatusBadge } from "./components/draft/LolClientStatusBadge";
import { PickOrderStrip } from "./components/draft/PickOrderStrip";
import { ClientState, useLolClient } from "./contexts/LolClientContext";
import { FilterMenu } from "./components/draft/FilterMenu";
import { formatDistance } from "date-fns";
import { ViewTabs } from "./components/common/ViewTabs";
import { BuildsView } from "./components/views/builds/BuildsView";
import { useDraftView } from "./contexts/DraftViewContext";
import { useUser } from "./contexts/UserContext";
import { useDataset } from "./contexts/DatasetContext";
import { LoadingIcon } from "./components/icons/LoadingIcon";
import { DialogTrigger, Dialog } from "./components/common/Dialog";
import SettingsDialog from "./components/dialogs/SettingsDialog";
import { FAQDialog } from "./components/dialogs/FAQDialog";
import { DesktopAppDialog } from "./components/dialogs/DesktopAppDialog";
import { UpdateDialog } from "./components/dialogs/UpdateDialog";
import { OptionsDropdownMenu } from "./components/OptionsMenu";
import { useDraftAnalysis } from "./contexts/DraftAnalysisContext";
import { useDraft } from "./contexts/DraftContext";
import { ChampionDraftAnalysisDialog } from "./components/dialogs/ChampionDraftAnalysisDialog";
import { AnalyzeHoverToggle } from "./components/draft/AnalyzeHoverToggle";
import { useMedia } from "./hooks/useMedia";
import { buttonVariants } from "./components/common/Button";
import { cn } from "./utils/style";
import { formatPatch } from "./utils/strings";
import { LanguageDropdownMenu } from "./components/LanguageMenu";

const App: Component = () => {
    const { config } = useUser();
    const { currentDraftView, setCurrentDraftView } = useDraftView();
    const { dataset, isLoaded, isError } = useDataset();
    const { analysisPick, setAnalysisPick, showAnalysisPick } =
        useDraftAnalysis();
    const { startLolClientIntegration, stopLolClientIntegration, clientState } =
        useLolClient();
    const { isDesktop, isMobileLayout } = useMedia();
    const { selection, allyTeam, opponentTeam } = useDraft();
    const draftEmpty = () =>
        [...allyTeam, ...opponentTeam].every((p) => !p.championKey);
    const isBanning = () => selection.type === "ban";

    createEffect(() => {
        if (config.disableLeagueClientIntegration) {
            stopLolClientIntegration();
        } else {
            startLolClientIntegration();
        }
    });

    const [showSettings, setShowSettings] = createSignal(false);
    const [showFAQ, setShowFAQ] = createSignal(false);
    const [showDownloadModal, setShowDownloadModal] = createSignal(false);

    const timeAgo = () =>
        dataset()
            ? formatDistance(new Date(dataset()!.date), new Date(), {
                  addSuffix: true,
              })
            : "";

    const MainView = () => {
        return (
            <div
                class="bg-[#101010] flex-1 overflow-auto overflow-x-hidden h-full flex flex-col"
                style={{
                    "scroll-behavior": "smooth",
                }}
            >
                <Switch>
                    <Match when={isError()}>
                        <div class="flex justify-center items-center h-full text-2xl text-red-500">
                            An unexpected error occurred. Please try again
                            later.
                        </div>
                    </Match>
                    <Match when={!isLoaded()}>
                        <div class="flex justify-center items-center h-full text-2xl">
                            <LoadingIcon class="animate-spin h-10 w-10" />
                        </div>
                    </Match>
                    <Match when={isLoaded()}>
                        <Dialog
                            open={showAnalysisPick()}
                            onOpenChange={(open) => {
                                if (!open) setAnalysisPick(undefined);
                            }}
                        >
                            <ChampionDraftAnalysisDialog
                                championKey={analysisPick()!.championKey}
                                team={analysisPick()!.team}
                                openChampionDraftAnalysisModal={(
                                    team,
                                    championKey,
                                ) => setAnalysisPick({ team, championKey })}
                            />
                        </Dialog>
                        <div class="flex flex-col min-h-full flex-1">
                            <ViewTabs
                                tabs={viewTabs()}
                                selected={currentDraftView().type}
                                onChange={(type) =>
                                    setCurrentDraftView({ type })
                                }
                                class="hidden lg:block xl:px-8"
                            />
                            <Switch>
                                <Match
                                    when={currentDraftView().type == "draft"}
                                >
                                    <div class="py-3 lg:py-5 px-4 xl:px-8 h-full overflow-y-hidden flex flex-col w-full max-w-[90rem] mx-auto">
                                        <MobileTeamStrip />
                                        <PickOrderStrip />
                                        <Show
                                            when={
                                                draftEmpty() &&
                                                clientState() !==
                                                    ClientState.InChampSelect
                                            }
                                        >
                                            <p class="font-body text-xs text-neutral-400 mb-3 -mt-1">
                                                Click a champion to put it in
                                                the highlighted slot, then open{" "}
                                                <button
                                                    class="text-amber-300 hover:underline underline-offset-2"
                                                    onClick={() =>
                                                        setCurrentDraftView({
                                                            type: "builds",
                                                        })
                                                    }
                                                >
                                                    Builds
                                                </button>{" "}
                                                for its runes and items. With
                                                the League client open, champion
                                                select fills in by itself.
                                            </p>
                                        </Show>
                                        <div class="mb-4 flex gap-4">
                                            <Search />
                                            <div class="hidden lg:flex">
                                                <TeamSelector />
                                            </div>
                                            <RoleFilter class="hidden lg:inline-flex" />
                                            <div class="hidden lg:inline-flex gap-3">
                                                <FilterMenu />
                                                <Show when={isDesktop}>
                                                    <AnalyzeHoverToggle />
                                                </Show>
                                            </div>
                                        </div>
                                        <div class="flex justify-end mb-4 gap-4 lg:hidden">
                                            <RoleFilter class="w-full" />
                                            <FilterMenu />
                                            <AnalyzeHoverToggle />
                                        </div>
                                        <Show
                                            when={isBanning()}
                                            fallback={<DraftTable />}
                                        >
                                            <BanTable />
                                        </Show>
                                    </div>
                                </Match>
                                <Match
                                    when={
                                        currentDraftView().type === "analysis"
                                    }
                                >
                                    <div class="py-5 px-4 xl:px-8 h-full overflow-y-auto">
                                        <div class="max-w-[90rem] mx-auto">
                                            <AnalysisView />
                                        </div>
                                    </div>
                                </Match>
                                <Match
                                    when={currentDraftView().type === "builds"}
                                >
                                    <BuildsView />
                                </Match>
                            </Switch>
                        </div>
                    </Match>
                </Switch>
            </div>
        );
    };

    const viewTabs = () =>
        [
            { label: "Draft", value: "draft" },
            { label: "Draft Analysis", value: "analysis" },
            // Fork: builds hold the Coachless WPA panel, so always show them.
            { label: "Builds", value: "builds" },
        ] as const;

    return (
        <div
            class="h-screen flex flex-col"
            style={{
                height: "calc(var(--vh, 1vh) * 100)",
            }}
        >
            <UpdateDialog />
            <ChampSelectAutoFocus />
            <Dialog open={showFAQ()} onOpenChange={setShowFAQ}>
                <FAQDialog />
            </Dialog>
            <header class="bg-primary h-14 pl-4 pr-2 border-b border-neutral-800 flex items-center justify-between gap-4 shrink-0">
                <h1 class="flex items-center gap-2.5 select-none">
                    <span
                        class="grid place-items-center w-8 h-8 rounded-md bg-gradient-to-br from-amber-300 to-amber-600 text-neutral-950 text-sm font-bold shadow-[0_0_18px_-4px_rgba(251,191,36,0.6)]"
                        aria-hidden="true"
                    >
                        W
                    </span>
                    <span class="text-2xl font-semibold tracking-wide leading-none">
                        WPA <span class="text-amber-300">Helper</span>
                    </span>
                </h1>
                <div class="flex items-center gap-3">
                    <div
                        class="font-body text-xs text-neutral-400 hidden md:flex items-center gap-2"
                        title={`Draft data updated ${timeAgo()}`}
                    >
                        <span class="rounded-full border border-neutral-700 px-2.5 py-0.5 text-neutral-200">
                            Patch {formatPatch(dataset()?.version)}
                        </span>
                        <span class="hidden lg:inline">
                            Updated {timeAgo()}
                        </span>
                    </div>
                    <Dialog
                        open={showDownloadModal()}
                        onOpenChange={setShowDownloadModal}
                    >
                        <DesktopAppDialog open={showDownloadModal()} />
                    </Dialog>
                    <LolClientStatusBadge
                        setShowDownloadModal={setShowDownloadModal}
                    />
                    <div class="flex gap-1">
                        <LanguageDropdownMenu />
                        <Dialog
                            open={showSettings()}
                            onOpenChange={setShowSettings}
                        >
                            <DialogTrigger
                                class={cn(
                                    buttonVariants({
                                        variant: "transparent",
                                    }),
                                    "px-1 py-2",
                                )}
                            >
                                <Icon
                                    path={cog_6Tooth}
                                    class="w-6 text-neutral-300"
                                />
                            </DialogTrigger>
                            <SettingsDialog />
                        </Dialog>
                        <OptionsDropdownMenu
                            setShowSettings={setShowSettings}
                            setShowFAQ={setShowFAQ}
                        />
                    </div>
                </div>
            </header>
            <Show
                when={isMobileLayout()}
                fallback={
                    <main
                        class="h-full grid overflow-hidden"
                        style={{
                            "grid-template-columns":
                                "clamp(11rem, 19vw, 17rem) minmax(0, 1fr) clamp(11rem, 19vw, 17rem)",
                            "grid-template-rows": "100%",
                        }}
                    >
                        <TeamSidebar team="ally" />

                        <MainView />

                        <TeamSidebar team="opponent" />
                    </main>
                }
            >
                <main class="h-full overflow-hidden">
                    <MainView />
                </main>
                <nav class="bg-primary border-t border-neutral-700 flex">
                    <For each={viewTabs()}>
                        {(tab) => (
                            <button
                                class={cn(
                                    "relative flex-1 py-3 uppercase font-semibold text-neutral-500 transition-colors hover:text-neutral-300 after:absolute after:inset-x-6 after:top-0 after:h-0.5 after:rounded-full after:bg-transparent",
                                    currentDraftView().type === tab.value &&
                                        "text-neutral-50 hover:text-neutral-50 after:bg-amber-300",
                                )}
                                aria-current={
                                    currentDraftView().type === tab.value
                                        ? "page"
                                        : undefined
                                }
                                onClick={() =>
                                    setCurrentDraftView({ type: tab.value })
                                }
                            >
                                {tab.value === "analysis"
                                    ? "Analysis"
                                    : tab.label}
                            </button>
                        )}
                    </For>
                </nav>
            </Show>
        </div>
    );
};

export default App;
