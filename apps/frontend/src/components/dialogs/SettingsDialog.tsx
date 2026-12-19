import { Icon } from "solid-heroicons";
import { questionMarkCircle } from "solid-heroicons/solid-mini";
import { Show } from "solid-js";
import { ButtonGroup, ButtonGroupOption } from "../common/ButtonGroup";
import { Switch } from "../common/Switch";
import {
    RiskLevel,
    displayNameByRiskLevel,
} from "@lockin/core/src/risk/risk-level";
import { useUser } from "../../contexts/UserContext";
import { useMedia } from "../../hooks/useMedia";
import {
    DraftTablePlacement,
    StatsSite,
} from "@lockin/core/src/models/user/Config";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "../common/Dialog";
import { FAQDialog } from "./FAQDialog";
import { Button } from "../common/Button";
import { checkForUpdate } from "../../utils/updater";
import { CoachlessAccount } from "../CoachlessAccount";
import { resetOverlayLayout } from "../../overlay/overlay-settings";

export default function SettingsDialog() {
    const { isDesktop } = useMedia();
    const { config, setConfig } = useUser();

    const riskLevelOptions: ButtonGroupOption<RiskLevel>[] = RiskLevel.map(
        (level) => ({
            value: level,
            label: displayNameByRiskLevel[level],
        }),
    );

    const draftTablePlacementOptions = [
        {
            value: DraftTablePlacement.Bottom,
            label: "Bottom",
        },
        {
            value: DraftTablePlacement.InPlace,
            label: "In Place",
        },
        {
            value: DraftTablePlacement.Hidden,
            label: "Hidden",
        },
    ];

    const statsSiteOptions = [
        {
            value: "lolalytics",
            label: "lolalytics",
        },
        {
            value: "u.gg",
            label: "u.gg",
        },
        {
            value: "op.gg",
            label: "op.gg",
        },
    ] as const;

    return (
        <DialogContent>
            <DialogHeader>
                <DialogTitle>Settings</DialogTitle>
            </DialogHeader>
            <div>
                <h3 class="eyebrow pt-2 mb-1 border-t border-white/[0.05] first:border-0 first:pt-0">
                    Draft
                </h3>
                <div class="flex space-x-16 items-center justify-between mt-2">
                    <span class="text-sm text-neutral-200">
                        Ignore individual champion winrates
                    </span>
                    <Switch
                        checked={config.ignoreChampionWinrates}
                        onChange={() =>
                            setConfig({
                                ignoreChampionWinrates:
                                    !config.ignoreChampionWinrates,
                            })
                        }
                    />
                </div>
                <div class="flex items-center mt-1 mb-1 gap-1">
                    <span class="text-sm text-neutral-200 block">
                        Risk level
                    </span>
                    <Dialog>
                        <DialogTrigger>
                            <Icon
                                path={questionMarkCircle}
                                class="w-5 inline text-neutral-400 -mt-1"
                            />
                        </DialogTrigger>
                        <FAQDialog />
                    </Dialog>
                </div>
                <ButtonGroup
                    options={riskLevelOptions}
                    selected={config.riskLevel}
                    size="sm"
                    onChange={(value: RiskLevel) =>
                        setConfig({
                            riskLevel: value,
                        })
                    }
                />
            </div>
            <div>
                <h3 class="eyebrow pt-2 mb-1 border-t border-white/[0.05] first:border-0 first:pt-0">
                    UI
                </h3>
                <div class="flex space-x-8 items-center justify-between mt-2">
                    <span class="text-sm text-neutral-200">
                        Place favourites at top of suggestions
                    </span>
                    <Switch
                        checked={config.showFavouritesAtTop}
                        onChange={() =>
                            setConfig({
                                showFavouritesAtTop:
                                    !config.showFavouritesAtTop,
                            })
                        }
                    />
                </div>

                <Show when={isDesktop}>
                    <div class="flex flex-col gap-1 mt-2">
                        <span class="text-sm text-neutral-200">
                            Place banned champion suggestions at
                        </span>
                        <ButtonGroup
                            options={draftTablePlacementOptions}
                            selected={config.banPlacement}
                            size="sm"
                            onChange={(v) =>
                                setConfig({
                                    banPlacement: v,
                                })
                            }
                        />
                    </div>
                    <div class="flex flex-col gap-1 mt-2">
                        <span class="text-sm text-neutral-200">
                            Place unowned champion suggestions at
                        </span>
                        <ButtonGroup
                            options={[
                                {
                                    value: DraftTablePlacement.Bottom,
                                    label: "Bottom",
                                },
                                {
                                    value: DraftTablePlacement.InPlace,
                                    label: "In Place",
                                },
                                {
                                    value: DraftTablePlacement.Hidden,
                                    label: "Hidden",
                                },
                            ]}
                            size="sm"
                            selected={config.unownedPlacement}
                            onChange={(v) =>
                                setConfig({
                                    unownedPlacement: v,
                                })
                            }
                        />
                    </div>
                </Show>

                <div class="flex space-x-8 items-center justify-between mt-2">
                    <span class="text-sm text-neutral-200">
                        Show advanced winrates
                    </span>
                    <Switch
                        checked={config.showAdvancedWinrates}
                        onChange={() =>
                            setConfig({
                                showAdvancedWinrates:
                                    !config.showAdvancedWinrates,
                            })
                        }
                    />
                </div>
            </div>

            <Show when={isDesktop}>
                <div>
                    <h3 class="eyebrow pt-2 mb-1 border-t border-white/[0.05] first:border-0 first:pt-0">
                        League Client
                    </h3>
                    <div class="flex space-x-16 items-center justify-between mt-2">
                        <span class="text-sm text-neutral-200">
                            Disable league client integration
                        </span>
                        <Switch
                            checked={config.disableLeagueClientIntegration}
                            onChange={() =>
                                setConfig({
                                    disableLeagueClientIntegration:
                                        !config.disableLeagueClientIntegration,
                                })
                            }
                        />
                    </div>
                </div>
                <div>
                    <h3 class="eyebrow pt-2 mb-1 border-t border-white/[0.05] first:border-0 first:pt-0">
                        In-game overlay
                    </h3>
                    <div class="flex space-x-16 items-center justify-between mt-2">
                        <span class="text-sm text-neutral-200">
                            Show the overlay in game
                        </span>
                        <Switch
                            checked={config.overlayEnabled}
                            onChange={() =>
                                setConfig({
                                    overlayEnabled: !config.overlayEnabled,
                                })
                            }
                        />
                    </div>
                    <Show when={config.overlayEnabled}>
                        <div class="flex space-x-16 items-center justify-between mt-2">
                            <span class="text-sm text-neutral-200">
                                Stats panel (CS/min, gold/min, KP, KDA, level)
                            </span>
                            <Switch
                                checked={config.overlayShowStats}
                                onChange={() =>
                                    setConfig({
                                        overlayShowStats:
                                            !config.overlayShowStats,
                                    })
                                }
                            />
                        </div>
                        <div class="flex space-x-16 items-center justify-between mt-2">
                            <span class="text-sm text-neutral-200">
                                Gold in items while holding Tab
                            </span>
                            <Switch
                                checked={config.overlayShowGold}
                                onChange={() =>
                                    setConfig({
                                        overlayShowGold:
                                            !config.overlayShowGold,
                                    })
                                }
                            />
                        </div>
                        <div class="flex space-x-8 items-center justify-between mt-2">
                            <span class="text-xs text-neutral-400">
                                Hold Tab and drag a panel to move it; scroll to
                                resize. Borderless or windowed mode only.
                            </span>
                            <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => void resetOverlayLayout()}
                            >
                                Reset positions
                            </Button>
                        </div>
                    </Show>
                </div>
                <div>
                    <h3 class="eyebrow pt-2 mb-1 border-t border-white/[0.05] first:border-0 first:pt-0">
                        Coachless
                    </h3>
                    <CoachlessAccount />
                </div>
                <div>
                    <h3 class="eyebrow pt-2 mb-1 border-t border-white/[0.05] first:border-0 first:pt-0">
                        Updates
                    </h3>
                    <div class="flex space-x-16 items-center justify-between mt-2">
                        <span class="text-sm text-neutral-200">
                            Lock-In v{APP_VERSION}
                        </span>
                        <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => checkForUpdate({ silent: false })}
                        >
                            Check for updates
                        </Button>
                    </div>
                </div>
            </Show>

            <div>
                <h3 class="eyebrow pt-2 mb-1 border-t border-white/[0.05] first:border-0 first:pt-0">
                    Misc
                </h3>
                <div class="flex flex-col gap-1 mt-2">
                    <span class="text-sm text-neutral-200">
                        Favourite builds site
                    </span>
                    <ButtonGroup
                        options={statsSiteOptions}
                        selected={config.defaultStatsSite}
                        size="sm"
                        onChange={(value: StatsSite) =>
                            setConfig({
                                defaultStatsSite: value,
                            })
                        }
                    />
                </div>
            </div>
        </DialogContent>
    );
}
