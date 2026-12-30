import { Component, Show, createSignal } from "solid-js";
import { removeRiotKey, saveRiotKey } from "../../api/riot-api";
import { refreshRiotKey, riotKeySaved } from "../../players/riot-game";
import { Button } from "../common/Button";
import { SettingsRow } from "./SettingsPrimitives";

/** Saves the Player's own Riot API key. Desktop only. */
export const RiotKey: Component = () => {
    const [key, setKey] = createSignal("");
    const [busy, setBusy] = createSignal(false);
    const [error, setError] = createSignal<string>();

    const run = async (action: () => Promise<void>) => {
        setBusy(true);
        setError(undefined);
        try {
            await action();
            setKey("");
            await refreshRiotKey();
        } catch (e) {
            setError(String(e));
        } finally {
            setBusy(false);
        }
    };

    return (
        <SettingsRow
            stacked={!riotKeySaved()}
            label="Riot API key"
            keywords="riot api key season win rate losses rank players loading screen"
            tone={error() ? "danger" : "default"}
            description={
                error() ??
                (riotKeySaved()
                    ? "Saved on this computer. In a game, Lock-In asks Riot for every player's season record and leaves out players who hide their identity."
                    : "Your own personal key from developer.riotgames.com. It adds season win rates for all players in your game and hides players who chose to be hidden.")
            }
        >
            {(ids) => (
                <Show
                    when={!riotKeySaved()}
                    fallback={
                        <Button
                            variant="secondary"
                            aria-describedby={ids.descriptionId}
                            disabled={busy()}
                            onClick={() => void run(removeRiotKey)}
                        >
                            Remove key
                        </Button>
                    }
                >
                    <form
                        class="flex w-full max-w-md gap-2"
                        onSubmit={(e) => {
                            e.preventDefault();
                            const typed = key();
                            void run(() => saveRiotKey(typed));
                        }}
                    >
                        <input
                            type="password"
                            autocomplete="off"
                            class="h-9 min-w-0 flex-1 rounded-md border border-line bg-black/20 px-2.5 text-sm text-neutral-100 placeholder:text-neutral-500"
                            placeholder="RGAPI-…"
                            aria-labelledby={ids.labelId}
                            aria-describedby={ids.descriptionId}
                            value={key()}
                            onInput={(e) => setKey(e.currentTarget.value)}
                        />
                        <Button
                            type="submit"
                            variant="secondary"
                            disabled={busy() || !key().trim()}
                        >
                            {busy() ? "Checking…" : "Save"}
                        </Button>
                    </form>
                </Show>
            )}
        </SettingsRow>
    );
};
