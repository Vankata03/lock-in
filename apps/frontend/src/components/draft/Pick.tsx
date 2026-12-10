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
import { Role } from "@draftgap/core/src/models/Role";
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
                class="group/pick flex-1 min-h-0 relative overflow-hidden rounded-[10px] bg-white/[0.025] ring-1 ring-inset ring-white/[0.05] cursor-pointer transition duration-200 ease-out hover:ring-white/[0.14] hover:bg-white/[0.04]"
                classList={{
                    "ring-2! ring-amber-300/80! bg-amber-300/[0.05]! shadow-[0_0_24px_-6px_rgba(244,198,94,0.45)]":
                        isSelected(),
                }}
                onClick={() => select(props.team, props.index)}
                onMouseOver={onMouseOver}
                onMouseOut={onMouseOut}
            >
                <Show when={!champion()}>
                    <div class="absolute inset-0 flex flex-col justify-center px-3.5">
                        <span
                            class="text-sm font-medium text-neutral-600 transition-colors"
                            classList={{
                                "text-neutral-100!": isSelected(),
                            }}
                        >
                            Pick {props.index + 1}
                        </span>
                        <Show when={isSelected()}>
                            <span class="mt-0.5 text-[11px] leading-tight text-amber-200/80">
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
                                "background-image": `linear-gradient(100deg, rgba(7, 9, 13, 0.85) 0%, rgba(7, 9, 13, 0.25) 55%, rgba(7, 9, 13, 0) 100%), linear-gradient(to top, rgba(7, 9, 13, 0.85) 0%, rgba(7, 9, 13, 0) 55%),
                                url(https://ddragon.leagueoflegends.com/cdn/img/champion/centered/${
                                    champion()!.id === "Fiddlesticks"
                                        ? "FiddleSticks"
                                        : champion()!.id
                                }_0.jpg)`,
                                "background-position": "center 20%",
                                "background-size": "cover",
                            }}
                        />

                        <span class="absolute top-2.5 left-3.5 right-9 truncate text-[15px] font-semibold tracking-tight leading-tight text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
                            {championName(champion()!, config)}
                        </span>
                        <Show when={pick().hover}>
                            <span
                                class="absolute top-8 left-3.5 text-[10px] font-semibold uppercase tracking-wider rounded-md bg-black/55 backdrop-blur-sm ring-1 ring-inset ring-white/10 px-1.5 py-0.5 text-neutral-200"
                                title="Hovered in champion select, not locked in yet"
                            >
                                Hovering
                            </span>
                        </Show>

                        <div
                            class="absolute bottom-1.5 left-0 right-1 flex justify-end overflow-x-auto pt-1 overflow-y-hidden"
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
                                        class="flex flex-col items-center relative group mx-1"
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
                                                class="h-6 lg:h-7"
                                                classList={{
                                                    "opacity-50":
                                                        teamCompRole() !== role,
                                                }}
                                            />
                                        </div>
                                        <Show when={pick().role === undefined}>
                                            <div
                                                class="text-[11px] font-semibold tnum leading-tight text-neutral-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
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
                                                        ? "drop-shadow(2px 0 0 #07090d) drop-shadow(-2px 0 0 #07090d) drop-shadow(0 2px 0 #07090d) drop-shadow(0 -2px 0 #07090d)"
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
