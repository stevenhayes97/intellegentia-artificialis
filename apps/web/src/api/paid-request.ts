import {
  ALTCHA_CHALLENGE_PATH,
  ALTCHA_HEADER,
  HUMAN_CHECK_FAILED,
  HumanCheckError,
  takeHumanProof,
  warmHumanProof,
} from "../human-check.ts";
import { ApiError, apiBase, apiErrorOf, RATE_LIMIT_MESSAGE, reportClientFetchFailure } from "./client.ts";
import { TutorRequestCancelled } from "./tutor-job.ts";

/** Solves the next tutor call's proof of work in the background; call when a tutor page opens. */
export function prepareTutorProof(): void {
  warmHumanProof(apiBase());
}

/** The X-Altcha header for one paid tutor call, or none when the API asks for no proof. */
async function humanProofHeaders(fresh: boolean, offlineMessage: string): Promise<Record<string, string>> {
  let proof: string | null;
  try {
    proof = await takeHumanProof(apiBase(), fresh);
  } catch (err) {
    reportClientFetchFailure(ALTCHA_CHALLENGE_PATH, err);
    throw new ApiError(err instanceof HumanCheckError && err.status === 429 ? RATE_LIMIT_MESSAGE : offlineMessage);
  }
  return proof ? { [ALTCHA_HEADER]: proof } : {};
}

async function refusedProof(response: Response): Promise<boolean> {
  if (response.status !== 403) return false;
  try {
    return apiErrorOf(await response.clone().json()).code === HUMAN_CHECK_FAILED;
  } catch {
    return false;
  }
}

/**
 * POSTs to a paid tutor route (generate, grade, translate) with a proof of work. When the API
 * refuses the proof (expired, or issued by another API replica), solves a fresh one and tries
 * once more. Throws ApiError when no proof can be had, and fetch's own error when offline.
 */
export async function postTutor(
  path: string,
  headers: Record<string, string>,
  body: string,
  offlineMessage: string,
  signal?: AbortSignal,
): Promise<Response> {
  for (let fresh = false; ; fresh = true) {
    const proof = await humanProofHeaders(fresh, offlineMessage);
    if (signal?.aborted) throw new TutorRequestCancelled();
    const response = await fetch(`${apiBase()}${path}`, {
      method: "POST",
      headers: { ...headers, ...proof },
      body,
      signal,
    });
    if (fresh || !(await refusedProof(response))) return response;
  }
}
