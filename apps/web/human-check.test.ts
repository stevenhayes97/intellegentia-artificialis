import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { setHumanProofSolver, takeHumanProof, warmHumanProof, type HumanProof } from "./src/human-check.ts";

const BASE = "http://tutor.test";

/** A solver that records each call and answers with numbered proofs that expire at `expiresAtMs()`. */
function countingSolver(expiresAtMs: () => number = () => 0) {
  const calls: string[] = [];
  setHumanProofSolver(async (apiBase): Promise<HumanProof> => {
    calls.push(apiBase);
    return { payload: `proof-${calls.length}`, expiresAtMs: expiresAtMs() };
  });
  return calls;
}

afterEach(() => {
  setHumanProofSolver(null);
});

describe("takeHumanProof", () => {
  // Checks that a proof solved ahead of time is the one used, and that the next one starts right after.
  // Solving ahead is what keeps the check from adding a wait to each tutor call.
  it("uses the prefetched proof and starts the next", async () => {
    const calls = countingSolver();
    warmHumanProof(BASE);
    warmHumanProof(BASE);
    assert.equal(calls.length, 1, "warming twice solves once");
    assert.equal(await takeHumanProof(BASE), "proof-1");
    assert.equal(calls.length, 2, "the next proof is on its way");
    assert.equal(await takeHumanProof(BASE), "proof-2");
  });

  // Checks that `fresh` ignores the prefetched proof.
  // The caller asks for a fresh proof after the API refused one, so the prefetched one may be bad too.
  it("solves anew when asked for a fresh proof", async () => {
    countingSolver();
    warmHumanProof(BASE);
    assert.equal(await takeHumanProof(BASE, true), "proof-2");
  });

  // Checks that a proof close to its expiry is replaced before it is sent.
  // A tab left open for a long time would otherwise send an expired proof and need a retry.
  it("replaces a proof that is about to expire", async () => {
    let expiresAt = Date.now() + 5_000;
    const calls = countingSolver(() => expiresAt);
    warmHumanProof(BASE);
    await Promise.resolve();
    expiresAt = Date.now() + 10 * 60_000;
    assert.equal(await takeHumanProof(BASE), "proof-2");
    assert.equal(calls.length, 3);
  });

  // Checks that a failed prefetch does not fail the call: it solves again.
  // The prefetch may have run while the visitor was offline a moment ago.
  it("recovers from a failed prefetch", async () => {
    let attempts = 0;
    setHumanProofSolver(async () => {
      attempts += 1;
      if (attempts === 1) throw new Error("offline");
      return { payload: `proof-${attempts}`, expiresAtMs: 0 };
    });
    warmHumanProof(BASE);
    assert.equal(await takeHumanProof(BASE), "proof-2");
  });

  // Checks that no proof is prefetched when the API needs none.
  // With the checks off, solving ahead would only send extra requests.
  it("does not prefetch when the API needs no proof", async () => {
    let attempts = 0;
    setHumanProofSolver(async () => {
      attempts += 1;
      return { payload: null, expiresAtMs: 0 };
    });
    assert.equal(await takeHumanProof(BASE), null);
    assert.equal(attempts, 1);
  });
});
