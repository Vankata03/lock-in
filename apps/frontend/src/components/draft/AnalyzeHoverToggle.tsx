import { useDraftAnalysis } from "../../contexts/DraftAnalysisContext";
import { tooltip } from "../../directives/tooltip";
import { Icon } from "solid-heroicons";
import { eye, eyeSlash } from "solid-heroicons/solid";
import { cn } from "../../utils/style";
import { buttonVariants } from "../common/Button";
// eslint-disable-next-line
tooltip;

export function AnalyzeHoverToggle() {
    const { analyzeHovers, setAnalyzeHovers } = useDraftAnalysis();

    return (
        <button
            // @ts-ignore
            use:tooltip={{
                content: "Analyze hovered champions in the draft",
            }}
            onClick={() => setAnalyzeHovers(!analyzeHovers())}
            class={cn(
                buttonVariants({ variant: "secondary", size: "icon" }),
                "h-10 w-10 rounded-xl",
                analyzeHovers() &&
                    "text-amber-200 bg-amber-300/10 border-amber-300/25 hover:bg-amber-300/15",
                !analyzeHovers() && "text-neutral-500",
            )}
        >
            <Icon path={analyzeHovers() ? eye : eyeSlash} class="w-4 h-4" />
        </button>
    );
}
