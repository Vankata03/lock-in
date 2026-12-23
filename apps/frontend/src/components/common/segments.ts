import { cn } from "../../utils/style";

/** A pill that holds a few choices side by side. */
export const SEGMENTS =
    "isolate inline-flex items-center gap-0.5 rounded-full bg-black/20 p-0.5 shadow-[inset_0_0_0_1px_var(--color-line)]";

/** One choice in it; the selected one is a lighter pill. */
export const segment = (selected: boolean, className?: string) =>
    cn(
        "relative inline-flex h-7 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-medium text-neutral-300 transition-colors duration-150 hover:enabled:text-neutral-50 focus:z-10 disabled:opacity-35",
        selected &&
            "bg-white/[0.16] font-semibold text-neutral-50 shadow-[inset_0_1px_0_rgb(255_255_255/0.14)]",
        className,
    );
