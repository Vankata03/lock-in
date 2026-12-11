import { createRoot, createSignal } from "solid-js";
import type { OwnBuildAdvice } from "@draftgap/core/src/snapshot/build-lockin-snapshot";
import {
    LockInSnapshot,
    lockInSnapshotStoreName,
} from "@draftgap/core/src/snapshot/lockin-snapshot";
import { writeStore } from "./local-store";

const adviceState = createRoot(() => {
    const [advice, setAdvice] = createSignal<OwnBuildAdvice>();
    return { advice, setAdvice };
});

/**
 * The Build Advice the Builds view last showed for the Player's own
 * champion. The lock-in snapshot takes its Coachless data from here, so no
 * second Coachless fetch is made.
 */
export const ownBuildAdvice = adviceState.advice;

export function publishOwnBuildAdvice(advice: OwnBuildAdvice) {
    adviceState.setAdvice(advice);
}

/** Saves the snapshot under `snapshots/<gameId>`, replacing an earlier one. */
export async function saveLockInSnapshot(snapshot: LockInSnapshot) {
    await writeStore(lockInSnapshotStoreName(snapshot.gameId), snapshot);
}
