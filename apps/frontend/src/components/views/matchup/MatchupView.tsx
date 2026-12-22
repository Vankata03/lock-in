import {
    Component,
    For,
    JSX,
    Show,
    createEffect,
    createMemo,
    createSignal,
    on,
} from "solid-js";
import { createQuery } from "@tanstack/solid-query";
import { ROLES, Role, displayNameByRole } from "@lockin/core/src/models/Role";
import {
    SUPPORT_TYPE_LABEL,
    TIP_SOURCES,
    laneTips,
} from "@lockin/core/src/matchup/lane-tips";
import type { OpggMatchup, PlayStyle } from "@lockin/core/src/matchup/opgg";
import { fetchRiotTips, loadOpggMatchup } from "../../../api/matchup-api";
import { useDataset } from "../../../contexts/DatasetContext";
import { useDraftAnalysis } from "../../../contexts/DraftAnalysisContext";
import { ClientState, useLolClient } from "../../../contexts/LolClientContext";
import { useUser } from "../../../contexts/UserContext";
import { useMedia } from "../../../hooks/useMedia";
import { championName } from "../../../utils/i18n";
import { ButtonGroup } from "../../common/ButtonGroup";
import { ChampionIcon } from "../../icons/ChampionIcon";
import { RoleIcon } from "../../icons/roles/RoleIcon";

const POSITION_TO_ROLE: Record<string, Role> = {
    top: Role.Top,
    jungle: Role.Jungle,
    middle: Role.Middle,
    bottom: Role.Bottom,
    utility: Role.Support,
};

/** The enemies met in lane: both of them in the bottom lane. */
const LANE_OPPONENTS: Record<Role, readonly Role[]> = {
    [Role.Top]: [Role.Top],
    [Role.Jungle]: [Role.Jungle],
    [Role.Middle]: [Role.Middle],
    [Role.Bottom]: [Role.Bottom, Role.Support],
    [Role.Support]: [Role.Support, Role.Bottom],
};

const PLAY_STYLE_TEXT: Record<PlayStyle, string> = {
    aggressive: "play aggressive",
    even: "play it even",
    defensive: "play safe",
};

/**
 * How to play the lane: tips against each lane opponent of the draft. The
 * role follows the Player in champion select and can be changed by hand.
 */
export const MatchupView: Component = () => {
    const { champSelectSession, clientState } = useLolClient();
    const { allyTeamComp, opponentTeamComp } = useDraftAnalysis();
    const [role, setRole] = createSignal<Role>(Role.Bottom);

    const assignedRole = createMemo(() => {
        if (clientState() !== ClientState.InChampSelect) return undefined;
        const me = champSelectSession.myTeam.find(
            (p) => p.cellId === champSelectSession.localPlayerCellId,
        );
        return me ? POSITION_TO_ROLE[me.assignedPosition] : undefined;
    });
    createEffect(
        on(assignedRole, (assigned) => {
            if (assigned !== undefined) setRole(assigned);
        }),
    );

    return (
        <div class="h-full overflow-y-auto px-2 py-3 lg:px-3">
            <div class="max-w-[72rem]">
                <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h2 class="text-lg font-semibold text-neutral-100">
                        Lane matchup
                    </h2>
                    <ButtonGroup
                        aria-label="Your role"
                        size="sm"
                        options={ROLES.map((value) => ({
                            value,
                            label: (
                                <span title={displayNameByRole[value]}>
                                    <RoleIcon
                                        role={value}
                                        class="h-4 w-4"
                                        aria-hidden="true"
                                    />
                                    <span class="sr-only">
                                        {displayNameByRole[value]}
                                    </span>
                                </span>
                            ),
                        }))}
                        selected={role()}
                        onChange={setRole}
                    />
                </div>
                <div class="grid gap-3 @4xl:grid-cols-2">
                    <For each={LANE_OPPONENTS[role()]}>
                        {(opponentRole) => (
                            <OpponentCard
                                role={role()}
                                opponentRole={opponentRole}
                                ownKey={allyTeamComp().get(role())}
                                opponentKey={opponentTeamComp().get(
                                    opponentRole,
                                )}
                            />
                        )}
                    </For>
                </div>
            </div>
        </div>
    );
};

const OpponentCard: Component<{
    role: Role;
    opponentRole: Role;
    ownKey: string | undefined;
    opponentKey: string | undefined;
}> = (props) => (
    <section class="card min-w-0 p-4">
        <Show
            when={props.opponentKey}
            keyed
            fallback={
                <p class="text-sm text-neutral-400">
                    No enemy{" "}
                    {displayNameByRole[props.opponentRole].toLowerCase()} in the
                    draft yet.
                </p>
            }
        >
            {(key) => (
                <OpponentTips
                    role={props.role}
                    opponentRole={props.opponentRole}
                    ownKey={props.ownKey}
                    opponentKey={key}
                />
            )}
        </Show>
    </section>
);

