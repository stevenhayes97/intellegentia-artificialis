/** Wait until typing has stopped before asking for recommended matches. */
export const SUGGEST_PAUSE_MS = 1500;

export function createKeystrokePause(pauseMs: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;

  return {
    keystroke(run: () => void) {
      if (timer !== undefined) clearTimeout(timer);
      timer = setTimeout(run, pauseMs);
    },
    cancel() {
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
    },
  };
}