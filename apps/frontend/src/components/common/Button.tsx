import { VariantProps, cva } from "class-variance-authority";
import { JSX, splitProps } from "solid-js";
import { cn } from "../../utils/style";

export const buttonVariants = cva(
    "inline-flex items-center justify-center gap-2 font-medium rounded-lg transition duration-150 ease-out select-none disabled:opacity-50 disabled:pointer-events-none active:scale-[0.98]",
    {
        variants: {
            variant: {
                primary:
                    "bg-amber-300 text-neutral-950 font-semibold shadow-[0_1px_0_rgba(255,255,255,0.35)_inset,0_6px_20px_-8px_rgba(244,198,94,0.6)] hover:bg-amber-200",
                secondary:
                    "text-neutral-200 border border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.08] hover:text-neutral-50",
                transparent:
                    "text-neutral-300 hover:text-neutral-50 hover:bg-white/[0.07]",
            },
            size: {
                default: "px-3.5 h-9 text-sm",
                sm: "px-2.5 h-7 text-xs",
                icon: "h-9 w-9 p-0",
            },
        },
        defaultVariants: {
            variant: "primary",
            size: "default",
        },
    },
);

type Props = JSX.HTMLAttributes<HTMLButtonElement> &
    VariantProps<typeof buttonVariants>;

export function Button(props: Props) {
    const [local, other] = splitProps(props, ["children", "variant", "size"]);

    return (
        <button {...other} class={cn(buttonVariants(local), props.class)}>
            {local.children}
        </button>
    );
}
