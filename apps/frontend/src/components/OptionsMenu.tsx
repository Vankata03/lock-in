import { Icon } from "solid-heroicons";
import { ellipsisVertical } from "solid-heroicons/solid";
import {
    cog_6Tooth,
    globeAlt,
    heart,
    map,
    questionMarkCircle,
} from "solid-heroicons/solid-mini";
import { Component, Show } from "solid-js";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuIcon,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "./common/DropdownMenu";
import { cn } from "../utils/style";
import { buttonVariants } from "./common/Button";

type Props = {
    setShowSettings: (show: boolean) => void;
    setShowFAQ: (show: boolean) => void;
    /** Undefined in the browser, where the ARAM data is unavailable. */
    onOpenAram?: () => void;
};

export const OptionsDropdownMenu: Component<Props> = (props) => {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger>
                <button
                    class={cn(
                        buttonVariants({
                            variant: "transparent",
                            size: "icon",
                        }),
                    )}
                >
                    <Icon path={ellipsisVertical} class="w-5" />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent class="w-56">
                <DropdownMenuLabel>Lock-In</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                    <Show when={props.onOpenAram}>
                        <DropdownMenuItem onSelect={() => props.onOpenAram?.()}>
                            <DropdownMenuIcon path={map} />
                            <span>ARAM</span>
                        </DropdownMenuItem>
                    </Show>
                    <DropdownMenuItem
                        onSelect={() => props.setShowSettings(true)}
                    >
                        <DropdownMenuIcon path={cog_6Tooth} />
                        <span>Settings</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => props.setShowFAQ(true)}>
                        <DropdownMenuIcon path={questionMarkCircle} />
                        <span>FAQ</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                        <a
                            href="https://leagueofitems.com"
                            target="_blank"
                            class="flex items-center"
                        >
                            <DropdownMenuIcon path={globeAlt} />
                            <span>LeagueOfItems</span>
                        </a>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                        <a
                            href="https://www.buymeacoffee.com/vigovlugt"
                            target="_blank"
                            class="flex items-center"
                        >
                            <DropdownMenuIcon path={heart} />
                            <span>Support DraftGap</span>
                        </a>
                    </DropdownMenuItem>
                </DropdownMenuGroup>
            </DropdownMenuContent>
        </DropdownMenu>
    );
};
