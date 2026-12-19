import { Component, Match, Switch } from "solid-js";
import { logoutCoachless, openCoachlessLogin } from "../api/coachless-api";
import { useCoachlessStatus } from "../hooks/useCoachlessStatus";
import { Button } from "./common/Button";
import { SettingsRow } from "./settings/SettingsPrimitives";

/** Coachless login state with a log in / log out button. Desktop only. */
export const CoachlessAccount: Component = () => {
    const status = useCoachlessStatus();

    return (
        <SettingsRow
            label="Coachless account"
            keywords="coachless login log in log out sign in premium wpa"
            tone={status.error ? "danger" : "default"}
            description={
                <Switch fallback="Checking your login…">
                    <Match when={status.error}>
                        Could not read Coachless login: {String(status.error)}
                    </Match>
                    <Match when={status()?.loggedIn}>
                        Logged in.{" "}
                        {status()!.subscribed
                            ? "Premium: current patch WPA data."
                            : "Free: WPA data from the previous patch."}
                    </Match>
                    <Match when={status() && !status()!.loggedIn}>
                        Not logged in. Log in to load WPA build data.
                    </Match>
                </Switch>
            }
        >
            {(ids) => (
                <Button
                    variant="secondary"
                    aria-describedby={ids.descriptionId}
                    onClick={() =>
                        status()?.loggedIn
                            ? logoutCoachless()
                            : openCoachlessLogin()
                    }
                >
                    {status()?.loggedIn ? "Log out" : "Log in"}
                </Button>
            )}
        </SettingsRow>
    );
};
