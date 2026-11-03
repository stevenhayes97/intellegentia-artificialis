import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SUGGEST_PAUSE_MS, createKeystrokePause } from "./src/suggest-pause.ts";

describe("search suggestions wait for a pause", () => {
  it("uses a 0.65 second pause", () => {
    assert.equal(SUGGEST_PAUSE_MS, 650);
  });

  it("runs once after keystrokes stop", async () => {
    const pause = createKeystrokePause(30);
    const seen: string[] = [];
    pause.keystroke(() => seen.push("first"));
    pause.keystroke(() => seen.push("second"));
    await delay(50);
    assert.deepEqual(seen, ["second"]);
  });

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