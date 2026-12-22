// Lane matchup guide from OP.GG's public MCP server
// (`lol_get_lane_matchup_guide`). The answer is large; only the short tip and
// the lane verdict are kept. Its matchup item samples are too small to use.
import { Role } from "../models/Role";

export type OpggPosition = "top" | "jungle" | "mid" | "adc" | "support";

export const OPGG_POSITION: Record<Role, OpggPosition> = {
    [Role.Top]: "top",
    [Role.Jungle]: "jungle",
    [Role.Middle]: "mid",
    [Role.Bottom]: "adc",
    [Role.Support]: "support",
};

/**
 * OP.GG's champion name: "Miss Fortune" → "MISS_FORTUNE", "Kai'Sa" → "KAISA",
 * "Nunu & Willump" → "NUNU_WILLUMP". Takes the English display name.
 */
export function opggChampionName(displayName: string) {
    return displayName
        .toUpperCase()
        .replace(/[^A-Z ]/g, "")
        .trim()
        .replace(/ +/g, "_");
}

export type PlayStyle = "aggressive" | "even" | "defensive";

export type OpggMatchup = {
    /** One or two sentences on this exact pair; null when OP.GG has none. */
    tip: string | null;
    /** Who tends to be ahead in lane, by champion name, or "even". */
    laneAdvantage: string | null;
    /** Who tends to get the solo kill, by champion name, or "even". */
    soloKillAdvantage: string | null;
    playStyle: PlayStyle | null;
};

const PLAY_STYLES: readonly string[] = ["aggressive", "even", "defensive"];

const text = (v: unknown) =>
    typeof v === "string" && v.trim() !== "" ? v.trim() : null;
const side = (v: unknown) => {
    const t = text(v);
    return t?.toUpperCase() === "EVEN" ? "even" : t;
};

/** Parses the tool's text answer. Null when it is not a matchup guide. */
export function parseOpggMatchup(answer: string): OpggMatchup | null {
    let parsed: unknown;
    try {
        parsed = JSON.parse(answer);
    } catch {
        return null;
    }
    const data = (parsed as { data?: Record<string, unknown> } | null)?.data;
    if (!data || typeof data !== "object") return null;
    const style = text(data.recommended_play_style)?.toLowerCase();
    return {
        tip: text(data.opponent_champion_tip),
        laneAdvantage: side(data.lane_advantage_champion),
        soloKillAdvantage: side(data.lane_solo_kill_advantage_champion),
        playStyle:
            style && PLAY_STYLES.includes(style) ? (style as PlayStyle) : null,
    };
}

/** Local store name for a cached matchup, e.g. `matchups/jinx-draven-adc`. */
export function opggMatchupStoreName(
    champion: string,
    opponent: string,
    position: OpggPosition,
) {
    const part = (name: string) =>
        opggChampionName(name).toLowerCase().replace(/_/g, "");
    return `matchups/${part(champion)}-${part(opponent)}-${position}`;
}
