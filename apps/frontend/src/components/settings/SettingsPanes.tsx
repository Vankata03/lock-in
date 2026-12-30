import { Icon } from "solid-heroicons";
import { questionMarkCircle } from "solid-heroicons/solid-mini";
import { Show } from "solid-js";
import {
    RiskLevel,
    displayNameByRiskLevel,
} from "@lockin/core/src/risk/risk-level";
import {
    DraftTablePlacement,
    OverlayPanelMode,
    StatsSite,
    TeamLayout,
} from "@lockin/core/src/models/user/Config";
import { useUser } from "../../contexts/UserContext";
import { useMedia } from "../../hooks/useMedia";
import { checkForUpdate } from "../../utils/updater";
import { resetOverlayLayout } from "../../overlay/overlay-settings";
import { ButtonGroup, ButtonGroupOption } from "../common/ButtonGroup";
import { Switch } from "../common/Switch";
import { Button } from "../common/Button";
import { Dialog, DialogTrigger } from "../common/Dialog";
import { FAQDialog } from "../dialogs/FAQDialog";
import { CoachlessAccount } from "../CoachlessAccount";
import { RiotKey } from "./RiotKey";
import {
    SettingsGroup,
    SettingsPane,
    SettingsRow,
    SettingsRowText,
} from "./SettingsPrimitives";

const riskLevelOptions: ButtonGroupOption<RiskLevel>[] = RiskLevel.map(
    (level) => ({
        value: level,
        label: displayNameByRiskLevel[level],
    }),
);

const placementOptions = [
    { value: DraftTablePlacement.Bottom, label: "Bottom" },
    { value: DraftTablePlacement.InPlace, label: "In place" },
    { value: DraftTablePlacement.Hidden, label: "Hidden" },
] as const;

const teamLayoutOptions = [
    { value: "top", label: "Portraits on top" },
    { value: "sides", label: "Columns on the sides" },
] as const;

const panelModeOptions = [
    { value: "always", label: "Always" },
    { value: "tab", label: "While Tab is held" },
    { value: "off", label: "Off" },
] as const;

const statsSiteOptions = [
    { value: "lolalytics", label: "lolalytics" },
    { value: "u.gg", label: "u.gg" },
    { value: "op.gg", label: "op.gg" },
] as const;

export function AnalysisPane() {
    const { config, setConfig } = useUser();

    return (
        <SettingsPane
            id="settings-analysis"
            title="Draft analysis"
            intro="How Lock-In scores a team when it ranks the champions you could pick."
        >
            <SettingsGroup>
                <SettingsRow
                    inline
                    label="Ignore champion win rates"
                    keywords="base winrate champion score draft"
                    description="Score drafts on duos and matchups only, leaving out each champion's own win rate."
                >
                    {(ids) => (
                        <Switch
                            aria-labelledby={ids.labelId}
                            aria-describedby={ids.descriptionId}
                            checked={config.ignoreChampionWinrates}
                            onChange={() =>
                                setConfig({
                                    ignoreChampionWinrates:
                                        !config.ignoreChampionWinrates,
                                })
                            }
                        />
                    )}
                </SettingsRow>
                <SettingsRow
                    stacked
                    label="Risk level"
                    keywords="sample size small games confidence prior trust"
                    description="How much to trust duos and matchups with few games. Higher finds niche counters but is less reliable."
                    labelAddon={
                        <Dialog>
                            <DialogTrigger
                                aria-label="How the risk level works"
                                class="grid h-6 w-6 place-items-center rounded-md text-neutral-500 transition hover:bg-white/[0.06] hover:text-neutral-200"
                            >
                                <Icon path={questionMarkCircle} class="h-4" />
                            </DialogTrigger>
                            <FAQDialog />
                        </Dialog>
                    }
                >
                    {(ids) => (
                        <ButtonGroup
                            aria-labelledby={ids.labelId}
                            aria-describedby={ids.descriptionId}
                            class="max-w-full flex-wrap"
                            options={riskLevelOptions}
                            selected={config.riskLevel}
                            size="sm"
                            onChange={(value: RiskLevel) =>
                                setConfig({ riskLevel: value })
                            }
                        />
                    )}
                </SettingsRow>
            </SettingsGroup>
        </SettingsPane>
    );
}

