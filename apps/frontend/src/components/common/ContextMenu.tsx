import { ContextMenu as ContextMenuPrimitive } from "@kobalte/core";
import { ComponentProps } from "solid-js";

import { cn } from "../../utils/style";

export const ContextMenu = ContextMenuPrimitive.Root;

export const ContextMenuTrigger = ContextMenuPrimitive.Trigger;

export function ContextMenuContent(
    props: ComponentProps<typeof ContextMenuPrimitive.Content>,
) {
    return (
        <ContextMenuPrimitive.Portal>
            <ContextMenuPrimitive.Content
                {...props}
                class={cn(
                    "z-50 min-w-40 overflow-hidden rounded-xl border border-white/[0.08] bg-neutral-900/95 backdrop-blur-xl p-1 shadow-[0_16px_48px_-12px_rgba(0,0,0,0.85)] animate-leave ui-expanded:animate-enter",
                    props.class,
                )}
            >
                {props.children}
            </ContextMenuPrimitive.Content>
        </ContextMenuPrimitive.Portal>
    );
}
