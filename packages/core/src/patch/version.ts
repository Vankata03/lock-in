/*
 * Patch numbers come in three spellings:
 * - the client's game version, "16.24.123.4567" (`lol-patch/v1/game-version`);
 * - Data Dragon versions, "16.24.1" (`api/versions.json`, newest first);
 * - display labels, "26.24" (year-based, what Riot and Coachless show).
 * A display major is the game major plus 10. Everything here is compared as
 * the game patch "major.minor".
 */

/** Game patch "major.minor", or null when the text is not a version. */
export type GamePatch = string;

const DISPLAY_MAJOR_OFFSET = 10;
/** Game majors are below this; display (year-based) majors are at or above it. */
const FIRST_DISPLAY_MAJOR = 25;

function majorMinor(text: string): [number, number] | null {
    const m = /^\s*(\d+)\.(\d+)/.exec(text);
    if (!m) return null;
    return [Number(m[1]), Number(m[2])];
}

/** "16.24.123.4567" → "16.24". Also accepts quoted JSON strings. */
export function gamePatchOf(
    version: string | null | undefined,
): GamePatch | null {
    if (!version) return null;
    const mm = majorMinor(version.replace(/"/g, ""));
    return mm ? `${mm[0]}.${mm[1]}` : null;
}

/**
 * A Coachless (or any display) label to the game patch: "26.23" → "16.23".
 * Labels already in game numbering ("16.23") are kept.
 */
export function gamePatchFromLabel(
    label: string | null | undefined,
): GamePatch | null {
    if (!label) return null;
    const mm = majorMinor(label);
    if (!mm) return null;
    const major =
        mm[0] >= FIRST_DISPLAY_MAJOR ? mm[0] - DISPLAY_MAJOR_OFFSET : mm[0];
    return `${major}.${mm[1]}`;
}

/** Game patch "16.24" → display label "26.24". */
export function displayPatch(patch: GamePatch): string {
    const mm = majorMinor(patch);
    if (!mm) return patch;
    const major =
        mm[0] < FIRST_DISPLAY_MAJOR ? mm[0] + DISPLAY_MAJOR_OFFSET : mm[0];
    return `${major}.${mm[1]}`;
}

/**
 * The Data Dragon version for a game patch: "16.23" → "16.23.1". Data Dragon
 * lists versions newest first; the first match wins. Null when Data Dragon
 * has no version for the patch yet (common on patch day).
 */
export function ddragonVersionFor(
    versions: string[],
    patch: GamePatch,
): string | null {
    const target = majorMinor(patch);
    if (!target) return null;
    for (const v of versions) {
        const mm = majorMinor(v);
        if (mm && mm[0] === target[0] && mm[1] === target[1]) return v;
    }
    return null;
}

/** True when both patches are known and differ. */
export function patchesDiffer(
    a: GamePatch | null,
    b: GamePatch | null,
): boolean {
    return a !== null && b !== null && a !== b;
}
