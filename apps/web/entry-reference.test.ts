import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  readEntryReference,
  referenceHref,
  referenceLead,
  referenceNote,
  referenceTag,
} from "./src/entry-reference.ts";

describe("readEntryReference", () => {
  // Checks that a well-formed cross-reference from the API is kept as sent.
  // The word page and search results build their link and wording from it.
  it("reads a cross-reference", () => {
    assert.deepEqual(readEntryReference({ relation: "see", target: "abicio", targetKey: "abicio", detail: null }), {
      relation: "see",
      target: "abicio",
      targetKey: "abicio",
      detail: null,
    });
  });

  // Checks that a false reading never carries a target, even if the API sent one.
  // False readings are not words, so the UI must not link them to anything.
  it("drops any target from a false reading", () => {
    assert.deepEqual(readEntryReference({ relation: "spurious", target: "x", targetKey: "x", detail: null }), {
      relation: "spurious",
      target: null,
      targetKey: null,
      detail: null,
    });
  });

  // Checks that missing, unknown or empty references read as ordinary entries.
  // A malformed field must not put a misleading label on a real word.
  it("treats malformed values as no reference", () => {
    assert.equal(readEntryReference(null), null);
    assert.equal(readEntryReference({ relation: "unknown", target: "x" }), null);
    assert.equal(readEntryReference({ relation: "see", target: " " }), null);
  });
});

describe("referenceHref", () => {
  // Checks that a resolved target links to its word page and an unresolved one to a search.
  // When several homographs match (acer1, acer2), the search lists them all.
  it("links the word page or a search", () => {
    assert.equal(referenceHref({ relation: "see", target: "abicio", targetKey: "abicio", detail: null }), "#word/abicio");
    assert.equal(referenceHref({ relation: "see_end", target: "ācer", targetKey: null, detail: null }), "#search/%C4%81cer");
    assert.equal(referenceHref({ relation: "see", target: "ambi-", targetKey: null, detail: null }), "#search/ambi");
  });

  // Checks that a false reading gets no link.
  it("never links a false reading", () => {
    assert.equal(referenceHref({ relation: "spurious", target: null, targetKey: null, detail: null }), null);
  });
});

describe("reference wording", () => {
  // Checks the tags and lead words students see, and that the UI text has no em dashes.
  it("labels false readings and cross-references", () => {
    assert.equal(referenceTag({ relation: "spurious", target: null, targetKey: null, detail: null }).label, "false reading");
    assert.equal(referenceTag({ relation: "see", target: "a", targetKey: null, detail: null }).label, "cross-reference");
    assert.equal(referenceLead({ relation: "same_as", target: "a", targetKey: null, detail: null }), "Same as");
    assert.equal(referenceLead({ relation: "see_end", target: "a", targetKey: null, detail: null }), "See");
    for (const relation of ["spurious", "see", "same_as", "see_end"] as const) {
      const note = referenceNote({ relation, target: "a", targetKey: null, detail: "II. E." });
      const tag = referenceTag({ relation, target: "a", targetKey: null, detail: null });
      for (const text of [note.before, note.after, tag.label, tag.title]) assert.ok(!text.includes("—"), text);
    }
  });

  // Checks that a named section is shown after the target.
  it("names the section", () => {
    assert.match(referenceNote({ relation: "see", target: "accipio", targetKey: "accipio", detail: "II. E." }).after, /section II\. E\./);
  });
});
