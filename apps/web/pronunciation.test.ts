import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { stressSyllableLabel, syllableParts } from "./src/pronunciation.ts";

describe("pronunciation helpers", () => {
  it("splits dotted syllables and keeps multi-word phrases", () => {
    assert.deepEqual(syllableParts("pu·el·la"), [["pu", "el", "la"]]);
    assert.deepEqual(syllableParts("co·quī·na"), [["co", "quī", "na"]]);
    assert.deepEqual(syllableParts("Al·ba Ae·mi·lus"), [
      ["Al", "ba"],
      ["Ae", "mi", "lus"],
    ]);
  });

  it("labels stressed syllable ordinals", () => {
    assert.equal(stressSyllableLabel(2, 3), "2nd of 3");
    assert.equal(stressSyllableLabel(4, 5), "4th of 5");
    assert.equal(stressSyllableLabel(null, 3), null);
  });
});
