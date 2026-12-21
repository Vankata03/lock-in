import { ComponentProps, For } from "solid-js";
import { useDraft } from "../../contexts/DraftContext";
import { ROLES } from "@lockin/core/src/models/Role";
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
            class={cn(
                "isolate inline-flex items-center rounded-sm border border-line-strong divide-x divide-line-strong overflow-hidden",
                props.class,
            )}
        >
            <For each={ROLES}>
                {(role) => (
                    <button
                        type="button"
                        class="w-full relative inline-flex justify-center items-center h-[30px] px-1.5 sm:px-2.5 text-neutral-400 transition-colors duration-150 hover:enabled:text-neutral-100 hover:enabled:bg-white/[0.05] focus:z-10 disabled:opacity-30"
                        classList={{
                            ["bg-amber-300/[0.12] text-amber-200! shadow-[inset_0_-2px_0_var(--color-amber-300)]"]:
                                roleFilter() === role,
                        }}
                        aria-pressed={roleFilter() === role}
                        onClick={() =>
                            roleFilter() === role
                                ? setRoleFilter(undefined)
                                : setRoleFilter(role)
                        }
                        disabled={filledRoles().has(role) || !selection.team}
                    >
                        <RoleIcon role={role} class="h-[18px]" />
                    </button>
                )}
            </For>
        </span>
    );
}
