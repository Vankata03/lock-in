/** What changed in an LCU WebSocket (WAMP) JSON API event. */
export type LcuEventType = "Create" | "Update" | "Delete";

/** Payload of the `lcu-event` Tauri event emitted by the Rust LCU WebSocket bridge. */
export type LcuEvent<T = unknown> = {
    /** Endpoint the event is about, with a leading slash, e.g. `/lol-champ-select/v1/session`. */
    uri: string;
    eventType: LcuEventType;
    data: T | null;
};

const withLeadingSlash = (path: string) =>
    path.startsWith("/") ? path : `/${path}`;

/**
 * Whether an event `uri` matches `uriOrPrefix`. A pattern ending in `/` is a
 * prefix and matches only URIs below it; any other pattern matches that exact
 * URI (a WAMP topic also reports sub-resources such as
 * `/lol-lobby/v2/lobby/countdown`, which an exact pattern skips). The query
 * string is ignored and the leading slash is optional on both sides.
 */
export function lcuEventMatches(uri: string, uriOrPrefix: string) {
    const u = withLeadingSlash(uri.split("?")[0]!);
    const p = withLeadingSlash(uriOrPrefix);
    if (p.endsWith("/")) return u.startsWith(p) && u.length > p.length;
    return u === p;
}

/**
 * The resource's value after the event: the data for Create/Update, and
 * `null` for Delete (the resource is gone, as when a GET returns 404).
 */
export function lcuEventValue<T>(event: LcuEvent<T>): T | null {
    if (event.eventType === "Delete") return null;
    return event.data ?? null;
}
