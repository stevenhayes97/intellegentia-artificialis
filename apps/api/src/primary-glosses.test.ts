import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { primaryGlossParts, primaryGlossText } from "./dictionary/primary-glosses.ts";

describe("primaryGlossParts", () => {
  // Checks that short consecutive definitions from rank 1 (command, empire) are joined into the headline gloss and long ones are left out.
  // The headline gloss is the quick meaning shown for a word, so it should list the main short senses and leave long explanations to the full entry.
  it("joins consecutive short headline ranks for imperium", () => {
    const ranked = [
      { rank: 1, definition: "command" },
      { rank: 2, definition: "empire" },
      { rank: 3, definition: "an order, a command, a direction" },
    ];
    assert.deepEqual(primaryGlossParts(ranked), ["command", "empire"]);
    assert.equal(primaryGlossText(ranked), "command, empire");
  });

  // Checks that the headline gloss stops at rank 1 when rank 2 is missing.
  // A gap means the next definition is not a direct headline sense, so including it would show a misleading quick meaning.
  it("stops at a gap after rank 1", () => {
    const ranked = [
      { rank: 1, definition: "girl" },
      { rank: 3, definition: "in poetry, in particular, a sweetheart" },
    ];
    assert.deepEqual(primaryGlossParts(ranked), ["girl"]);
  });

  // Checks that the headline gloss stops at the first definition that contains a comma or is too long.
  // Long or comma-separated lines are explanations, not short glosses, and would clutter the headline.
  it("stops when a line is too long or contains a comma", () => {
    const ranked = [
      { rank: 1, definition: "still" },
      { rank: 2, definition: "yet" },
      { rank: 3, definition: "up to now, so far, hitherto" },
    ];
    assert.deepEqual(primaryGlossParts(ranked), ["still", "yet"]);
  });
});
