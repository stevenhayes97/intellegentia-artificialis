import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hashForSingleSearchMatch } from "./src/search-route.ts";

describe("hashForSingleSearchMatch", () => {
  it("returns a word hash for one match", () => {
    assert.equal(hashForSingleSearchMatch([{ key: "gladius" }]), "#word/gladius");
  });

  it("encodes entry keys", () => {
    assert.equal(hashForSingleSearchMatch([{ key: "malus1" }]), "#word/malus1");
    assert.equal(hashForSingleSearchMatch([{ key: "res publica" }]), "#word/res%20publica");
  });

  it("returns null when there are no matches", () => {
    assert.equal(hashForSingleSearchMatch([]), null);
  });

  it("returns null when there are multiple matches", () => {
    assert.equal(
      hashForSingleSearchMatch([{ key: "malus1" }, { key: "malus2" }]),
      null,
    );
  });
});
