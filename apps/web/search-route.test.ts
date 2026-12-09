import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hashForSingleSearchMatch } from "./src/search-route.ts";

describe("hashForSingleSearchMatch", () => {
  // Checks that a single search match gives a #word hash for that entry.
  // When a search has only one result, the app opens the word directly instead of showing a list of one.
  it("returns a word hash for one match", () => {
    assert.equal(hashForSingleSearchMatch([{ key: "gladius" }]), "#word/gladius");
  });

  // Checks that entry keys are URL-encoded in the hash (res publica becomes res%20publica).
  // Keys with spaces or other characters would break the link otherwise.
  it("encodes entry keys", () => {
    assert.equal(hashForSingleSearchMatch([{ key: "malus1" }]), "#word/malus1");
    assert.equal(hashForSingleSearchMatch([{ key: "res publica" }]), "#word/res%20publica");
  });

  // Checks that no matches gives null.
  // With nothing to open, the app must stay on the results page.
  it("returns null when there are no matches", () => {
    assert.equal(hashForSingleSearchMatch([]), null);
  });

  // Checks that several matches give null.
  // The student has to choose between entries such as malus1 and malus2, so the app must not pick one for them.
  it("returns null when there are multiple matches", () => {
    assert.equal(
      hashForSingleSearchMatch([{ key: "malus1" }, { key: "malus2" }]),
      null,
    );
  });
});
