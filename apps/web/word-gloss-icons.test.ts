import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { svgSlugForWordKey } from "./src/word-gloss-icon-resolve.ts";

const SLUGS = new Set([
  "aquila",
  "dog",
  "gladius",
  "temple",
  "cathedral",
  "lightning-bolt",
]);

describe("svgSlugForWordKey", () => {
  it("matches homograph keys via lemma to Latin basename", () => {
    assert.equal(svgSlugForWordKey("aquila1", SLUGS), "aquila");
    assert.equal(svgSlugForWordKey("gladius", SLUGS), "gladius");
  });

  it("maps lemmas to English SVG basenames", () => {
    assert.equal(svgSlugForWordKey("canis1", SLUGS), "dog");
    assert.equal(svgSlugForWordKey("fulmen", SLUGS), "lightning-bolt");
  });

  it("prefers per-entry overrides", () => {
    assert.equal(svgSlugForWordKey("aedes", SLUGS), "cathedral");
    assert.equal(svgSlugForWordKey("templum", SLUGS), "temple");
  });

  it("returns null when nothing matches", () => {
    assert.equal(svgSlugForWordKey("zzznope", SLUGS), null);
  });
});
