import { Component, Show, createMemo } from "solid-js";
import { useDataset } from "../contexts/DatasetContext";
import { getVisibleChampionKey, useDraft } from "../contexts/DraftContext";
import { useLolClient } from "../contexts/LolClientContext";

/**
 * What the see-through panels float on: the Player's champion, blurred and
 * dimmed, the way the game shows through the overlay. Outside champion select
 * it follows your team's last filled slot, and with no pick it is plain night
 * blue. The dimming keeps small text on it readable for every champion's art
 * (at least 4.5:1, measured). The blur is on one still image, not on the panels, so scrolling
 * repaints nothing.
 */
export const Backdrop: Component = () => {
    const { dataset } = useDataset();
    const { allyTeam } = useDraft();
    const { pickOrder } = useLolClient();

    const championId = createMemo(() => {
        const mine = pickOrder().myPick;
        const pick = mine
            ? allyTeam[mine.slotIndex]
            : [...allyTeam].reverse().find((p) => p.championKey);
        const key = pick && getVisibleChampionKey(pick, true);
        const id = key ? dataset()?.championData[key]?.id : undefined;
        return id === "Fiddlesticks" ? "FiddleSticks" : id;
    });

    return (
        <div
            class="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-canvas"
            aria-hidden="true"
        >
            <div class="absolute inset-0 bg-[radial-gradient(60rem_36rem_at_20%_-10%,#2c4763,transparent_70%),radial-gradient(50rem_36rem_at_90%_10%,#3a3258,transparent_70%)]" />
            <Show when={championId()} keyed>
                {(id) => (
                    <div
                        class="absolute -inset-16 animate-[enter-opacity_0.7s_ease-out] bg-cover blur-[20px] brightness-[0.6] saturate-[1.5]"
                        style={{
                            "background-image": `url(https://ddragon.leagueoflegends.com/cdn/img/champion/centered/${id}_0.jpg)`,
                            "background-position": "center 20%",
                        }}
                    />
                )}
            </Show>
            <div class="absolute inset-0 bg-[linear-gradient(rgb(13_19_27/0.45),rgb(13_19_27/0.72)_60%)]" />
        </div>
    );
};
