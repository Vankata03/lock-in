import { ComponentProps, For } from "solid-js";
import { useDraft } from "../../contexts/DraftContext";
import { ROLES } from "@lockin/core/src/models/Role";
import { RoleIcon } from "../icons/roles/RoleIcon";
import { useDraftAnalysis } from "../../contexts/DraftAnalysisContext";
import { useDraftFilters } from "../../contexts/DraftFiltersContext";
import { SEGMENTS, segment } from "../common/segments";
import { cn } from "../../utils/style";

export function RoleFilter(props: ComponentProps<"span">) {
    const { selection } = useDraft();
    const { roleFilter, setRoleFilter } = useDraftFilters();
    const { getFilledRoles, roleFilterTeam } = useDraftAnalysis();

    const filledRoles = () =>
        (roleFilterTeam() && getFilledRoles(roleFilterTeam()!)) ?? new Set();

    return (
        <span {...props} class={cn(SEGMENTS, props.class)}>
            <For each={ROLES}>
                {(role) => (
                    <button
                        type="button"
                        class={segment(
                            roleFilter() === role,
                            "w-full px-1.5 sm:px-2.5",
                        )}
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