export function SuggestionsPane() {
    const { isDesktop } = useMedia();
    const { config, setConfig } = useUser();

    return (
        <SettingsPane
            id="settings-suggestions"
            title="Pick suggestions"
            intro="What the suggestion table shows, and in which order."
        >
            <SettingsGroup title="Order">
                <SettingsRow
                    inline
                    label="Favourites first"
                    keywords="favorites pinned order sort"
                    description="Pin your favourite champions to the top of the suggestions."
                >
                    {(ids) => (
                        <Switch
                            aria-labelledby={ids.labelId}
                            aria-describedby={ids.descriptionId}
                            checked={config.showFavouritesAtTop}
                            onChange={() =>
                                setConfig({
                                    showFavouritesAtTop:
                                        !config.showFavouritesAtTop,
                                })
                            }
                        />
                    )}
                </SettingsRow>
                <Show when={isDesktop}>
                    <SettingsRow
                        label="Banned champions"
                        keywords="bans ban placement order hidden"
                        description="Where champions that are already banned appear in the list."
                    >
                        {(ids) => (
                            <ButtonGroup
                                aria-labelledby={ids.labelId}
                                aria-describedby={ids.descriptionId}
                                class="max-w-full flex-wrap"
                                options={placementOptions}
                                selected={config.banPlacement}
                                size="sm"
                                onChange={(v) => setConfig({ banPlacement: v })}
                            />
                        )}
                    </SettingsRow>
                    <SettingsRow
                        label="Unowned champions"
                        keywords="owned not owned placement order hidden"
                        description="Where champions you don't own appear in the list."
                    >
                        {(ids) => (
                            <ButtonGroup
                                aria-labelledby={ids.labelId}
                                aria-describedby={ids.descriptionId}
                                class="max-w-full flex-wrap"
                                options={placementOptions}
                                selected={config.unownedPlacement}
                                size="sm"
                                onChange={(v) =>
                                    setConfig({ unownedPlacement: v })
                                }
                            />
                        )}
                    </SettingsRow>
                </Show>
            </SettingsGroup>

            <SettingsGroup title="Table">
                <SettingsRow
                    inline
                    label="Advanced win rates"
                    keywords="winrates columns matchups champions table"
                    description="Add separate Champions and Matchups columns next to the overall rating."
                >
                    {(ids) => (
                        <Switch
                            aria-labelledby={ids.labelId}
                            aria-describedby={ids.descriptionId}
                            checked={config.showAdvancedWinrates}
                            onChange={() =>
                                setConfig({
                                    showAdvancedWinrates:
                                        !config.showAdvancedWinrates,
                                })
                            }
                        />
                    )}
                </SettingsRow>
                <SettingsRow
                    label="Builds site"
                    keywords="stats site lolalytics u.gg op.gg links external"
                    description="The site that champion build links open on."
                >
                    {(ids) => (
                        <ButtonGroup
                            aria-labelledby={ids.labelId}
                            aria-describedby={ids.descriptionId}
                            class="max-w-full flex-wrap"
                            options={statsSiteOptions}
                            selected={config.defaultStatsSite}
                            size="sm"
                            onChange={(value: StatsSite) =>
                                setConfig({ defaultStatsSite: value })
                            }
                        />
                    )}
                </SettingsRow>
            </SettingsGroup>
        </SettingsPane>
    );
}

export function AppearancePane() {
    const { config, setConfig } = useUser();

    return (
        <SettingsPane
            id="settings-appearance"
            title="Appearance"
            intro="How the main window is laid out."
        >
            <SettingsGroup title="Layout">
                <SettingsRow
                    label="Team layout"
                    keywords="layout teams picks portraits strips sidebar columns sides top"
                    description="Show both teams as portraits above the workspace, or as columns on its left and right. Narrow windows always use the compact layout."
                >
                    {(ids) => (
                        <ButtonGroup
                            aria-labelledby={ids.labelId}
                            aria-describedby={ids.descriptionId}
                            class="max-w-full flex-wrap"
                            options={teamLayoutOptions}
                            selected={config.teamLayout}
                            size="sm"
                            onChange={(value: TeamLayout) =>
                                setConfig({ teamLayout: value })
                            }
                        />
                    )}
                </SettingsRow>
            </SettingsGroup>
        </SettingsPane>
    );
}

