import { Icon } from "solid-heroicons";
import { funnel } from "solid-heroicons/solid";
import { ButtonGroup, ButtonGroupOption } from "../common/ButtonGroup";
import { Popover, PopoverContent, PopoverTrigger } from "../common/Popover";
import { useUser } from "../../contexts/UserContext";
import { buttonVariants } from "../common/Button";
import { cn } from "../../utils/style";

export function FilterMenu() {
    const { config, setConfig } = useUser();

    const minGameCountOptions: ButtonGroupOption<number>[] = [
        500, 1000, 2500, 5000,
    ].map((n) => ({
        value: n,
        label: n.toString(),
    }));

    return (
        <Popover>
            <PopoverTrigger
                class={cn(
                    buttonVariants({ variant: "secondary", size: "icon" }),
                    "h-10 w-10 rounded-xl",
                )}
                aria-label="Filters"
            >
                <Icon path={funnel} class="w-4" />
            </PopoverTrigger>
            <PopoverContent>
                <span class="text-sm font-semibold block mb-0.5 text-neutral-50">
                    Filters
                </span>
                <span class="text-xs block mb-2.5 text-neutral-400">
                    Minimum game count (last 7 days)
                </span>
                <ButtonGroup
                    options={minGameCountOptions}
                    selected={config.minGames}
                    onChange={(value: number) =>
                        setConfig({
                            minGames: value,
                        })
                    }
                />
            </PopoverContent>
        </Popover>
    );
}
