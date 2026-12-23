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
                    "z-50 min-w-40 overflow-hidden pop rounded-2xl p-1.5 animate-leave ui-expanded:animate-enter",
                    props.class,
                )}
            >
                {props.children}
            </ContextMenuPrimitive.Content>
        </ContextMenuPrimitive.Portal>
    );
}
