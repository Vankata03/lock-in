import { Component, JSX, Match, Switch } from "solid-js";
import { cn } from "../../utils/style";
import { ClientState, useLolClient } from "../../contexts/LolClientContext";
import { Badge } from "../common/Badge";
import { useMedia } from "../../hooks/useMedia";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "../common/Dialog";
import { Icon } from "solid-heroicons";
import { questionMarkCircle } from "solid-heroicons/solid-mini";

type Props = {
    setShowDownloadModal: (show: boolean) => void;
};

export const LolClientStatusBadge: Component<Props> = (props) => {
    const { isDesktop } = useMedia();
    const { clientState, clientError } = useLolClient();

    return (
        <Switch>
            <Match when={!isDesktop}>
                <Badge
                    as="button"
                    onClick={() => props.setShowDownloadModal(true)}
                    theme="primary"
                    class="hidden md:inline-flex hover:opacity-70 transition"
                >
                    Sync with league client
                </Badge>
            </Match>
            <Match when={clientState() === ClientState.Disabled}>
                <StatusPill tone="off">Client sync off</StatusPill>
            </Match>
            <Match when={clientState() === ClientState.MainMenu}>
                <StatusPill tone="ok">Client connected</StatusPill>
            </Match>
            <Match when={clientState() === ClientState.InChampSelect}>
                <StatusPill tone="live">In champ select</StatusPill>
            </Match>
            <Match when={clientState() === ClientState.NotFound}>
                <Dialog>
                    <DialogTrigger>
                        <StatusPill tone="warn" interactive>
                            Client not found
                            <Icon
                                path={questionMarkCircle}
                                class="w-4 text-neutral-500"
                            />
                        </StatusPill>
                    </DialogTrigger>

                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Can't find League Client</DialogTitle>
                        </DialogHeader>
                        <p class="font-body">
                            Could not find the League of Legends client. Make
                            sure it's running and you're logged in. If that
                            doesn't work, try starting WPA Helper as
                            administrator.
                        </p>
                        <p class="font-body">
                            Admin error:
                            <br />
                            <span
                                class="bg-neutral-800 px-2 py-1 rounded-sm"
                                style={{ "font-family": "monospace" }}
                            >
                                {clientError() ?? "No error"}
                            </span>
                        </p>
                    </DialogContent>
                </Dialog>
            </Match>
        </Switch>
    );
};

const DOT = {
    ok: "bg-emerald-400",
    live: "bg-amber-300 animate-pulse",
    warn: "bg-rose-400",
    off: "bg-neutral-500",
} as const;

const StatusPill: Component<{
    tone: keyof typeof DOT;
    interactive?: boolean;
    children: JSX.Element;
}> = (props) => (
    <span
        class={cn(
            "font-body text-xs font-medium inline-flex items-center gap-2 rounded-full border px-3 py-1 whitespace-nowrap",
            props.tone === "live"
                ? "border-amber-400/40 bg-amber-400/10 text-amber-100"
                : "border-neutral-700 bg-neutral-800/70 text-neutral-200",
            props.interactive && "transition hover:bg-neutral-700",
        )}
    >
        <span class={cn("w-2 h-2 rounded-full", DOT[props.tone])} />
        {props.children}
    </span>
);
