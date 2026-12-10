import { Dialog as DialogPrimitives } from "@kobalte/core";
import { ComponentProps, Show } from "solid-js";
import { cn } from "../../utils/style";
import { Icon } from "solid-heroicons";
import { xMark } from "solid-heroicons/solid";

export const Dialog = DialogPrimitives.Root;

export const DialogTrigger = DialogPrimitives.Trigger;

function DialogPortal(props: ComponentProps<typeof DialogPrimitives.Portal>) {
    return (
        <DialogPrimitives.Portal {...props}>
            <div class="fixed inset-0 z-50 flex items-start justify-center sm:items-center">
                {props.children}
            </div>
        </DialogPrimitives.Portal>
    );
}

function DialogOverlay(props: ComponentProps<typeof DialogPrimitives.Overlay>) {
    return (
        <DialogPrimitives.Overlay
            {...props}
            class={cn(
                "fixed inset-0 bg-black/60 backdrop-blur-sm transition-colors",
                props.class,
            )}
        />
    );
}

export function DialogContent(
    props: ComponentProps<typeof DialogPrimitives.Content> & {
        canClose?: boolean;
    },
) {
    return (
        <DialogPortal>
            <DialogOverlay class="ui-expanded:animate-enter-opacity animate-leave-opacity" />
            <DialogPrimitives.Content
                {...props}
                class={cn(
                    "fixed z-50 grid w-full gap-5 rounded-2xl bg-primary p-6 max-w-lg border border-white/[0.08] shadow-[0_24px_80px_-20px_rgba(0,0,0,0.9)] max-h-[calc(100%-4rem)] overflow-y-auto animate-dialog-leave ui-expanded:animate-dialog-enter",
                    props.class,
                )}
            >
                {props.children}
                <Show when={props.canClose ?? true}>
                    <DialogPrimitives.CloseButton class="absolute right-4 top-4 grid place-items-center h-8 w-8 rounded-lg text-neutral-400 transition hover:bg-white/[0.07] hover:text-neutral-100 disabled:pointer-events-none">
                        <Icon path={xMark} class="h-5" />
                    </DialogPrimitives.CloseButton>
                </Show>
            </DialogPrimitives.Content>
        </DialogPortal>
    );
}

export function DialogHeader(props: ComponentProps<"div">) {
    return (
        <div
            {...props}
            class={cn(
                "flex flex-col space-y-1.5 text-center sm:text-left",
                props.class,
            )}
        >
            {props.children}
        </div>
    );
}

export function DialogFooter(props: ComponentProps<"div">) {
    return (
        <div
            {...props}
            class={cn(
                "flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2",
                props.class,
            )}
        >
            {props.children}
        </div>
    );
}

export function DialogTitle(
    props: ComponentProps<typeof DialogPrimitives.Title>,
) {
    return (
        <DialogPrimitives.Title
            {...props}
            class={cn(
                "text-xl font-semibold tracking-tight leading-tight text-neutral-50",
                props.class,
            )}
        >
            {props.children}
        </DialogPrimitives.Title>
    );
}

export function DialogDescription(
    props: ComponentProps<typeof DialogPrimitives.Description>,
) {
    return (
        <DialogPrimitives.Description
            {...props}
            class={cn("text-sm text-neutral-400", props.class)}
        >
            {props.children}
        </DialogPrimitives.Description>
    );
}
