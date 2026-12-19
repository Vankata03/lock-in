import { Icon } from "solid-heroicons";
import { magnifyingGlass, xMark } from "solid-heroicons/solid-mini";
import { Show } from "solid-js";

type Props = {
    value: string;
    onInput: (value: string) => void;
    ref?: (el: HTMLInputElement) => void;
};

/**
 * Search box for settings. Esc is handled by the settings window, which
 * clears the query before letting a second Esc close the dialog.
 */
export function SettingsSearchField(props: Props) {
    let input: HTMLInputElement | undefined;

    return (
        <div class="relative">
            <Icon
                path={magnifyingGlass}
                class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500"
                aria-hidden="true"
            />
            <input
                ref={(el) => {
                    input = el;
                    props.ref?.(el);
                }}
                type="search"
                aria-label="Search settings"
                aria-keyshortcuts="Control+F /"
                placeholder="Search settings"
                autocomplete="off"
                spellcheck={false}
                value={props.value}
                onInput={(e) => props.onInput(e.currentTarget.value)}
                class="h-9 w-full rounded-lg bg-white/[0.04] pl-9 pr-9 text-sm text-neutral-100 placeholder:text-neutral-500 ring-1 ring-inset ring-white/[0.08] transition-[background-color,box-shadow] duration-150 ease-out hover:bg-white/[0.06] focus:bg-white/[0.06] focus:outline-none focus:ring-amber-300/60 [&::-webkit-search-cancel-button]:hidden"
            />
            <Show when={props.value}>
                <button
                    type="button"
                    aria-label="Clear search"
                    class="absolute right-1 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-md text-neutral-400 transition-colors duration-150 hover:bg-white/[0.08] hover:text-neutral-100"
                    onClick={() => {
                        props.onInput("");
                        input?.focus();
                    }}
                >
                    <Icon path={xMark} class="h-4 w-4" />
                </button>
            </Show>
        </div>
    );
}
