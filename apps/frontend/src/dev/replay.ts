// Dev-only replay of a champion select recorded by the desktop app
// (`src-tauri/src/lcu_record.rs`). Open the dev server with `?mock=replay`
// for the newest recording, or `?mock=replay&rec=<file name>` for another
// one; `&speed=4` plays four times faster. The recorded LCU events are sent
// through Tauri's mocked event system at their recorded timing, and the
// commands that read client state answer from the replayed state. A small
// panel in the bottom-left corner pauses, steps and seeks.
import { emit } from "@tauri-apps/api/event";

type Line = {
    t: number;
    uri: string;
    eventType: "Create" | "Update" | "Delete";
    data: unknown;
};

const CHAMP_SELECT = "/lol-champ-select/v1/session";
const PHASE = "/lol-gameflow/v1/gameflow-phase";
const SPEEDS = [1, 2, 4, 8, 16, 32];
/** Longest pause between two events, so idle stretches do not stall the replay. */
const MAX_GAP_MS = 5_000;

const RECORDINGS = import.meta.glob("../../dev-recordings/*.jsonl", {
    query: "?raw",
    import: "default",
}) as Record<string, () => Promise<string>>;

const fileName = (path: string) => path.split("/").pop()!;

/** Recording names, newest first (names start with the Unix time). */
export function recordingNames() {
    return Object.keys(RECORDINGS).map(fileName).sort().reverse();
}

export function parseRecording(text: string) {
    return text
        .split("\n")
        .filter((line) => line.trim())
        .map((line) => JSON.parse(line) as Line);
}

const withSlash = (path: string) =>
    (path.startsWith("/") ? path : `/${path}`).split("?")[0]!;

/** Value of every endpoint after the first `count` lines; `null` once deleted. */
export function stateAt(lines: Line[], count: number) {
    const state = new Map<string, unknown>();
    for (const line of lines.slice(0, count)) {
        state.set(
            withSlash(line.uri),
            line.eventType === "Delete" ? null : line.data,
        );
    }
    return state;
}

type ChampSelectLike = {
    localPlayerCellId?: number;
    myTeam?: { cellId: number; summonerId?: number; puuid?: string }[];
};

