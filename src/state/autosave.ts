import type { PersistedAppState } from "../core/types";

export type SaveStatus = "saving" | "saved" | "failed";

export function createAutosave(
  write: (state: PersistedAppState) => Promise<void>,
  report: (status: SaveStatus) => void
) {
  let pending: PersistedAppState | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let revision = 0;

  const flush = async () => {
    if (!pending) return;
    clearTimeout(timer);
    const state = pending;
    const saving = revision;
    pending = undefined;
    report("saving");
    try {
      await write(state);
      if (saving === revision) report("saved");
    } catch {
      if (saving !== revision) return;
      pending = state;
      report("failed");
    }
  };

  const schedule = (state: PersistedAppState) => {
    pending = state;
    revision++;
    report("saving");
    clearTimeout(timer);
    timer = setTimeout(flush, 220);
  };
  return { schedule, flush };
}
