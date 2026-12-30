import { ChampSelectAutoFocus } from "./components/ChampSelectAutoFocus";
import { PoolComfortSync } from "./pool-comfort/PoolComfortSync";
import { OverlayLauncher } from "./overlay/OverlayLauncher";
import { ChampSelectPanel } from "./champ-select/ChampSelectPanel";
import { DataFreshnessSync } from "./data-freshness/DataFreshnessSync";
import { AramSync } from "./aram/AramSync";
import { useAbyssLive } from "./aram/useAram";
import { LoadingBoardSync } from "./players/LoadingBoardSync";
import { PlayersSync } from "./players/PlayersSync";
import { DecisionLogSync } from "./decision-log/DecisionLogSync";
import { Icon } from "solid-heroicons";
import {
    Component,
    createEffect,
    createMemo,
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
import { Backdrop } from "./shell/Backdrop";
import { DraftStrips } from "./shell/DraftStrips";
import { GamePlanLine } from "./shell/GamePlanLine";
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
import { MyGamesView } from "./components/views/games/MyGamesView";
import { AramView } from "./components/views/aram/AramView";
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
                                    <div class="py-2 px-2 lg:p-0 h-full overflow-y-hidden flex flex-col w-full">
                                        <MobileTeamStrip />
                                        <Show
                                            when={
                                                draftEmpty() &&
                                                clientState() !==
                                                    ClientState.InChampSelect
                                            }
                                        >
                                            <p class="shrink-0 text-sm leading-relaxed text-neutral-400 mb-2 px-1">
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
                                    <div class="py-3 px-2 lg:p-0 h-full overflow-y-auto">
                                        <div class="max-w-[100rem]">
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
                                    when={currentDraftView().type === "games"}
                                >
                                    <MyGamesView />
                                </Match>
                                <Match
                                    when={currentDraftView().type === "aram"}
                                >
                                    <AramView />
                                </Match>
                            </Switch>
                        </div>
                    </Match>
                </Switch>
            </div>
        );
    };

    // Only while it is of use: in an ARAM lobby, champion select or game, or
    // when opened from the menu.
    const abyssLive = useAbyssLive();
    const aramTabShown = createMemo(
        () => abyssLive() || currentDraftView().type === "aram",
    );
    const viewTabs = () =>
        [
            { label: "Draft", value: "draft" },
            { label: "Analysis", value: "analysis" },
            // Fork: builds hold the Coachless WPA panel, so always show them.
            { label: "Builds", value: "builds" },
            // The game store and the ARAM data need the desktop app.
            ...(isDesktop
                ? ([{ label: "My games", value: "games" }] as const)
                : []),
            ...(isDesktop && aramTabShown()
                ? ([{ label: "ARAM", value: "aram" }] as const)
                : []),
        ] as const;

    const Workspace = (props: { class?: string; gamePlan?: boolean }) => (
        <section
            class={cn(
                "@container flex flex-col min-h-0 min-w-0 overflow-hidden",
                props.class,
            )}
            aria-label="Workspace"
        >
            <Show when={props.gamePlan}>
                <GamePlanLine class="mb-2 shrink-0" />
            </Show>
            <MainView />
        </section>
    );

    return (
        <div
            class="h-screen flex flex-col"
            style={{
                height: "calc(var(--vh, 1vh) * 100)",
            }}
        >
            <Backdrop />
            <UpdateDialog />
            <ChampSelectAutoFocus />
            <PoolComfortSync />
            <OverlayLauncher />
            <DataFreshnessSync />
            <DecisionLogSync />
            <AramSync />
            <PlayersSync />
            <LoadingBoardSync />
            <Dialog open={showFAQ()} onOpenChange={setShowFAQ}>
                <FAQDialog />
            </Dialog>
            <header class="relative z-10 grid h-14 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3 px-3">
                <div class="flex items-center gap-4 min-w-0">
                    <h1 class="flex items-center gap-2 select-none shrink-0">
                        <span
                            class="grid place-items-center w-7 h-7 rounded-[9px] bg-amber-300 text-neutral-950"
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
                <Show when={!isMobileLayout()} fallback={<span />}>
                    <WorkspaceBar
                        tabs={viewTabs()}
                        selected={currentDraftView().type}
                        onChange={(type) => setCurrentDraftView({ type })}
                    />
                </Show>
                <div class="flex items-center justify-end gap-2">
                    <dl
                        class="hidden xl:flex items-center gap-4 px-2 text-sm whitespace-nowrap"
                        title={`Draft data updated ${timeAgo()}`}
                    >
                        <div class="flex items-center gap-1.5">
                            <dt class="text-xs text-neutral-300">Patch</dt>
                            <dd class="tnum text-neutral-100">
                                {formatPatch(dataset()?.version)}
                            </dd>
                        </div>
                        <div class="hidden min-[1440px]:flex items-center gap-1.5">
                            <dt class="text-xs text-neutral-300">Data</dt>
                            <dd class="text-neutral-100">{timeAgo()}</dd>
                        </div>
                    </dl>
                    <LolClientStatusBadge />
                    <div class="flex items-center">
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
                            onOpenAram={
                                isDesktop
                                    ? () =>
                                          setCurrentDraftView({ type: "aram" })
                                    : undefined
                            }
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
                            <main class="h-full min-h-0 flex flex-col overflow-hidden gap-3 px-3 pb-3">
                                <DraftStrips />
                                <Workspace class="flex-1" />
                            </main>
                        }
                    >
                        <main
                            class="h-full min-h-0 grid overflow-hidden gap-3 px-3 pb-3"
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
                            <Workspace gamePlan />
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
                <nav class="card rounded-none! flex pb-[env(safe-area-inset-bottom)]">
                    <For each={viewTabs()}>
                        {(tab) => (
                            <button
                                data-view-tab={tab.value}
                                class={cn(
                                    "relative flex-1 h-12 text-base font-medium text-neutral-400 transition-colors hover:text-neutral-200 ",
                                    currentDraftView().type === tab.value &&
                                        "font-semibold text-neutral-50 hover:text-neutral-50 after:absolute after:inset-x-3 after:inset-y-2 after:-z-10 after:rounded-full after:bg-white/[0.14]",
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
