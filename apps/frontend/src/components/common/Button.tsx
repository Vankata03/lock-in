import { VariantProps, cva } from "class-variance-authority";
import { JSX, splitProps } from "solid-js";
import { cn } from "../../utils/style";

export const buttonVariants = cva(
    "inline-flex items-center justify-center gap-1.5 font-medium whitespace-nowrap rounded-sm transition-[background-color,color,border-color] duration-150 ease-out select-none disabled:opacity-50 disabled:pointer-events-none",
    {
        variants: {
            variant: {
                primary:
                    "bg-amber-300 text-neutral-950 font-semibold hover:bg-amber-200 active:bg-amber-400",
                secondary:
                    "text-neutral-100 border border-line-strong bg-surface hover:bg-neutral-800 hover:border-neutral-600 hover:text-neutral-50",
                transparent:
                    "text-neutral-300 hover:text-neutral-50 hover:bg-white/[0.06]",
            },
            size: {
                default: "px-3 h-8 text-base",
                sm: "px-2 h-6 text-sm",
                icon: "h-8 w-8 p-0",
            },
        },
        defaultVariants: {
            variant: "primary",
            size: "default",
        },
    },
);

type Props = JSX.ButtonHTMLAttributes<HTMLButtonElement> &
    VariantProps<typeof buttonVariants>;

export function Button(props: Props) {
    const [local, other] = splitProps(props, ["children", "variant", "size"]);

    return (
        <button {...other} class={cn(buttonVariants(local), props.class)}>
            {local.children}
        </button>
    );
}
