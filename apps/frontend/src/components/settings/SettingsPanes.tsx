import { Icon } from "solid-heroicons";
import { questionMarkCircle } from "solid-heroicons/solid-mini";
import { Show } from "solid-js";
import {
    RiskLevel,
    displayNameByRiskLevel,
} from "@lockin/core/src/risk/risk-level";
import {
    DraftTablePlacement,
    StatsSite,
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
import { SettingsGroup, SettingsPane, SettingsRow } from "./SettingsPrimitives";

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
            </SettingsGroup>
        </SettingsPane>
    );
}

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
                    <SettingsRow
                        inline
                        label="Stats panel"
                        description="CS per minute, gold per minute, kill participation, KDA and level."
                    >
                        {(ids) => (
                            <Switch
                                aria-labelledby={ids.labelId}
                                aria-describedby={ids.descriptionId}
                                checked={config.overlayShowStats}
                                onChange={() =>
                                    setConfig({
                                        overlayShowStats:
                                            !config.overlayShowStats,
                                    })
                                }
                            />
                        )}
                    </SettingsRow>
                    <SettingsRow
                        inline
                        label="Item gold on Tab"
                        description="While you hold Tab, show how much gold each player has in items."
                    >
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
                    <SettingsRow
                        label="Panel positions"
                        description="Hold Tab and drag a panel to move it; scroll over it to resize."
                    >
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
                    label={<span class="tnum">Version {APP_VERSION}</span>}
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
