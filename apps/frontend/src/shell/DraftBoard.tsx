import { TeamSidebar } from "../components/draft/TeamSidebar";

/**
 * Left pane of the split layout: both teams stacked so the draft stays
 * visible while the workspace on the right shows picks, analysis or builds.
 */
export function DraftBoard() {
    return (
        <aside
            class="flex flex-col gap-1.5 min-h-0 min-w-0"
            aria-label="Draft board"
        >
            <div class="flex-1 min-h-0">
                <TeamSidebar team="ally" />
            </div>
            <div class="flex-1 min-h-0">
                <TeamSidebar team="opponent" />
            </div>
        </aside>
    );
}
