import { VariantProps, cva } from "class-variance-authority";
import { JSX, splitProps } from "solid-js";
import { cn } from "../../utils/style";

export const buttonVariants = cva(
    "inline-flex items-center justify-center gap-1.5 font-medium whitespace-nowrap rounded-full transition-[background-color,color,border-color] duration-150 ease-out select-none disabled:opacity-50 disabled:pointer-events-none",
    {
        variants: {
            variant: {
                primary:
                    "bg-amber-300 text-neutral-950 font-semibold hover:bg-amber-200 active:bg-amber-400",
                secondary:
                    "text-neutral-100 bg-white/[0.1] shadow-[inset_0_1px_0_rgb(255_255_255/0.12)] hover:bg-white/[0.17] hover:text-neutral-50",
                transparent:
                    "text-neutral-300 hover:text-neutral-50 hover:bg-white/[0.1]",
            },
            size: {
                default: "px-4 h-8 text-base",
                sm: "px-2.5 h-6 text-sm",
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