const OpponentTips: Component<{
    role: Role;
    opponentRole: Role;
    ownKey: string | undefined;
    opponentKey: string;
}> = (props) => {
    const { dataset } = useDataset();
    const { config } = useUser();
    const { isDesktop } = useMedia();

    const opponent = () => dataset()!.championData[props.opponentKey]!;
    const own = () =>
        props.ownKey ? dataset()!.championData[props.ownKey] : undefined;
    const tips = () =>
        props.opponentRole === Role.Bottom ||
        props.opponentRole === Role.Support
            ? laneTips(
                  opponent().name,
                  props.opponentRole === Role.Support ? "support" : "carry",
              )
            : null;

    // OP.GG compares champions of the same role only.
    const opgg = createQuery(() => ({
        queryKey: [
            "opgg-matchup",
            own()?.name,
            opponent().name,
            props.opponentRole,
        ],
        queryFn: () =>
            loadOpggMatchup(own()!.name, opponent().name, props.role),
        enabled:
            isDesktop &&
            props.role === props.opponentRole &&
            own() !== undefined &&
            props.ownKey !== props.opponentKey,
        staleTime: Infinity,
        retry: 1,
    }));

    // Riot's generic tips fill in where there are none of our own.
    const needsRiotTips = () => tips() === null;
    const riot = createQuery(() => ({
        queryKey: ["riot-tips", dataset()!.version, opponent().id],
        queryFn: () => fetchRiotTips(dataset()!.version, opponent().id),
        enabled: needsRiotTips(),
        staleTime: Infinity,
    }));
    const riotTips = () => (needsRiotTips() ? (riot.data ?? []) : []);

    const subtitle = () => {
        const type = tips()?.supportType;
        const role = displayNameByRole[props.opponentRole];
        return type ? `${role} · ${SUPPORT_TYPE_LABEL[type]}` : role;
    };

    return (
        <>
            <div class="flex items-center gap-3">
                <ChampionIcon championKey={props.opponentKey} size={44} />
                <div class="min-w-0">
                    <h3 class="display truncate text-xl text-neutral-50">
                        {championName(opponent(), config)}
                    </h3>
                    <p class="text-sm text-neutral-400">{subtitle()}</p>
                </div>
            </div>

            <Show when={opgg.isLoading}>
                <p class="mt-3 text-sm text-neutral-400">
                    Loading the OP.GG matchup…
                </p>
            </Show>
            <Show when={opgg.isError}>
                <p class="mt-3 text-sm text-neutral-400">
                    OP.GG did not answer, so its matchup is missing here.
                </p>
            </Show>
            <Show when={opgg.data}>
                {(matchup) => (
                    <OpggVerdict
                        matchup={matchup()}
                        own={own()?.name}
                        opponent={opponent().name}
                    />
                )}
            </Show>

            <Show when={tips()}>
                {(t) => (
                    <TipList
                        tips={t().tips}
                        source={<SourceLink {...TIP_SOURCES[t().source]} />}
                    />
                )}
            </Show>
            <Show when={riotTips().length > 0}>
                <TipList
                    tips={riotTips()}
                    source="Riot's champion tips (Data Dragon)"
                />
            </Show>
            <Show
                when={
                    tips() === null &&
                    !opgg.isLoading &&
                    !opgg.data &&
                    !riot.isLoading &&
                    riotTips().length === 0
                }
            >
                <p class="mt-3 text-sm text-neutral-400">
                    No tips found for this champion.
                </p>
            </Show>
        </>
    );
};

const OpggVerdict: Component<{
    matchup: OpggMatchup;
    own: string | undefined;
    opponent: string;
}> = (props) => {
    const advantage = () => {
        const name = props.matchup.laneAdvantage;
        if (!name) return undefined;
        if (name === "even") return { text: "Even lane", class: "" };
        return {
            text: `${name} usually wins lane`,
            class: name === props.own ? "text-ally" : "text-opponent",
        };
    };
    const style = () =>
        props.matchup.playStyle
            ? PLAY_STYLE_TEXT[props.matchup.playStyle]
            : undefined;
    return (
        <div class="mt-3 rounded-md bg-surface px-3 py-2.5">
            <Show when={advantage()}>
                {(a) => (
                    <p class="text-base font-semibold text-neutral-100">
                        <span class={a().class}>{a().text}</span>
                        <Show when={style()}>, {style()}</Show>
                    </p>
                )}
            </Show>
            <Show when={props.matchup.tip}>
                <p class="mt-1 text-base text-neutral-200">
                    {props.matchup.tip}
                </p>
            </Show>
            <p class="mt-1.5 text-xs text-neutral-500">Source: OP.GG</p>
        </div>
    );
};

const TipList: Component<{ tips: readonly string[]; source: JSX.Element }> = (
    props,
) => (
    <div class="mt-3">
        <ul class="list-disc space-y-1.5 pl-4 text-base leading-snug text-neutral-200 marker:text-neutral-500">
            <For each={props.tips}>{(tip) => <li>{tip}</li>}</For>
        </ul>
        <p class="mt-2 text-xs text-neutral-500">Source: {props.source}</p>
    </div>
);

const SourceLink: Component<{ label: string; url: string }> = (props) => (
    <a
        class="underline decoration-line-strong underline-offset-2 hover:text-neutral-200"
        href={props.url}
        target="_blank"
        rel="noreferrer"
    >
        {props.label}
    </a>
);
