import { isRecord } from "../json.ts";
import { ApiError, GENERIC_TUTOR_OFFLINE, requestJson, saysNotOk, userFacingHttpError } from "./client.ts";

/** Poll long-running generate/grade jobs so mobile tab suspension does not drop tutor work. */
const TUTOR_JOB_POLL_MS = 1_500;
const TUTOR_JOB_MAX_WAIT_MS = 600_000;
let resumeTutorJobPoll: (() => void) | null = null;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function pageIsHidden(): boolean {
  return typeof document !== "undefined" && document.visibilityState === "hidden";
}

function waitUntilPageVisible(): Promise<void> {
  if (typeof document === "undefined" || document.visibilityState === "visible") {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        document.removeEventListener("visibilitychange", onVisible);
        resolve();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
  });
}

/** Call when the tab becomes visible again so an in-flight tutor job keeps polling. */
export function resumeTutorJobPolling(): void {
  resumeTutorJobPoll?.();
}

/** Thrown when the caller aborts a tutor request (e.g. the student cancels grading). */
export class TutorRequestCancelled extends Error {
  constructor() {
    super("Request cancelled.");
    this.name = "TutorRequestCancelled";
  }
}

/** Polls a background generate or grade job until it finishes; rejects when it fails, times out, or is cancelled. */
export async function waitForTutorJob(jobId: string, invalidMessage: string, signal?: AbortSignal): Promise<unknown> {
  const started = Date.now();

  return new Promise((resolve, reject) => {
    let settled = false;

    const onAbort = () => finish(() => reject(new TutorRequestCancelled()));

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", onAbort);
      resumeTutorJobPoll = null;
      fn();
    };

    if (signal?.aborted) {
      onAbort();
      return;
    }
    signal?.addEventListener("abort", onAbort);

    const poll = async (): Promise<void> => {
      if (settled) return;
      try {
        while (Date.now() - started < TUTOR_JOB_MAX_WAIT_MS) {
          if (pageIsHidden()) {
            await waitUntilPageVisible();
            if (settled) return;
          }

          const data = await requestJson(
            `/api/tutor/job/${encodeURIComponent(jobId)}`,
            { method: "GET" },
            GENERIC_TUTOR_OFFLINE,
            invalidMessage,
          );
          if (settled) return;

          const status = isRecord(data) ? data.status : undefined;
          if (status === "done") {
            finish(() => resolve(data));
            return;
          }
          if (status === "failed" || saysNotOk(data)) {
            finish(() => reject(new ApiError(userFacingHttpError(data, 500, invalidMessage))));
            return;
          }

          await sleep(TUTOR_JOB_POLL_MS);
          if (settled) return;
        }
        finish(() => reject(new ApiError(invalidMessage)));
      } catch (err) {
        if (pageIsHidden()) {
          await waitUntilPageVisible();
          if (!settled) {
            await poll();
          }
          return;
        }
        finish(() => reject(err instanceof ApiError ? err : new ApiError(invalidMessage)));
      }
    };

    resumeTutorJobPoll = () => {
      void poll();
    };
    void poll();
  });
}
