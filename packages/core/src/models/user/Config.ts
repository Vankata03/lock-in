import type { FocusGoal } from "../../progress/progress";
import { RiskLevel } from "../../risk/risk-level";

export type StatsSite = "op.gg" | "u.gg" | "lolalytics";

export const DraftTablePlacement = {
    Bottom: "bottom",
    Hidden: "hidden",
    InPlace: "in-place",
} as const;
type DraftTablePlacement =
    (typeof DraftTablePlacement)[keyof typeof DraftTablePlacement];

/** Where the two teams sit around the workspace on a wide window. */
export type TeamLayout = "top" | "sides";

/** When an overlay panel shows: all the time, while Tab is held, or never. */
export type OverlayPanelMode = "always" | "tab" | "off";

export type LockInConfig = {
    // DRAFT ANALYSIS
    ignoreChampionWinrates: boolean;
    riskLevel: RiskLevel;
    minGames: number;
    analyzeHovers: boolean;

    // DRAFT SUGGESTIONS
    showFavouritesAtTop: boolean;
    banPlacement: DraftTablePlacement;
    unownedPlacement: DraftTablePlacement;
    showAdvancedWinrates: boolean;
    teamLayout: TeamLayout;
    language: string;

    // MISC
    defaultStatsSite: StatsSite;
    enableBetaFeatures: boolean;

    // LOL CLIENT
    disableLeagueClientIntegration: boolean;

    // IN-GAME OVERLAY
    overlayEnabled: boolean;
    /** Ranks and win rates of all ten players over the loading screen. */
    overlayShowLoading: boolean;
    /** CS/min, gold/min, KP, KDA and level. */
    overlayStats: OverlayPanelMode;
    /** Gold in items while Tab is held. */
    overlayShowGold: boolean;
    /** Options for the next item, with WPA and Enemy Fit. */
    overlayItems: OverlayPanelMode;
    /** Dragon and Baron pit countdowns. */
    overlayTimers: OverlayPanelMode;
    /** Reads offered ARAM: Mayhem augments from the screen and shows their tier. */
    overlayShowAugments: boolean;

    // MY GAMES
    /** Shown in the My games view and in the overlay's stats panel. */
    focusGoal: FocusGoal | null;
};
