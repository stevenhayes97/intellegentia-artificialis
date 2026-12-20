import type { Challenge } from "altcha-lib";

/**
 * ALTCHA proof of work for the paid tutor routes (generate, grade, translate). The API hands out a
 * signed challenge; the page solves it in background workers (well under a second on a laptop) and
 * sends the answer in the X-Altcha header. Nothing is shown to the visitor and no other site is
 * contacted: the API makes and checks the challenges itself (apps/api/src/human-check.ts).
 *
 * One proof is solved ahead of time, when a tutor page opens and again after each use, so a
 * visitor rarely waits for it.
 */

export const ALTCHA_HEADER = "X-Altcha";
export const ALTCHA_CHALLENGE_PATH = "/api/altcha/challenge";
/** The API's code for a missing, wrong, expired, or reused proof. */
export const HUMAN_CHECK_FAILED = "human_check_failed";

/** Solve again rather than send a prefetched proof this close to its expiry. */
const EXPIRY_MARGIN_MS = 60_000;
const SOLVE_TIMEOUT_MS = 60_000;
const MAX_WORKERS = 4;

/** `payload` is null when the API serves no challenges (checks turned off), so none is needed. */
export type HumanProof = { payload: string | null; expiresAtMs: number };
export type HumanProofSolver = (apiBase: string) => Promise<HumanProof>;

/** The challenge request failed; `status` is its HTTP status, or 0 when it never got an answer. */
export class HumanCheckError extends Error {
  readonly status: number;

  constructor(message: string, status = 0) {
    super(message);
    this.name = "HumanCheckError";
    this.status = status;
  }
}

function createWorker(): Worker {
  return new Worker(new URL("./altcha-worker.ts", import.meta.url), { type: "module" });
}

async function solveInBrowser(apiBase: string): Promise<HumanProof> {
  let response: Response;
  try {
    response = await fetch(`${apiBase}${ALTCHA_CHALLENGE_PATH}`, { cache: "no-store" });
  } catch (err) {
    throw new HumanCheckError(err instanceof Error ? err.message : String(err));
  }
  if (response.status === 404) return { payload: null, expiresAtMs: 0 };
  if (!response.ok) throw new HumanCheckError(`challenge request answered ${response.status}`, response.status);

  const challenge = (await response.json()) as Challenge;
  // Loaded on first use, so pages without the tutor do not download the solver.
  const { solveChallenge, solveChallengeWorkers } = await import("altcha-lib");
  const solution =
    typeof Worker === "function"
      ? await solveChallengeWorkers({
          challenge,
          concurrency: Math.min(MAX_WORKERS, Math.max(1, navigator.hardwareConcurrency || 2)),
          createWorker,
          timeout: SOLVE_TIMEOUT_MS,
        })
      : await solveChallenge({
          challenge,
          deriveKey: (await import("altcha-lib/algorithms/web/pbkdf2")).deriveKey,
          timeout: SOLVE_TIMEOUT_MS,
        });
  if (!solution) throw new HumanCheckError("challenge not solved in time");
  return {
    payload: btoa(JSON.stringify({ challenge, solution })),
    expiresAtMs: (challenge.parameters.expiresAt ?? 0) * 1000,
  };
}

let solver: HumanProofSolver = solveInBrowser;
let pending: { apiBase: string; proof: Promise<HumanProof> } | null = null;

function startSolving(apiBase: string): Promise<HumanProof> {
  const proof = solver(apiBase);
  pending = { apiBase, proof };
  // A failed prefetch is dropped; the next call solves afresh.
  proof.catch(() => {
    if (pending?.proof === proof) pending = null;
  });
  return proof;
}

/** Starts solving a proof in the background, if one is not already on its way. */
export function warmHumanProof(apiBase: string): void {
  if (pending?.apiBase !== apiBase) startSolving(apiBase);
}

/**
 * A proof for one tutor call (null when the API needs none). Uses the prefetched proof unless
 * `fresh`, then starts solving the next one.
 */
export async function takeHumanProof(apiBase: string, fresh = false): Promise<string | null> {
  const prefetched = !fresh && pending?.apiBase === apiBase ? pending.proof : null;
  pending = null;
  let proof: HumanProof;
  try {
    proof = prefetched ? await prefetched : await solver(apiBase);
  } catch (err) {
    if (!prefetched) throw err;
    proof = await solver(apiBase);
  }
  if (proof.expiresAtMs && proof.expiresAtMs - Date.now() < EXPIRY_MARGIN_MS) {
    proof = await solver(apiBase);
  }
  if (proof.payload !== null) warmHumanProof(apiBase);
  return proof.payload;
}

/** Tests replace the browser solver (no workers or Web Crypto challenges in Node); null restores it. */
export function setHumanProofSolver(next: HumanProofSolver | null): void {
  solver = next ?? solveInBrowser;
  pending = null;
}