/** Desktop only. */
export function ConnectionsPane() {
    const { config, setConfig } = useUser();

    return (
        <SettingsPane
            id="settings-connections"
            title="Connections"
            intro="The League client and the accounts Lock-In reads data from."
        >
            <SettingsGroup title="League client">
                <SettingsRow
                    inline
                    label="Turn off client integration"
                    keywords="lcu league client champ select disable sync import"
                    description="Stop reading champ select from the League client. You enter picks and bans by hand."
                >
                    {(ids) => (
                        <Switch
                            aria-labelledby={ids.labelId}
                            aria-describedby={ids.descriptionId}
                            checked={config.disableLeagueClientIntegration}
                            onChange={() =>
                                setConfig({
                                    disableLeagueClientIntegration:
                                        !config.disableLeagueClientIntegration,
                                })
                            }
                        />
                    )}
                </SettingsRow>
            </SettingsGroup>
            <SettingsGroup title="Accounts">
                <CoachlessAccount />
                <RiotKey />
            </SettingsGroup>
        </SettingsPane>
    );
}

/** Rows nested under "Show the overlay"; it also matches their text. */
const OVERLAY_ROWS = {
    loading: {
        label: "Players on the loading screen",
        description:
            "While the game loads, show the rank, recent games and champion record of all ten players. Hold Tab to see the game's own loading screen.",
        keywords: "loading screen rank win rate mastery duo players hud",
    },
    stats: {
        label: "Stats panel",
        description:
            "CS per minute, gold per minute, kill participation, KDA and level.",
        keywords: "tab always off cs gold kp kda level hud",
    },
    gold: {
        label: "Item gold on Tab",
        description:
            "While you hold Tab, show the gold in items on the scoreboard: each team's total and the difference in each row. Lock-In finds the scoreboard on your screen, so the numbers follow it when you move it. The image is not saved or sent.",
        keywords: "scoreboard tab gold items screen reading hud",
    },
    items: {
        label: "Next items",
        description:
            "Up to three options for your next item with their WPA, what they still cost and whether they fit the enemy team.",
        keywords: "scoreboard tab always off item build wpa buy hud",
    },
    timers: {
        label: "Objective timers",
        description:
            "Count down to the next dragon and the next Voidgrubs, Rift Herald or Baron.",
        keywords:
            "tab always off dragon baron herald grubs elder timer objective hud",
    },
    augments: {
        label: "Augment tiers",
        description:
            "In ARAM: Mayhem, show a tier from S to D on each augment you are offered. Lock-In reads the card titles from your screen while the game has focus. The image is not saved or sent.",
        keywords: "aram mayhem augment tier screen reading ocr hud",
    },
    positions: {
        label: "Panel positions",
        description:
            "Hold Tab and drag a panel to move it; scroll over it to resize. The gold on the scoreboard places itself.",
        keywords: "reset layout move drag resize hud",
    },
} satisfies Record<string, SettingsRowText>;

