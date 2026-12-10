import { ComponentProps } from "solid-js";
import { Switch as SwitchPrimitives } from "@kobalte/core";
import { cn } from "../../utils/style";

export function Switch(props: ComponentProps<typeof SwitchPrimitives.Root>) {
    return (
        <SwitchPrimitives.Root
            {...props}
            class={cn(
                "relative inline-flex h-6 w-11 bg-white/[0.1] shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out hover:bg-white/[0.16]",
                {
                    "bg-amber-300 hover:bg-amber-300": props.checked,
                },
                props.class,
            )}
        >
            <SwitchPrimitives.Input />
            <SwitchPrimitives.Control class="w-full">
                <SwitchPrimitives.Thumb
                    aria-hidden="true"
                    class={cn(
                        "pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.5)] ring-0 transition duration-200 ease-in-out",
                        {
                            "translate-x-5": props.checked,
                            "translate-x-0": !props.checked,
                        },
                    )}
                />
            </SwitchPrimitives.Control>
        </SwitchPrimitives.Root>
    );
}
