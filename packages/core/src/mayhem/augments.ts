// ARAM: Mayhem augment tiers, and matching the titles read from the screen to
// augments. Pure; the app downloads, reads the screen and draws.
//
// Riot does not allow win rates for augments to be shown. The win rates are
// used here to order the augments and are not part of the result.

import { tierOf, type MayhemRelease, type Tier } from "./stats";

/** Bump when `MayhemAugments` changes shape, so cached copies are rebuilt. */
export const MAYHEM_AUGMENTS_VERSION = 1;

/** Fewer games than this and an augment gets no tier for that champion. */
const MIN_GAMES = 3000;

export type MayhemAugments = {
    version: number;
    seq: number;
    patch: string;
    /** Augment name by augment id, in the language of the game client. */
    names: Record<string, string>;
    /** Tier by champion id, then augment id. */
    tiers: Record<string, Record<string, Tier>>;
};

type Json = Record<string, unknown>;

function isObject(v: unknown): v is Json {
    return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * Tiers compare an augment with the others of its rarity on the same
 * champion, because the cards of one offer share a rarity.
 *
 * `augments` and `heroAugments` are tables of the dataset; `nameList` is the
 * game's own augment list. Null when one of them has another shape.
 */
export function buildMayhemAugments(
    release: MayhemRelease,
    augments: unknown,
    heroAugments: unknown,
    nameList: unknown,
): MayhemAugments | null {
    if (!isObject(augments) || !isObject(heroAugments)) return null;
    if (!Array.isArray(nameList)) return null;

    const names: MayhemAugments["names"] = {};
    for (const row of nameList) {
        if (!isObject(row) || !(String(row.id) in augments)) continue;
        if (typeof row.nameTRA === "string" && row.nameTRA)
            names[String(row.id)] = row.nameTRA;
    }
    if (Object.keys(names).length === 0) return null;

    const tiers: MayhemAugments["tiers"] = {};
    for (const [championId, rows] of Object.entries(heroAugments)) {
        if (!isObject(rows)) continue;
        const byRarity: Record<string, { id: string; winRate: number }[]> = {};
        for (const [id, row] of Object.entries(rows)) {
            const augment = augments[id];
            if (!isObject(row) || !isObject(augment)) continue;
            const { games, wins } = row;
            if (typeof games !== "number" || typeof wins !== "number") continue;
            if (games < MIN_GAMES) continue;
            (byRarity[String(augment.rarity)] ??= []).push({
                id,
                winRate: wins / games,
            });
        }
        const own: Record<string, Tier> = {};
        for (const list of Object.values(byRarity)) {
            list.sort((a, b) => b.winRate - a.winRate);
            list.forEach(({ id }, i) => {
                own[id] = tierOf(i + 1, list.length);
            });
        }
        tiers[championId] = own;
    }
    return {
        version: MAYHEM_AUGMENTS_VERSION,
        seq: release.seq,
        patch: release.patch,
        names,
        tiers,
    };
}

/**
 * The card row, in units of the game window's height. The game centres the
 * cards and scales them with the height only. The numbers come from the
 * MIT-licensed overlay github.com/spkesDE/Reroll, which measured them on
 * screenshots from 1024x768 to 3440x1440.
 */
export const AUGMENT_CARDS = {
    /** Card centres from the middle of the window, for three and four cards. */
    centers: [
        [-0.3346, 0.0062, 0.347],
        [-0.5108, -0.1705, 0.1698, 0.5101],
    ],
    /** Half the width a title may take. */
    titleHalfWidth: 0.13,
    /** Top edge of the cards. */
    top: 0.1793,
} as const;

/**
 * A word read from the title row. `x` is its centre from the middle of the
 * window and `y` its centre from the top, both in window heights.
 */
export type ScreenWord = { text: string; x: number; y: number };

/** An offered augment; `x` is the card's centre, like `ScreenWord.x`. */
export type OfferedAugment = { id: string; x: number };

/** Words closer together than this are on the same line; lines are 0.025 apart. */
const LINE_GAP = 0.012;

function normalize(text: string) {
    return text
        .normalize("NFKD")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]/gu, "");
}

function editDistance(a: string, b: string) {
    let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
        const row = [i];
        for (let j = 1; j <= b.length; j++) {
            row[j] = Math.min(
                previous[j]! + 1,
                row[j - 1]! + 1,
                previous[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
            );
        }
        previous = row;
    }
    return previous[b.length]!;
}

/**
 * The augment with this title. Allows about one misread letter in six, and
 * gives nothing when two augments fit equally well.
 */
export function matchAugmentTitle(
    title: string,
    names: MayhemAugments["names"],
) {
    const read = normalize(title);
    if (!read) return undefined;
    let best: { id: string; distance: number } | undefined;
    let tied = false;
    for (const [id, name] of Object.entries(names)) {
        const wanted = normalize(name);
        if (!wanted) continue;
        const allowed =
            wanted.length < 4 ? 0 : Math.max(1, Math.floor(wanted.length / 6));
        if (Math.abs(wanted.length - read.length) > allowed) continue;
        const distance = editDistance(read, wanted);
        if (distance > allowed) continue;
        if (!best || distance < best.distance) {
            best = { id, distance };
            tied = false;
        } else if (distance === best.distance) tied = true;
    }
    return best && !tied ? best.id : undefined;
}

/** The lines of text in one card's column, top to bottom. */
function columnLines(words: ScreenWord[], center: number) {
    const own = words
        .filter((w) => Math.abs(w.x - center) <= AUGMENT_CARDS.titleHalfWidth)
        .sort((a, b) => a.y - b.y);
    const lines: ScreenWord[][] = [];
    for (const word of own) {
        const line = lines[lines.length - 1];
        if (line && word.y - line[0]!.y < LINE_GAP) line.push(word);
        else lines.push([word]);
    }
    return lines.map((line) =>
        line
            .sort((a, b) => a.x - b.x)
            .map((w) => w.text)
            .join(" "),
    );
}

/**
 * The augments on offer. A long title wraps upwards, so the last lines of a
 * column are tried together first. Empty unless at least two cards are
 * recognized: one match alone can be other text on the screen.
 */
export function offeredAugments(
    words: ScreenWord[],
    names: MayhemAugments["names"],
): OfferedAugment[] {
    let best: OfferedAugment[] = [];
    for (const centers of AUGMENT_CARDS.centers) {
        const found = centers.flatMap((x) => {
            const lines = columnLines(words, x);
            for (let from = 0; from < lines.length; from++) {
                const id = matchAugmentTitle(
                    lines.slice(from).join(" "),
                    names,
                );
                if (id) return [{ id, x }];
            }
            return [];
        });
        if (found.length > best.length) best = found;
    }
    return best.length >= 2 ? best : [];
}
