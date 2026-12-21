/** Lowercases and strips accents so "Favourite" also matches "favourité". */
function normalize(text: string) {
    return text
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
}

/**
 * Whether every word of the query appears somewhere in the given texts.
 * An empty query matches everything.
 */
export function matchesQuery(query: string, ...texts: (string | undefined)[]) {
    const terms = normalize(query).split(/\s+/).filter(Boolean);
    if (terms.length === 0) return true;
    const haystack = normalize(texts.filter(Boolean).join(" "));
    return terms.every((term) => haystack.includes(term));
}

export type HighlightSegment = { text: string; match: boolean };

/**
 * Splits `text` into plain and matched segments for every query word.
 * Falls back to one plain segment when normalising changes the text's length,
 * because the match offsets would no longer line up with the original.
 */
export function highlightSegments(
    query: string,
    text: string,
): HighlightSegment[] {
    const terms = normalize(query).split(/\s+/).filter(Boolean);
    const haystack = normalize(text);
    if (terms.length === 0 || haystack.length !== text.length) {
        return [{ text, match: false }];
    }

    const marked = new Array<boolean>(text.length).fill(false);
    for (const term of terms) {
        let from = haystack.indexOf(term);
        while (from !== -1) {
            marked.fill(true, from, from + term.length);
            from = haystack.indexOf(term, from + term.length);
        }
    }

    const segments: HighlightSegment[] = [];
    for (let i = 0; i < text.length; i++) {
        const last = segments[segments.length - 1];
        if (last && last.match === marked[i]) last.text += text[i];
        else segments.push({ text: text[i], match: marked[i] });
    }
    return segments;
}
