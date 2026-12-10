import { ComponentProps, For } from "solid-js";
import { useDraft } from "../../contexts/DraftContext";
import { ROLES } from "@draftgap/core/src/models/Role";
import { RoleIcon } from "../icons/roles/RoleIcon";
import { useDraftAnalysis } from "../../contexts/DraftAnalysisContext";
import { useDraftFilters } from "../../contexts/DraftFiltersContext";
import { cn } from "../../utils/style";

export function RoleFilter(props: ComponentProps<"span">) {
    const { selection } = useDraft();
    const { roleFilter, setRoleFilter } = useDraftFilters();
    const { getFilledRoles, roleFilterTeam } = useDraftAnalysis();

    const filledRoles = () =>
        (roleFilterTeam() && getFilledRoles(roleFilterTeam()!)) ?? new Set();

    return (
        <span
            {...props}
            class={cn("isolate inline-flex items-center gap-0.5 rounded-xl bg-white/[0.04] p-1 ring-1 ring-inset ring-white/[0.06]", props.class)}
        >
            <For each={ROLES}>
                {(role) => (
                    <button
                        type="button"
                        class="w-full relative inline-flex justify-center items-center rounded-lg h-8 px-1.5 sm:px-2.5 text-neutral-400 transition duration-150 hover:enabled:text-neutral-100 hover:enabled:bg-white/[0.05] focus:z-10 disabled:opacity-30"
                        classList={{
                            ["bg-white/[0.1] text-neutral-50! shadow-[0_1px_0_rgba(255,255,255,0.06)_inset,0_2px_8px_-2px_rgba(0,0,0,0.6)]"]: roleFilter() === role,
                        }}
                        aria-pressed={roleFilter() === role}
                        onClick={() =>
                            roleFilter() === role
                                ? setRoleFilter(undefined)
                                : setRoleFilter(role)
                        }
                        disabled={filledRoles().has(role) || !selection.team}
                    >
                        <RoleIcon role={role} class="h-5" />
                    </button>
                )}
            </For>
        </span>
    );
}
