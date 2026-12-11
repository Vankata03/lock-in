import {
    Component,
    createEffect,
    createMemo,
    createSignal,
    on,
    onCleanup,
    Show,
} from "solid-js";
import { useMedia } from "../hooks/useMedia";
import { createQuery, useQueryClient } from "@tanstack/solid-query";
import { Role } from "@draftgap/core/src/models/Role";
import { queuedAsAdc } from "@draftgap/core/src/patch/prewarm";
import { championsToSpellCheck } from "@draftgap/core/src/patch/diff";
import {
    gamePatchFromLabel,
    gamePatchOf,
    patchesDiffer,
} from "@draftgap/core/src/patch/version";
import { ClientState, useLolClient } from "../contexts/LolClientContext";
import { useUser } from "../contexts/UserContext";
import { useDraft } from "../contexts/DraftContext";
import { useCoachlessStatus } from "../hooks/useCoachlessStatus";
import { getGameVersion } from "../api/lcu-api";
import { coachlessTier, patchQueryOptions } from "../api/coachless-queries";
import { freshness } from "./state";
import { addSpellChecks, loadPatchDiff } from "./patch-diff";
import { prewarmPool } from "./prewarm";

/** Patch day: Data Dragon may lag the client. Try the diff again this often. */
const DIFF_RETRY_MS = 30 * 60 * 1000;

/**
 * Keeps Coachless data fresh and honest. Renders nothing.
 * - On client connect, reads the live patch and, when it differs from the
 *   Coachless data patch, builds the Patch-Changed diff from Data Dragon.
 * - In a lobby queued as ADC, pre-warms the Coachless cache for the
 *   Champion Pool (bottom role), once per patch per champion.
 */
export const DataFreshnessSync: Component = () => {
    const { isDesktop } = useMedia();
    return (
        <Show when={isDesktop}>
            <FreshnessSync />
        </Show>
    );
};

const FreshnessSync: Component = () => {
    const { clientState, lobby } = useLolClient();
    const { favouritePicks } = useUser();
    const { allyTeam, opponentTeam } = useDraft();
    const coachless = useCoachlessStatus();
    const queryClient = useQueryClient();

    // An errored resource throws when read; treat it as logged out.
    const status = () => (coachless.error ? undefined : coachless());
    const loggedIn = () => status()?.loggedIn === true;
    const subscribed = () => status()?.subscribed === true;

    // ---- live patch, read once per client connection
    const connected = () =>
        clientState() === ClientState.MainMenu ||
        clientState() === ClientState.InChampSelect;
    createEffect(
        on(connected, (isConnected) => {
            if (!isConnected) return;
            getGameVersion()
                .then((v) => {
                    const patch = gamePatchOf(v);
                    if (patch) freshness.setLivePatch(patch);
                })
                .catch((e) => console.warn("Could not read game version", e));
        }),
    );

    // ---- Coachless data patch (same query as the Builds view)
    const patchQuery = createQuery(() => ({
        ...patchQueryOptions(subscribed()),
        get enabled() {
            return loggedIn();
        },
    }));
    createEffect(() => {
        const label = patchQuery.data?.label;
        if (label) freshness.setDataPatchLabel(label);
    });

    // ---- Patch-Changed diff
    const pair = createMemo(() => {
        const live = freshness.livePatch();
        const data = gamePatchFromLabel(freshness.dataPatchLabel());
        return patchesDiffer(data, live) ? `${data}>${live}` : undefined;
    });
    createEffect(
        on(pair, (p) => {
            freshness.setDiff(null);
            if (!p) return;
            const [from, to] = p.split(">") as [string, string];
            let stopped = false;
            let timer: ReturnType<typeof setTimeout> | undefined;
            const attempt = () => {
                void loadPatchDiff(from, to).then((diff) => {
                    if (stopped) return;
                    if (diff) freshness.setDiff(diff);
                    else timer = setTimeout(attempt, DIFF_RETRY_MS);
                });
            };
            attempt();
            onCleanup(() => {
                stopped = true;
                clearTimeout(timer);
            });
        }),
    );

    // Ability changes for the Champion Pool and the champions in the draft.
    const poolKeys = createMemo(() =>
        [...favouritePicks()]
            .map((f) => f.split(":"))
            .filter(([, role]) => Number(role) === Role.Bottom)
            .map(([key]) => key!),
    );
    const wanted = createMemo(
        () =>
            [
                ...new Set([
                    ...poolKeys(),
                    ...[...allyTeam, ...opponentTeam]
                        .map((p) => p.championKey)
                        .filter((k): k is string => !!k),
                ]),
            ].sort(),
        undefined,
        { equals: (a, b) => a.join() === b.join() },
    );
    // One check at a time; when it ends the effect runs again and picks up
    // champions added meanwhile.
    const [checking, setChecking] = createSignal(false);
    createEffect(() => {
        const diff = freshness.diff();
        const keys = wanted();
        if (!diff || checking()) return;
        if (championsToSpellCheck(diff, keys).length === 0) return;
        setChecking(true);
        void addSpellChecks(diff, keys)
            .then((next) => {
                // Only if the diff is still the one for the current patches.
                const current = freshness.diff();
                if (
                    next !== diff &&
                    current?.from === next.from &&
                    current.to === next.to
                )
                    freshness.setDiff(next);
            })
            .finally(() => setChecking(false));
    });

    // ---- pre-warm in a lobby queued as ADC
    const queuedAdc = () => queuedAsAdc(lobby()?.localMember);
    createEffect(
        on(
            () => [queuedAdc(), loggedIn(), coachlessTier()] as const,
            ([adc, isLoggedIn, tier]) => {
                if (!adc || !isLoggedIn) return;
                let cancelled = false;
                onCleanup(() => (cancelled = true));
                void prewarmPool({
                    queryClient,
                    pool: poolKeys(),
                    tier,
                    subscribed: subscribed(),
                    cancelled: () => cancelled,
                }).then((fetched) => {
                    if (fetched.length > 0)
                        console.info(
                            `Pre-warmed Coachless data for ${fetched.length} Champion Pool champion(s)`,
                        );
                });
            },
        ),
    );

    return null;
};
