import { ChampSelectAutoFocus } from "./components/ChampSelectAutoFocus";
import { PoolComfortSync } from "./pool-comfort/PoolComfortSync";
import { InGameWindowLauncher } from "./ingame/InGameWindowLauncher";
import { ChampSelectPanel } from "./champ-select/ChampSelectPanel";
import { DataFreshnessSync } from "./data-freshness/DataFreshnessSync";
import { DecisionLogSync } from "./decision-log/DecisionLogSync";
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
                class="flex-1 overflow-auto overflow-x-hidden h-full flex flex-col"
                style={{
                    "scroll-behavior": "smooth",
                }}
            >
                <Switch>
                    <Match when={isError()}>
                        <div class="flex flex-col justify-center items-center gap-2 h-full text-center px-6">
                            <span class="text-base font-semibold text-neutral-100">
                                Could not load draft data
                            </span>
                            <span class="text-sm text-neutral-400">
                                Check your connection and restart the app.
                            </span>
                        </div>
                    </Match>
                    <Match when={!isLoaded()}>
                        <div class="flex flex-col justify-center items-center gap-3 h-full">
                            <LoadingIcon class="animate-spin h-7 w-7 text-amber-300" />
                            <span class="text-sm text-neutral-400">
                                Loading draft data…
                            </span>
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
                            <ChampSelectPanel />
                            <Switch>
                                <Match
                                    when={currentDraftView().type == "draft"}
                                >
                                    <div class="py-3 lg:py-4 px-3 lg:px-5 h-full overflow-y-hidden flex flex-col w-full max-w-[90rem] mx-auto">
                                        <MobileTeamStrip />
                                        <PickOrderStrip />
                                        <Show
                                            when={
                                                draftEmpty() &&
                                                clientState() !==
                                                    ClientState.InChampSelect
                                            }
                                        >
                                            <p class="shrink-0 text-[13px] leading-relaxed text-neutral-400 mb-3 rounded-xl bg-white/[0.025] ring-1 ring-inset ring-white/[0.05] px-3.5 py-2.5">
                                                Click a champion to put it in
                                                the highlighted slot, then open{" "}
                                                <button
                                                    class="font-medium text-amber-300 hover:underline underline-offset-2"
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
                                        <div class="shrink-0 mb-3 flex items-center gap-2.5">
                                            <Search />
                                            <div class="hidden lg:flex">
                                                <TeamSelector />
                                            </div>
                                            <RoleFilter class="hidden lg:inline-flex" />
                                            <div class="hidden lg:inline-flex items-center gap-1.5">
                                                <FilterMenu />
                                                <Show when={isDesktop}>
                                                    <AnalyzeHoverToggle />
                                                </Show>
                                            </div>
                                        </div>
                                        <div class="flex items-center justify-end mb-3 gap-2 lg:hidden">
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
                                    <div class="py-4 px-3 lg:px-5 h-full overflow-y-auto">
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
            { label: "Analysis", value: "analysis" },
            // Fork: builds hold the Coachless WPA panel, so always show them.
            { label: "Builds", value: "builds" },
        ] as const;

    return (
        <div
            class="h-screen flex flex-col bg-canvas bg-[radial-gradient(60rem_30rem_at_50%_-10rem,rgba(91,147,255,0.07),transparent_70%)]"
            style={{
                height: "calc(var(--vh, 1vh) * 100)",
            }}
        >
            <UpdateDialog />
            <ChampSelectAutoFocus />
            <PoolComfortSync />
            <InGameWindowLauncher />
            <DataFreshnessSync />
            <DecisionLogSync />
            <Dialog open={showFAQ()} onOpenChange={setShowFAQ}>
                <FAQDialog />
            </Dialog>
            <header class="relative z-10 h-14 px-3 lg:px-4 flex items-center justify-between gap-4 shrink-0 border-b border-white/[0.05] bg-canvas/80">
                <div class="flex items-center gap-5 min-w-0">
                    <h1 class="flex items-center gap-2.5 select-none shrink-0">
                        <span
                            class="relative grid place-items-center w-8 h-8 rounded-[10px] bg-gradient-to-br from-amber-200 via-amber-300 to-amber-500 text-neutral-950 shadow-[0_0_0_1px_rgba(255,255,255,0.25)_inset,0_6px_20px_-6px_rgba(244,198,94,0.7)]"
                            aria-hidden="true"
                        >
                            <svg
                                viewBox="0 0 24 24"
                                class="w-[18px] h-[18px]"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="2.4"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                            >
                                <path d="M3 17l5-6 4 3 5-7 4 4" />
                            </svg>
                        </span>
                        <span class="text-[15px] font-semibold tracking-tight leading-none text-neutral-50">
                            WPA Helper
                        </span>
                    </h1>
                    <Show when={!isMobileLayout()}>
                        <ViewTabs
                            tabs={viewTabs()}
                            selected={currentDraftView().type}
                            onChange={(type) => setCurrentDraftView({ type })}
                        />
                    </Show>
                </div>
                <div class="flex items-center gap-2">
                    <div
                        class="hidden md:flex items-center gap-2 text-xs text-neutral-400"
                        title={`Draft data updated ${timeAgo()}`}
                    >
                        <span class="inline-flex items-center gap-1.5 rounded-full bg-white/[0.04] ring-1 ring-inset ring-white/[0.07] h-7 px-2.5 text-neutral-200 tnum">
                            <span class="text-neutral-500">Patch</span>
                            {formatPatch(dataset()?.version)}
                        </span>
                        <span class="hidden xl:inline text-neutral-500">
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
                    <div class="flex items-center gap-0.5 pl-1">
                        <LanguageDropdownMenu />
                        <Dialog
                            open={showSettings()}
                            onOpenChange={setShowSettings}
                        >
                            <DialogTrigger
                                class={cn(
                                    buttonVariants({
                                        variant: "transparent",
                                        size: "icon",
                                    }),
                                )}
                                aria-label="Settings"
                            >
                                <Icon path={cog_6Tooth} class="w-5" />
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
                        class="h-full min-h-0 grid overflow-hidden gap-2 p-2"
                        style={{
                            "grid-template-columns":
                                "clamp(11rem, 18vw, 16.5rem) minmax(0, 1fr) clamp(11rem, 18vw, 16.5rem)",
                            "grid-template-rows": "minmax(0, 1fr)",
                        }}
                    >
                        <TeamSidebar team="ally" />

                        <MainView />

                        <TeamSidebar team="opponent" />
                    </main>
                }
            >
                <main class="h-full min-h-0 overflow-hidden">
                    <MainView />
                </main>
                <nav class="glass border-t border-white/[0.06] flex px-2 pb-[env(safe-area-inset-bottom)]">
                    <For each={viewTabs()}>
                        {(tab) => (
                            <button
                                class={cn(
                                    "relative flex-1 my-1.5 h-10 rounded-xl text-sm font-medium text-neutral-500 transition-colors hover:text-neutral-300",
                                    currentDraftView().type === tab.value &&
                                        "bg-white/[0.07] text-neutral-50 hover:text-neutral-50",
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
                                {tab.label}
                            </button>
                        )}
                    </For>
                </nav>
            </Show>
        </div>
    );
};

export default App;
