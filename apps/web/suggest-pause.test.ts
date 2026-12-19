import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SUGGEST_PAUSE_MS, createKeystrokePause } from "./src/suggest-pause.ts";

describe("search suggestions wait for a pause", () => {
  // Checks that the pause before suggestions is 0.65 seconds.
  // This value balances quick feedback against sending a request on every keystroke.
  it("uses a 0.65 second pause", () => {
    assert.equal(SUGGEST_PAUSE_MS, 650);
  });

  // Checks that after several quick keystrokes only the last action runs, once typing stops.
  // Running every keystroke would flood the API and its rate limit, and show results for half-typed words.
  it("runs once after keystrokes stop", async () => {
    const pause = createKeystrokePause(30);
    const seen: string[] = [];
    pause.keystroke(() => seen.push("first"));
    pause.keystroke(() => seen.push("second"));
    await delay(50);
    assert.deepEqual(seen, ["second"]);
  });

  // Checks that a pending action does not run after cancel.
  // Clearing the box or leaving the page must stop a suggestion request that is no longer wanted.
  it("does not run after cancel", async () => {
    const pause = createKeystrokePause(30);
    let ran = false;
    pause.keystroke(() => {
      ran = true;
    });
    pause.cancel();
    await delay(50);
    assert.equal(ran, false);
  });
});

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
