import { ChampSelectAutoFocus } from "./components/ChampSelectAutoFocus";
import { PoolComfortSync } from "./pool-comfort/PoolComfortSync";
import { OverlayLauncher } from "./overlay/OverlayLauncher";
import { ChampSelectPanel } from "./champ-select/ChampSelectPanel";
import { DataFreshnessSync } from "./data-freshness/DataFreshnessSync";
import { MayhemSync } from "./mayhem/MayhemSync";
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
import { DraftStrips } from "./shell/DraftStrips";
import { TeamSidebar } from "./components/draft/TeamSidebar";
import { WorkspaceBar } from "./shell/WorkspaceBar";
import { MobileTeamStrip } from "./components/draft/MobileTeamStrip";
import { cog_6Tooth } from "solid-heroicons/solid";
import AnalysisView from "./components/views/analysis/AnalysisView";
import { LolClientStatusBadge } from "./components/draft/LolClientStatusBadge";
import { ClientState, useLolClient } from "./contexts/LolClientContext";
import { FilterMenu } from "./components/draft/FilterMenu";
import { formatDistance } from "date-fns";
import { BuildsView } from "./components/views/builds/BuildsView";
import { MatchupView } from "./components/views/matchup/MatchupView";
import { MyGamesView } from "./components/views/games/MyGamesView";
import { MayhemView } from "./components/views/mayhem/MayhemView";
import { useDraftView } from "./contexts/DraftViewContext";
import { useUser } from "./contexts/UserContext";
import { useDataset } from "./contexts/DatasetContext";
import { LoadingIcon } from "./components/icons/LoadingIcon";
import { DialogTrigger, Dialog } from "./components/common/Dialog";
import SettingsDialog from "./components/dialogs/SettingsDialog";
import { FAQDialog } from "./components/dialogs/FAQDialog";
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
                                    <div class="py-2 px-2 lg:px-3 h-full overflow-y-hidden flex flex-col w-full">
                                        <MobileTeamStrip />
                                        <Show
                                            when={
                                                draftEmpty() &&
                                                clientState() !==
                                                    ClientState.InChampSelect
                                            }
                                        >
                                            <p class="shrink-0 text-sm leading-relaxed text-neutral-400 mb-2 border-l-2 border-amber-300/70 bg-white/[0.02] pl-3 pr-3 py-1.5">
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
                                        <div class="shrink-0 mb-2 flex items-center gap-1.5">
                                            <Search />
                                            <div class="hidden @3xl:flex">
                                                <TeamSelector />
                                            </div>
                                            <RoleFilter class="hidden @3xl:inline-flex" />
                                            <div class="hidden @3xl:inline-flex items-center gap-1.5">
                                                <FilterMenu />
                                                <Show when={isDesktop}>
                                                    <AnalyzeHoverToggle />
                                                </Show>
                                            </div>
                                        </div>
                                        <div class="flex items-center justify-end mb-2 gap-1.5 @3xl:hidden">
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
                                    <div class="py-3 px-2 lg:px-3 h-full overflow-y-auto">
                                        <div class="max-w-[90rem]">
                                            <AnalysisView />
                                        </div>
                                    </div>
                                </Match>
                                <Match
                                    when={currentDraftView().type === "builds"}
                                >
                                    <BuildsView />
                                </Match>
                                <Match
                                    when={currentDraftView().type === "matchup"}
                                >
                                    <MatchupView />
                                </Match>
                                <Match
                                    when={currentDraftView().type === "games"}
                                >
                                    <MyGamesView />
                                </Match>
                                <Match
                                    when={currentDraftView().type === "mayhem"}
                                >
                                    <MayhemView />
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
            { label: "Matchup", value: "matchup" },
            // The game store and the Mayhem data need the desktop app.
            ...(isDesktop
                ? ([
                      { label: "My games", value: "games" },
                      { label: "Mayhem", value: "mayhem" },
                  ] as const)
                : []),
        ] as const;

    const Workspace = (props: { class?: string }) => (
        <section
            class={cn(
                "card @container flex flex-col min-h-0 min-w-0 overflow-hidden",
                props.class,
            )}
            aria-label="Workspace"
        >
            <WorkspaceBar
                tabs={viewTabs()}
                selected={currentDraftView().type}
                onChange={(type) => setCurrentDraftView({ type })}
            />
            <MainView />
        </section>
    );

    return (
        <div
            class="h-screen flex flex-col bg-canvas"
            style={{
                height: "calc(var(--vh, 1vh) * 100)",
            }}
        >
            <UpdateDialog />
            <ChampSelectAutoFocus />
            <PoolComfortSync />
            <OverlayLauncher />
            <DataFreshnessSync />
            <DecisionLogSync />
            <MayhemSync />
            <Dialog open={showFAQ()} onOpenChange={setShowFAQ}>
                <FAQDialog />
            </Dialog>
            <header class="relative z-10 h-11 pl-2 pr-1.5 flex items-center justify-between gap-3 shrink-0 border-b border-line bg-primary">
                <div class="flex items-center gap-4 min-w-0">
                    <h1 class="flex items-center gap-2 select-none shrink-0">
                        <span
                            class="grid place-items-center w-6 h-6 rounded-md bg-amber-300 text-neutral-950"
                            aria-hidden="true"
                        >
                            {/* Padlock: the moment you lock in. */}
                            <svg
                                viewBox="0 0 24 24"
                                class="w-4 h-4"
                                fill="none"
                            >
                                <path
                                    d="M8 10.5V8a4 4 0 0 1 8 0v2.5"
                                    stroke="currentColor"
                                    stroke-width="2.4"
                                    stroke-linecap="round"
                                />
                                <rect
                                    x="5"
                                    y="10.5"
                                    width="14"
                                    height="10"
                                    rx="2"
                                    fill="currentColor"
                                />
                            </svg>
                        </span>
                        <span class="display text-xl leading-none text-neutral-50">
                            Lock-In
                        </span>
                    </h1>
                </div>
                <div class="flex items-center gap-1.5">
                    <dl
                        class="hidden md:flex items-center h-7 border border-line rounded-sm divide-x divide-line text-sm"
                        title={`Draft data updated ${timeAgo()}`}
                    >
                        <div class="flex items-center gap-2 px-2.5">
                            <dt class="eyebrow">Patch</dt>
                            <dd class="tnum text-neutral-100">
                                {formatPatch(dataset()?.version)}
                            </dd>
                        </div>
                        <div class="hidden xl:flex items-center gap-2 px-2.5">
                            <dt class="eyebrow">Data</dt>
                            <dd class="text-neutral-300">{timeAgo()}</dd>
                        </div>
                    </dl>
                    <LolClientStatusBadge />
                    <div class="flex items-center pl-1 ml-0.5 border-l border-line">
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
                                <Icon path={cog_6Tooth} class="w-[18px]" />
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
                    <Show
                        when={config.teamLayout === "sides"}
                        fallback={
                            <main class="h-full min-h-0 flex flex-col overflow-hidden gap-1.5 p-1.5">
                                <DraftStrips />
                                <Workspace class="flex-1" />
                            </main>
                        }
                    >
                        <main
                            class="h-full min-h-0 grid overflow-hidden gap-1.5 p-1.5"
                            style={{
                                "grid-template-columns":
                                    "clamp(11.5rem, 17vw, 18.5rem) minmax(0, 1fr) clamp(11.5rem, 17vw, 18.5rem)",
                                "grid-template-rows": "minmax(0, 1fr)",
                            }}
                        >
                            <aside
                                class="min-h-0 min-w-0"
                                aria-label="Your team"
                            >
                                <TeamSidebar team="ally" />
                            </aside>
                            <Workspace />
                            <aside
                                class="min-h-0 min-w-0"
                                aria-label="Enemy team"
                            >
                                <TeamSidebar team="opponent" />
                            </aside>
                        </main>
                    </Show>
                }
            >
                <main class="@container h-full min-h-0 overflow-hidden">
                    <MainView />
                </main>
                <nav class="bg-primary border-t border-line flex pb-[env(safe-area-inset-bottom)]">
                    <For each={viewTabs()}>
                        {(tab) => (
                            <button
                                data-view-tab={tab.value}
                                class={cn(
                                    "relative flex-1 h-12 text-base font-medium text-neutral-400 transition-colors hover:text-neutral-200 border-t-2 border-transparent -mt-px",
                                    currentDraftView().type === tab.value &&
                                        "border-amber-300 text-neutral-50 hover:text-neutral-50",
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
