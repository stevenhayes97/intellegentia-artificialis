import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { backgroundBuild } from "./dictionary/background-build.ts";
import { searchForms, suggestWithForms } from "./dictionary/search.ts";
import { warmDictionary } from "./dictionary/warm.ts";

/** Holds the event loop for about `ms`, like a step of a real index build. */
function busy(ms: number): void {
  const until = performance.now() + ms;
  while (performance.now() < until);
}

describe("backgroundBuild", () => {
  // Checks that other work runs while a build is being warmed.
  // A build that ran in one piece at server start stalled every request, health checks included, for seconds.
  it("lets other work run between slices", async () => {
    let finished = false;
    const index = backgroundBuild(function* () {
      for (let step = 0; step < 20; step += 1) {
        busy(3);
        yield;
      }
      finished = true;
      return "built";
    });
    const warming = index.warm();
    let turns = 0;
    while (!finished) {
      await new Promise((resolve) => setImmediate(resolve));
      turns += 1;
    }
    await warming;
    assert.ok(turns > 2, `other work had ${turns} turns`);
    assert.equal(index.get(), "built");
  });

  // Checks that a request arriving during the warm-up finishes the same build and gets the whole value.
  // Starting again would do the work twice, and a partial index would drop search results.
  it("finishes a half-done build on demand without repeating steps", async () => {
    const steps: number[] = [];
    const index = backgroundBuild(function* () {
      for (let step = 0; step < 10; step += 1) {
        busy(3);
        steps.push(step);
        yield;
      }
      return [...steps];
    });
    const warming = index.warm();
    assert.ok(steps.length < 10);
    const value = index.get();
    assert.deepEqual(value, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    await warming;
    assert.equal(index.get(), value);
    assert.equal(steps.length, 10);
  });

  // Checks that a build that failed is tried again on the next use.
  // One failure at server start must not leave search broken until a restart.
  it("starts afresh after a failure", async () => {
    let attempts = 0;
    const index = backgroundBuild(function* () {
      attempts += 1;
      yield;
      if (attempts === 1) throw new Error("first try");
      return attempts;
    });
    await assert.rejects(index.warm(), /first try/);
    assert.equal(index.get(), 2);
  });
});

describe("warmDictionary", () => {
  // Checks that searches made during the warm-up answer the same as after it.
  // The server accepts requests while its indexes are still being built.
  it("answers searches the same during and after the warm-up", async () => {
    const answers = () => [suggestWithForms("am"), searchForms("scythe"), searchForms("Rome", { mode: "english" })];
    const warming = warmDictionary();
    const during = answers();
    await warming;
    assert.deepEqual(answers(), during);
    assert.ok(during.every((list) => list.matches.length > 0));
  });
});
