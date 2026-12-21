import { Icon } from "solid-heroicons";
import { openUrl } from "@tauri-apps/plugin-opener";
import { For, Show } from "solid-js";
import {
    getPickedChampionKey,
    getVisibleChampionKey,
    useDraft,
} from "../../contexts/DraftContext";
import { RoleIcon } from "../icons/roles/RoleIcon";
import { PickOptions, PickOptionsContextMenuContent } from "./PickOptions";
import { ContextMenu, ContextMenuTrigger } from "../common/ContextMenu";
import { lockOpen, lockClosed } from "solid-heroicons/solid-mini";
import { Role } from "@lockin/core/src/models/Role";
import { formatPercentage } from "../../utils/rating";
import { tooltip } from "../../directives/tooltip";
import { useTooltip } from "../../contexts/TooltipContext";
import { linkByStatsSite } from "../../utils/sites";
import { useUser } from "../../contexts/UserContext";
import { useDraftAnalysis } from "../../contexts/DraftAnalysisContext";
import { championName } from "../../utils/i18n";
import { useMedia } from "../../hooks/useMedia";
// eslint-disable-next-line
tooltip;

type Props = {
    team: "ally" | "opponent";
    index: number;
    /** Lay the row out right-to-left, for the enemy column on the right. */
    mirror?: boolean;
};

