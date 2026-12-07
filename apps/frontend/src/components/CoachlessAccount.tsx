import { Component, Match, Switch } from "solid-js";
import { logoutCoachless, openCoachlessLogin } from "../api/coachless-api";
import { useCoachlessStatus } from "../hooks/useCoachlessStatus";

/** Coachless login state with a log in / log out button. Desktop only. */
export const CoachlessAccount: Component = () => {
    const status = useCoachlessStatus();

    return (
        <div class="flex space-x-16 items-center justify-between mt-2">
            <span class="text-lg uppercase">
                <Switch fallback="Coachless account">
                    <Match when={status.error}>
                        <span class="text-red-500 normal-case text-base">
                            Could not read Coachless login: {String(status.error)}
                        </span>
                    </Match>
                    <Match when={status()?.loggedIn}>
                        Coachless: logged in ({status()!.subscribed ? "Premium" : "Free, previous patch"})
                    </Match>
                    <Match when={status() && !status()!.loggedIn}>Coachless: not logged in</Match>
                </Switch>
            </span>
            <button
                class="rounded-md bg-neutral-700 hover:bg-neutral-600 px-3 py-1.5 shrink-0"
                onClick={() => (status()?.loggedIn ? logoutCoachless() : openCoachlessLogin())}
            >
                {status()?.loggedIn ? "Log out" : "Log in"}
            </button>
        </div>
    );
};