/** Starts the replay. Returns the command handler for the mocked IPC. */
export async function startReplay() {
    const params = new URLSearchParams(location.search);
    const names = recordingNames();
    const name = params.get("rec") ?? names[0];
    const load = Object.entries(RECORDINGS).find(
        ([path]) => fileName(path) === name,
    )?.[1];
    const lines = load ? parseRecording(await load()) : [];
    if (!load) {
        console.warn(
            `[replay] no recording ${name ?? ""} in apps/frontend/dev-recordings`,
        );
    }

    // Start just after the first champ select event, so the draft shows at once.
    const first = lines.findIndex((l) => withSlash(l.uri) === CHAMP_SELECT);
    let index = first < 0 ? lines.length : first + 1;
    let state = stateAt(lines, index);
    let speed = Number(params.get("speed")) || 1;
    let playing = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const send = (line: Line) => {
        state.set(
            withSlash(line.uri),
            line.eventType === "Delete" ? null : line.data,
        );
        void emit("lcu-event", {
            uri: line.uri,
            eventType: line.eventType,
            data: line.data,
        });
    };

    /** Re-sends the whole state, after a jump backwards or forwards. */
    const seek = (to: number) => {
        index = Math.max(0, Math.min(lines.length, to));
        state = stateAt(lines, index);
        for (const [uri, data] of state) {
            void emit("lcu-event", {
                uri,
                eventType: data === null ? "Delete" : "Update",
                data,
            });
        }
        schedule();
    };

    const schedule = () => {
        clearTimeout(timer);
        render();
        if (!playing || index >= lines.length) return;
        const gap = lines[index]!.t - (lines[index - 1]?.t ?? 0);
        timer = setTimeout(
            () => {
                send(lines[index++]!);
                schedule();
            },
            Math.min(gap, MAX_GAP_MS) / speed,
        );
    };

    /** Index after the next (or previous) champ select session event. */
    const nextSession = (direction: 1 | -1) => {
        for (
            let i = index - 1 + direction;
            i >= 0 && i < lines.length;
            i += direction
        ) {
            if (withSlash(lines[i]!.uri) === CHAMP_SELECT && i + 1 !== index)
                return i + 1;
        }
        return direction > 0 ? lines.length : Math.max(first + 1, 0);
    };

    // Panel ----------------------------------------------------------------
    const panel = document.createElement("div");
    panel.style.cssText =
        "position:fixed;left:8px;bottom:8px;z-index:99999;display:flex;gap:6px;align-items:center;" +
        "padding:6px 8px;border-radius:6px;background:rgba(0,0,0,.85);color:#eee;" +
        "font:12px ui-monospace,monospace;box-shadow:0 2px 8px rgba(0,0,0,.5)";
    const button = (label: string, title: string, onClick: () => void) => {
        const b = document.createElement("button");
        b.textContent = label;
        b.title = title;
        b.style.cssText =
            "padding:2px 6px;border:1px solid #555;border-radius:4px;background:#222;color:#eee;cursor:pointer";
        b.onclick = onClick;
        return b;
    };
    const select = (
        options: string[],
        value: string,
        onChange: (v: string) => void,
    ) => {
        const s = document.createElement("select");
        s.style.cssText =
            "background:#222;color:#eee;border:1px solid #555;border-radius:4px;max-width:16rem";
        for (const o of options) s.add(new Option(o, o, false, o === value));
        s.onchange = () => onChange(s.value);
        return s;
    };
    const recordingSelect = select(names, name ?? "", (value) => {
        params.set("rec", value);
        location.search = params.toString();
    });
    const playButton = button("", "Play or pause (space)", () => {
        playing = !playing;
        schedule();
    });
    const status = document.createElement("span");
    const slider = document.createElement("input");
    slider.type = "range";
    slider.min = "0";
    slider.max = String(lines.length);
    slider.style.width = "10rem";
    slider.oninput = () => seek(Number(slider.value));

    panel.append(
        recordingSelect,
        button("⏮", "Restart", () => seek(first + 1)),
        button("◀", "Previous champ select update", () =>
            seek(nextSession(-1)),
        ),
        playButton,
        button("▶", "Next champ select update", () => seek(nextSession(1))),
        select(
            SPEEDS.map((s) => `${s}x`),
            `${speed}x`,
            (value) => {
                speed = parseInt(value);
                schedule();
            },
        ),
        slider,
        status,
    );
    const mount = () => document.body.append(panel);
    if (document.body) mount();
    else window.addEventListener("DOMContentLoaded", mount);
    window.addEventListener("keydown", (e) => {
        if (
            e.key !== " " ||
            (e.target as HTMLElement)?.closest("input,textarea,select,button")
        )
            return;
        e.preventDefault();
        playing = !playing;
        schedule();
    });

    function render() {
        playButton.textContent = playing ? "⏸" : "▶︎";
        slider.value = String(index);
        const at = lines[index - 1];
        status.textContent = `${index}/${lines.length} · ${((at?.t ?? 0) / 1000).toFixed(1)}s`;
    }

    schedule();

    // Command handler ---------------------------------------------------------
    const session = () =>
        state.get(CHAMP_SELECT) as ChampSelectLike | null | undefined;
    return (
        cmd: string,
        args: Record<string, unknown>,
    ): { value: unknown } | undefined => {
        switch (cmd) {
            case "lcu_ws_status":
                return { value: true };
            case "get_champ_select_session":
                return { value: session() ?? null };
            case "get_gameflow_phase":
                return {
                    value:
                        state.get(PHASE) ??
                        (session() ? "ChampSelect" : "None"),
                };
            case "lcu_get":
                return {
                    value: state.get(withSlash(String(args.path))) ?? null,
                };
            case "get_current_summoner": {
                const s = session();
                const me = s?.myTeam?.find(
                    (p) => p.cellId === s.localPlayerCellId,
                );
                if (!me) return undefined;
                return {
                    value: {
                        accountId: String(me.summonerId ?? 0),
                        displayName: "Replay",
                        internalName: "Replay",
                        summonerId: me.summonerId ?? 0,
                        summonerLevel: 100,
                        puuid: me.puuid ?? "",
                        profileIconId: 29,
                    },
                };
            }
        }
        return undefined;
    };
}
