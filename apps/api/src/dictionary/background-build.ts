/** How long one slice of a background build may hold the event loop before requests get a turn. */
const SLICE_MS = 8;

export type BackgroundBuild<T> = {
  /** The built value. Finishes the build at once when it is not ready, keeping what is already done. */
  get(): T;
  /** Builds in short slices, answering waiting requests between them. */
  warm(): Promise<void>;
};

/**
 * An in-memory index that is built once, on first use or ahead of time. `build` is a generator
 * that yields between small steps: `warm` runs it a slice at a time, so a long build at server
 * start does not stall every request, and a request that needs the index early finishes the same
 * build instead of starting again.
 */
export function backgroundBuild<T>(build: () => Generator<void, T, void>): BackgroundBuild<T> {
  let done: { value: T } | null = null;
  let running: Generator<void, T, void> | null = null;

  /** Runs the build until it ends or `until` passes; true once it has ended. */
  const advance = (until: number): boolean => {
    if (done) return true;
    running ??= build();
    try {
      do {
        const step = running.next();
        if (step.done) {
          done = { value: step.value };
          running = null;
          return true;
        }
      } while (performance.now() < until);
      return false;
    } catch (err) {
      // A generator that threw cannot go on: the next use starts afresh.
      running = null;
      throw err;
    }
  };

  return {
    get() {
      if (!done) advance(Infinity);
      return done!.value;
    },
    async warm() {
      while (!advance(performance.now() + SLICE_MS)) {
        await new Promise<void>((resolve) => setImmediate(resolve));
      }
    },
  };
}