/** Desktop only. */
export function OverlayPane() {
    const { config, setConfig } = useUser();

    return (
        <SettingsPane
            id="settings-overlay"
            title="In-game overlay"
            intro="Panels drawn over the game. Needs borderless or windowed mode."
        >
            <SettingsGroup>
                <SettingsRow
                    inline
                    label="Show the overlay"
                    childRows={Object.values(OVERLAY_ROWS)}
                    keywords="in-game overlay game hud"
                    description="Draw Lock-In's panels on top of League while you play."
                >
                    {(ids) => (
                        <Switch
                            aria-labelledby={ids.labelId}
                            aria-describedby={ids.descriptionId}
                            checked={config.overlayEnabled}
                            onChange={() =>
                                setConfig({
                                    overlayEnabled: !config.overlayEnabled,
                                })
                            }
                        />
                    )}
                </SettingsRow>
            </SettingsGroup>
            <Show when={config.overlayEnabled}>
                <SettingsGroup title="Panels">
                    <SettingsRow inline {...OVERLAY_ROWS.loading}>
                        {(ids) => (
                            <Switch
                                aria-labelledby={ids.labelId}
                                aria-describedby={ids.descriptionId}
                                checked={config.overlayShowLoading}
                                onChange={() =>
                                    setConfig({
                                        overlayShowLoading:
                                            !config.overlayShowLoading,
                                    })
                                }
                            />
                        )}
                    </SettingsRow>
                    <SettingsRow {...OVERLAY_ROWS.stats}>
                        {(ids) => (
                            <ButtonGroup
                                aria-labelledby={ids.labelId}
                                aria-describedby={ids.descriptionId}
                                options={panelModeOptions}
                                selected={config.overlayStats}
                                size="sm"
                                onChange={(value: OverlayPanelMode) =>
                                    setConfig({ overlayStats: value })
                                }
                            />
                        )}
                    </SettingsRow>
                    <SettingsRow inline {...OVERLAY_ROWS.gold}>
                        {(ids) => (
                            <Switch
                                aria-labelledby={ids.labelId}
                                aria-describedby={ids.descriptionId}
                                checked={config.overlayShowGold}
                                onChange={() =>
                                    setConfig({
                                        overlayShowGold:
                                            !config.overlayShowGold,
                                    })
                                }
                            />
                        )}
                    </SettingsRow>
                    <SettingsRow {...OVERLAY_ROWS.items}>
                        {(ids) => (
                            <ButtonGroup
                                aria-labelledby={ids.labelId}
                                aria-describedby={ids.descriptionId}
                                options={panelModeOptions}
                                selected={config.overlayItems}
                                size="sm"
                                onChange={(value: OverlayPanelMode) =>
                                    setConfig({ overlayItems: value })
                                }
                            />
                        )}
                    </SettingsRow>
                    <SettingsRow {...OVERLAY_ROWS.timers}>
                        {(ids) => (
                            <ButtonGroup
                                aria-labelledby={ids.labelId}
                                aria-describedby={ids.descriptionId}
                                options={panelModeOptions}
                                selected={config.overlayTimers}
                                size="sm"
                                onChange={(value: OverlayPanelMode) =>
                                    setConfig({ overlayTimers: value })
                                }
                            />
                        )}
                    </SettingsRow>
                    <SettingsRow inline {...OVERLAY_ROWS.augments}>
                        {(ids) => (
                            <Switch
                                aria-labelledby={ids.labelId}
                                aria-describedby={ids.descriptionId}
                                checked={config.overlayShowAugments}
                                onChange={() =>
                                    setConfig({
                                        overlayShowAugments:
                                            !config.overlayShowAugments,
                                    })
                                }
                            />
                        )}
                    </SettingsRow>
                    <SettingsRow {...OVERLAY_ROWS.positions}>
                        {(ids) => (
                            <Button
                                variant="secondary"
                                aria-describedby={ids.descriptionId}
                                onClick={() => void resetOverlayLayout()}
                            >
                                Reset positions
                            </Button>
                        )}
                    </SettingsRow>
                </SettingsGroup>
            </Show>
        </SettingsPane>
    );
}

export function AboutPane() {
    const { isDesktop } = useMedia();

    return (
        <SettingsPane
            id="settings-about"
            title="About Lock-In"
            intro="A League companion for champion select, builds and the game itself."
        >
            <SettingsGroup>
                <SettingsRow
                    label={`Version ${APP_VERSION}`}
                    keywords="about update updates release check"
                    description={
                        isDesktop
                            ? "Updates come from Lock-In's GitHub releases."
                            : "Update checks run in the desktop app."
                    }
                >
                    {isDesktop
                        ? (ids) => (
                              <Button
                                  variant="secondary"
                                  aria-describedby={ids.labelId}
                                  onClick={() =>
                                      checkForUpdate({ silent: false })
                                  }
                              >
                                  Check for updates
                              </Button>
                          )
                        : undefined}
                </SettingsRow>
            </SettingsGroup>
        </SettingsPane>
    );
}
