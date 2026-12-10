import { Component, Match, Switch } from "solid-js";
import { logoutCoachless, openCoachlessLogin } from "../api/coachless-api";
import { useCoachlessStatus } from "../hooks/useCoachlessStatus";

/** Coachless login state with a log in / log out button. Desktop only. */
export const CoachlessAccount: Component = () => {
    const status = useCoachlessStatus();

    return (
        <div class="flex space-x-16 items-center justify-between mt-2">
            <span class="text-sm text-neutral-200">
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
                class="rounded-lg h-8 px-3 text-sm font-medium bg-white/[0.06] ring-1 ring-inset ring-white/[0.08] hover:bg-white/[0.1] transition shrink-0"
                onClick={() => (status()?.loggedIn ? logoutCoachless() : openCoachlessLogin())}
            >
                {status()?.loggedIn ? "Log out" : "Log in"}
            </button>
        </div>
    );
};
