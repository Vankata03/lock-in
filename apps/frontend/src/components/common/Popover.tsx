import { Popover as PopoverPrimitive } from "@kobalte/core";
import { ComponentProps } from "solid-js";
import { cn } from "../../utils/style";

export const Popover = PopoverPrimitive.Root;

export const PopoverTrigger = PopoverPrimitive.Trigger;

type PopoverContentProps = ComponentProps<typeof PopoverPrimitive.Content>;

export function PopoverContent(props: PopoverContentProps) {
    return (
        <PopoverPrimitive.Portal>
            <PopoverPrimitive.Content
                class={cn(
                    "z-50 w-72 rounded-xl border border-white/[0.08] bg-neutral-900/95 backdrop-blur-xl p-4 shadow-[0_16px_48px_-12px_rgba(0,0,0,0.85)] outline-hidden animate-leave ui-expanded:animate-enter",
                    props.class,
                )}
                {...props}
            />
        </PopoverPrimitive.Portal>
    );
}
