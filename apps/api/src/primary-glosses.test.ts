import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { primaryGlossParts, primaryGlossText } from "./dictionary/primary-glosses.ts";

describe("primaryGlossParts", () => {
  it("joins consecutive short headline ranks for imperium", () => {
    const ranked = [
      { rank: 1, definition: "command" },
      { rank: 2, definition: "empire" },
      { rank: 3, definition: "an order, a command, a direction" },
    ];
    assert.deepEqual(primaryGlossParts(ranked), ["command", "empire"]);
    assert.equal(primaryGlossText(ranked), "command, empire");
  });

  it("stops at a gap after rank 1", () => {
    const ranked = [
      { rank: 1, definition: "girl" },
      { rank: 3, definition: "in poetry, in particular, a sweetheart" },
    ];
    assert.deepEqual(primaryGlossParts(ranked), ["girl"]);
  });

  it("stops when a line is too long or contains a comma", () => {
    const ranked = [
      { rank: 1, definition: "still" },
      { rank: 2, definition: "yet" },
      { rank: 3, definition: "up to now, so far, hitherto" },
    ];
    assert.deepEqual(primaryGlossParts(ranked), ["still", "yet"]);
  });
});
