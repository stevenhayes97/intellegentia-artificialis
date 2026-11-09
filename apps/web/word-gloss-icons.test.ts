import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { svgSlugForWordKey } from "./src/word-gloss-icon-resolve.ts";

const SLUGS = new Set([
  "aquila",
  "dog",
  "gladius",
  "legionary",
  "temple",
  "cathedral",
  "lightning-bolt",
  "roman-priest",
  "pantheon/apollo",
  "pantheon/juno",
  "pantheon/minerva",
  "pantheon/mercury",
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

  it("resolves pantheon emblems without map rows", () => {
    assert.equal(svgSlugForWordKey("Apollo", SLUGS), "pantheon/apollo");
    assert.equal(svgSlugForWordKey("Juno", SLUGS), "pantheon/juno");
    assert.equal(svgSlugForWordKey("Minerva", SLUGS), "pantheon/minerva");
  });

  it("maps sacerdos to the Roman priest icon", () => {
    assert.equal(svgSlugForWordKey("sacerdos1", SLUGS), "roman-priest");
  });

  it("maps Latin deity keys that differ from pantheon file names", () => {
    assert.equal(svgSlugForWordKey("Mercurius", SLUGS), "pantheon/mercury");
  });

  it("returns null when nothing matches", () => {
    assert.equal(svgSlugForWordKey("zzznope", SLUGS), null);
  });

  it("maps soldier glosses to legionary (many-to-one)", () => {
    assert.equal(svgSlugForWordKey("miles1", SLUGS), "legionary");
    assert.equal(svgSlugForWordKey("zzznope", SLUGS, "soldier"), "legionary");
    assert.equal(svgSlugForWordKey("zzznope", SLUGS, "Roman infantry"), "legionary");
  });
});
