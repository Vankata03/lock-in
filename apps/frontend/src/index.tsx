/* @refresh reload */
import { render } from "solid-js/web";

import "./index.css";
import "./shell/theme.css";
import App from "./App";
import { DraftProvider } from "./contexts/DraftContext";
import { LolClientProvider } from "./contexts/LolClientContext";
import { setupAnalytics } from "./utils/analytics";
import { TooltipProvider } from "./contexts/TooltipContext";
import { Toaster } from "solid-toast";
import { setupMobileVH } from "./utils/mobile";
import { QueryClient } from "@tanstack/solid-query";
import {
    PersistQueryClientProvider,
    PersistedClient,
} from "@tanstack/solid-query-persist-client";
import { del, get, set } from "idb-keyval";
import { BuildProvider } from "./contexts/BuildContext";
import { DraftViewProvider } from "./contexts/DraftViewContext";
import { UserProvider } from "./contexts/UserContext";
import { DraftSuggestionsProvider } from "./contexts/DraftSuggestionsContext";
import { DraftAnalysisProvider } from "./contexts/DraftAnalysisContext";
import { DatasetProvider } from "./contexts/DatasetContext";
import { DraftFiltersProvider } from "./contexts/DraftFiltersContext";
import { ExtraDraftAnalysisProvider } from "./contexts/ExtraDraftAnalysisContext";

// Dev only: `?mock` stands in for the desktop backend (see dev/mock-desktop.ts).
if (import.meta.env.DEV && new URLSearchParams(location.search).has("mock")) {
    await (await import("./dev/mock-desktop")).installDesktopMocks();
}

setupMobileVH();
setupAnalytics();

const queryClient = new QueryClient();

// IndexedDB instead of localStorage, the datasets are too large for it.
// The cache is stored in parts and a part is only rewritten when it changed:
// otherwise every Coachless fetch would re-save the multi-megabyte datasets.
const PARTS = [
    { key: "query-cache", match: (k: unknown) => k === "dataset" },
    {
        key: "query-cache-coachless",
        match: (k: unknown) =>
            typeof k === "string" && k.startsWith("coachless-"),
        // Query keys can hold Solid store proxies, which IndexedDB can't
        // clone. These entries are small, so a JSON copy is cheap.
        plain: true,
    },
] as const;
const TOUCHED_KEY = "query-cache-touched";
const lastSaved = new Map<string, string>();

const persister = {
    persistClient: async (client: PersistedClient) => {
        const writes: Promise<void>[] = [set(TOUCHED_KEY, client.timestamp)];
        for (const part of PARTS) {
            const queries = client.clientState.queries.filter((q) =>
                part.match(q.queryKey[0]),
            );
            const signature = queries
                .map((q) => `${q.queryHash}@${q.state.dataUpdatedAt}`)
                .join("|");
            if (lastSaved.get(part.key) === signature) continue;
            const value = {
                ...client,
                clientState: { mutations: [], queries },
            };
            writes.push(
                set(
                    part.key,
                    "plain" in part ? JSON.parse(JSON.stringify(value)) : value,
                ).then(() => {
                    lastSaved.set(part.key, signature);
                }),
            );
        }
        await Promise.all(writes);
    },
    restoreClient: async (): Promise<PersistedClient | undefined> => {
        const [touched, ...parts] = await Promise.all([
            get<number>(TOUCHED_KEY),
            ...PARTS.map((p) => get<PersistedClient>(p.key)),
        ]);
        const present = parts.filter((p): p is PersistedClient => !!p);
        if (present.length === 0) return undefined;
        return {
            ...present[0]!,
            timestamp: touched ?? present[0]!.timestamp,
            clientState: {
                mutations: [],
                queries: present.flatMap((p) => p.clientState.queries),
            },
        };
    },
    removeClient: async () => {
        lastSaved.clear();
        await Promise.all([del(TOUCHED_KEY), ...PARTS.map((p) => del(p.key))]);
    },
};

render(
    () => (
        <PersistQueryClientProvider
            client={queryClient}
            persistOptions={{
                persister,
                dehydrateOptions: {
                    shouldDehydrateQuery: (query) =>
                        query.state.status === "success" &&
                        PARTS.some((p) => p.match(query.queryKey[0])),
                },
            }}
        >
            <UserProvider>
                <DatasetProvider>
                    <TooltipProvider>
                        <DraftViewProvider>
                            <DraftFiltersProvider>
                                <DraftProvider>
                                    <DraftAnalysisProvider>
                                        <ExtraDraftAnalysisProvider>
                                            <DraftSuggestionsProvider>
                                                <BuildProvider>
                                                    <LolClientProvider>
                                                        <App />
                                                        <Toaster
                                                            position="bottom-right"
                                                            toastOptions={{
                                                                duration:
                                                                    Infinity,
                                                            }}
                                                        />
                                                    </LolClientProvider>
                                                </BuildProvider>
                                            </DraftSuggestionsProvider>
                                        </ExtraDraftAnalysisProvider>
                                    </DraftAnalysisProvider>
                                </DraftProvider>
                            </DraftFiltersProvider>
                        </DraftViewProvider>
                    </TooltipProvider>
                </DatasetProvider>
            </UserProvider>
        </PersistQueryClientProvider>
    ),
    document.getElementById("root") as HTMLElement,
);
