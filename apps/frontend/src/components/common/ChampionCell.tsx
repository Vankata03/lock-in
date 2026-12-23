import { Show } from "solid-js";
import { overflowEllipsis } from "../../utils/strings";
import { ChampionIcon } from "../icons/ChampionIcon";
import { useDataset } from "../../contexts/DatasetContext";
import { useUser } from "../../contexts/UserContext";
import { championName } from "../../utils/i18n";

interface Props {
    championKey: string;
    nameMaxLength?: number;
    hideName?: boolean;
}

export default function ChampionCell(props: Props) {
    const { dataset } = useDataset();
    const { config } = useUser();

    const championData = () => dataset()!.championData[props.championKey];
    const name = () => championName(championData(), config);

    return (
        <div class="flex items-center gap-3">
            <ChampionIcon
                championKey={props.championKey}
                size={36}
                class="rounded-[10px]"
            />
            <Show when={!props.hideName}>
                <span class="truncate text-[1.0625rem] font-semibold text-neutral-50">
                    {props.nameMaxLength
                        ? overflowEllipsis(name(), props.nameMaxLength)
                        : name()}
                </span>
            </Show>
        </div>
    );
}