export function Pick(props: Props) {
    const { config } = useUser();
    const { allyTeam, opponentTeam, selection, select, pickChampion } =
        useDraft();

    const { isDesktop } = useMedia();

    const team = () => (props.team === "ally" ? allyTeam : opponentTeam);

    const {
        allyTeamComp,
        opponentTeamComp,
        allyTeamData,
        opponentTeamData,
        setAnalysisPick,
        analyzeHovers,
    } = useDraftAnalysis();

    const { setPopoverVisible } = useTooltip();
    const picks = () => (props.team === "ally" ? allyTeam : opponentTeam);
    const championData = () =>
        props.team === "ally" ? allyTeamData() : opponentTeamData();
    const teamComp = () =>
        props.team === "ally" ? allyTeamComp() : opponentTeamComp();

    const pick = () => picks()[props.index];
    const teamCompRole = () =>
        [...(teamComp()?.entries() ?? [])].find(
            (e) => e[1] === pick().championKey,
        )?.[0];

    const isSelected = () =>
        selection.type === "pick" &&
        selection.team === props.team &&
        selection.index === props.index;

    const champion = () => {
        const key = getVisibleChampionKey(pick(), analyzeHovers());
        return key ? championData().get(key) : undefined;
    };

    function setRole(role: Role | undefined) {
        pickChampion(
            props.team,
            props.index,
            getPickedChampionKey(pick()),
            role,
        );
    }

    const keyDownListener = (e: KeyboardEvent) => {
        if (e.ctrlKey || e.altKey || e.metaKey) {
            return;
        }

        if ((e.target as HTMLElement).tagName === "INPUT") {
            return;
        }

        if (e.key === "b") {
            if (!champion()) {
                return;
            }
            e.preventDefault();

            const link = linkByStatsSite(
                config.defaultStatsSite,
                champion()!.id,
                [...teamComp().entries()].find(
                    ([, value]) => value === pick().championKey,
                )![0] as Role,
            );
            if (isDesktop) {
                openUrl(link);
            } else {
                window.open(link, "_blank");
            }
        } else if (
            e.key === "r" ||
            e.key === "Backspace" ||
            e.key === "Delete"
        ) {
            e.preventDefault();
            pickChampion(props.team, props.index, undefined, undefined);
        } else if (e.key === "f") {
            setAnalysisPick({
                team: props.team,
                championKey: team()[props.index].championKey!,
            });
        }
    };

    function onMouseOver() {
        document.addEventListener("keydown", keyDownListener);
    }

    function onMouseOut() {
        document.removeEventListener("keydown", keyDownListener);
    }

    return (
        <ContextMenu>
            <ContextMenuTrigger
                as="div"
                class="group/pick flex-1 min-h-0 relative overflow-hidden cursor-pointer transition-colors duration-150 hover:bg-white/[0.03]"
                classList={{
                    "bg-amber-300/[0.07]! after:absolute after:inset-0 after:z-[1] after:pointer-events-none":
                        isSelected(),
                    "after:shadow-[inset_3px_0_0_var(--color-amber-300),inset_0_0_0_1px_color-mix(in_srgb,var(--color-amber-300)_55%,transparent)]":
                        isSelected() && !props.mirror,
                    "after:shadow-[inset_-3px_0_0_var(--color-amber-300),inset_0_0_0_1px_color-mix(in_srgb,var(--color-amber-300)_55%,transparent)]":
                        isSelected() && props.mirror,
                }}
                onClick={() => select(props.team, props.index)}
                onMouseOver={onMouseOver}
                onMouseOut={onMouseOut}
            >
                <Show when={!champion()}>
                    <div
                        class="absolute inset-0 flex items-center gap-3 px-3"
                        classList={{ "flex-row-reverse": props.mirror }}
                    >
                        <span
                            class="text-base font-medium text-neutral-500 transition-colors"
                            classList={{
                                "text-neutral-100!": isSelected(),
                            }}
                        >
                            Pick {props.index + 1}
                        </span>
                        <Show when={isSelected()}>
                            <span class="text-sm leading-tight text-amber-300">
                                Choose from the list
                            </span>
                        </Show>
                    </div>
                </Show>

                <Show when={champion()}>
                    <>
                        <div
                            class="absolute top-0 bottom-0 left-0 h-full w-full"
                            classList={{
                                "animate-pulse saturate-[.35] opacity-70":
                                    pick().hover,
                            }}
                            style={{
                                "background-image": `linear-gradient(${props.mirror ? 270 : 90}deg, rgba(18, 24, 32, 0.95) 0%, rgba(18, 24, 32, 0.7) 26%, rgba(18, 24, 32, 0.05) 62%, rgba(18, 24, 32, 0.25) 100%),
                                url(https://ddragon.leagueoflegends.com/cdn/img/champion/centered/${
                                    champion()!.id === "Fiddlesticks"
                                        ? "FiddleSticks"
                                        : champion()!.id
                                }_0.jpg)`,
                                "background-position": props.mirror
                                    ? "left 0 top 22%"
                                    : "right 0 top 22%",
                                "background-size": "cover",
                                "background-repeat": "no-repeat",
                            }}
                        />

                        <span
                            class="absolute top-1/2 -translate-y-1/2 truncate display text-[1.5rem] text-neutral-50 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
                            classList={{
                                "left-3 right-24": !props.mirror,
                                "right-3 left-24 text-right": props.mirror,
                            }}
                        >
                            {championName(champion()!, config)}
                        </span>
                        <Show when={pick().hover}>
                            <span
                                class="absolute bottom-1.5 eyebrow text-amber-200!"
                                classList={{
                                    "left-3": !props.mirror,
                                    "right-3": props.mirror,
                                }}
                                title="Hovered in champion select, not locked in yet"
                            >
                                Hovering
                            </span>
                        </Show>

                        <div
                            class="absolute inset-y-0 flex items-center overflow-hidden"
                            classList={{
                                "right-1.5 justify-end": !props.mirror,
                                "left-1.5 justify-start flex-row-reverse":
                                    props.mirror,
                            }}
                        >
                            <For
                                each={[
                                    ...(champion()?.probabilityByRole.entries() ??
                                        []),
                                ]
                                    .filter(([, prob]) => prob > 0.05)
                                    .sort(
                                        ([, probA], [, probB]) => probB - probA,
                                    )}
                            >
                                {([role, probability]) => (
                                    <div
                                        class="flex flex-col items-center relative group mx-0.5 min-w-[2.25rem]"
                                        onClick={(e) => {
                                            // Don't select the slot for replacement
                                            e.stopPropagation();
                                            setPopoverVisible(false);
                                            setRole(
                                                pick().role === undefined
                                                    ? role
                                                    : undefined,
                                            );
                                        }}
                                        // @ts-ignore
                                        use:tooltip={{
                                            content: (
                                                <>
                                                    {pick().role !== undefined
                                                        ? "The champion is locked in this position, to choose an other position, click to unlock"
                                                        : "Click to lock the champion in this position, the current estimated position is highlighted"}
                                                </>
                                            ),
                                        }}
                                    >
                                        <div class="drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                                            <RoleIcon
                                                role={role}
                                                class="h-5"
                                                classList={{
                                                    "opacity-50":
                                                        teamCompRole() !== role,
                                                }}
                                            />
                                        </div>
                                        <Show when={pick().role === undefined}>
                                            <div
                                                class="text-[0.6875rem] tnum leading-tight text-neutral-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
                                                classList={{
                                                    "opacity-75":
                                                        teamCompRole() !== role,
                                                }}
                                                // @ts-ignore
                                                use:tooltip={{
                                                    content: (
                                                        <>
                                                            The probability of
                                                            this champion being
                                                            played in this
                                                            position
                                                        </>
                                                    ),
                                                }}
                                            >
                                                {formatPercentage(
                                                    probability,
                                                    1,
                                                )}
                                                <span class="text-[0.7em] opacity-70">
                                                    %
                                                </span>
                                            </div>
                                        </Show>
                                        <Icon
                                            path={
                                                pick().role === undefined
                                                    ? lockOpen
                                                    : lockClosed
                                            }
                                            class="absolute -top-1 -right-1.5 w-[14px]"
                                            classList={{
                                                "opacity-0 group-hover:opacity-100 group-hover:text-neutral-300":
                                                    pick().role === undefined,
                                            }}
                                            style={{
                                                filter:
                                                    pick().role !== undefined
                                                        ? "drop-shadow(2px 0 0 #121820) drop-shadow(-2px 0 0 #121820) drop-shadow(0 2px 0 #121820) drop-shadow(0 -2px 0 #121820)"
                                                        : undefined,
                                            }}
                                        />
                                    </div>
                                )}
                            </For>
                        </div>
                    </>
                </Show>

                <PickOptions team={props.team} index={props.index} />
            </ContextMenuTrigger>
            <PickOptionsContextMenuContent
                team={props.team}
                index={props.index}
            />
        </ContextMenu>
    );
}
