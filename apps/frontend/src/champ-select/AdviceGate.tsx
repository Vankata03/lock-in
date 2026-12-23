import { ParentComponent, Show } from "solid-js";
import { useDraftView } from "../contexts/DraftViewContext";
import { abyssMode } from "../aram/useAram";
import { useChampSelectQueue } from "./useChampSelectQueue";

/** "Advice is off in <queue>" when the current champion select gets no advice. */
export function adviceOffText(label: string) {
    return `Advice is off in ${label}`;
}

/**
 * Shows its children (Draft Advice suggestions) unless the current champion
 * select is in a queue without advice; then a short note instead.
 */
export const AdviceGate: ParentComponent = (props) => {
    const queue = useChampSelectQueue();
    const { setCurrentDraftView } = useDraftView();
    return (
        <Show
            when={queue()?.adviceEnabled !== false}
            fallback={
                <div class="card flex-1 grid place-items-center px-6 py-10 text-center text-sm text-neutral-400">
                    <Show
                        when={abyssMode(queue()!.kind)}
                        fallback={`${adviceOffText(queue()!.label)}. The draft board still follows the client.`}
                    >
                        <p>
                            Win rates and builds for this mode are in{" "}
                            <button
                                class="font-medium text-amber-300 underline-offset-2 hover:underline"
                                onClick={() =>
                                    setCurrentDraftView({ type: "aram" })
                                }
                            >
                                ARAM
                            </button>
                            .
                        </p>
                    </Show>
                </div>
            }
        >
            {props.children}
        </Show>
    );
};
