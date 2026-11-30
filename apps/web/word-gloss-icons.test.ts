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

  it("maps only the concrete homograph, not its namesakes", () => {
    const slugs = new Set([...SLUGS, "fire", "apple", "bone", "rooster"]);
    assert.equal(svgSlugForWordKey("flamma1", slugs, "flame"), "fire");
    assert.equal(svgSlugForWordKey("malum2", slugs, "apple"), "apple");
    assert.equal(svgSlugForWordKey("malum1", slugs, null), null);
    assert.equal(svgSlugForWordKey("os2", slugs, "bone"), "bone");
    assert.equal(svgSlugForWordKey("os1", slugs, "mouth"), null);
    assert.equal(svgSlugForWordKey("gallus1", slugs, "cock"), "rooster");
    assert.equal(svgSlugForWordKey("Gallus2", slugs, null), null);
  });

  it("maps abstract nouns with an obvious emblem", () => {
    assert.equal(svgSlugForWordKey("pax1", SLUGS, "peace"), "pantheon/minerva");
  });

  it("maps theatre words to the comedy and tragedy masks", () => {
    const slugs = new Set([...SLUGS, "theatre-masks", "mask"]);
    assert.equal(svgSlugForWordKey("theatrum", slugs, "theatre"), "theatre-masks");
    assert.equal(svgSlugForWordKey("tragoedia", slugs, "tragedy"), "theatre-masks");
    assert.equal(svgSlugForWordKey("persona", slugs, "mask"), "mask");
  });

  it("maps os1 (mouth) to lips without touching os2 (bone)", () => {
    const slugs = new Set([...SLUGS, "lips", "bone"]);
    assert.equal(svgSlugForWordKey("os1", slugs, "mouth"), "lips");
    assert.equal(svgSlugForWordKey("os2", slugs, "bone"), "bone");
  });

  it("does not match comb inside combat or combination", () => {
    const slugs = new Set([...SLUGS, "comb"]);
    assert.equal(svgSlugForWordKey("pecten", slugs, "comb"), "comb");
    assert.equal(svgSlugForWordKey("dimicatio", slugs, "combat"), null);
  });

  it("gives Brutus the dagger but leaves the adjective brutus (dull) alone", () => {
    const slugs = new Set([...SLUGS, "dagger"]);
    assert.equal(svgSlugForWordKey("Brutus2", slugs, null), "dagger");
    assert.equal(svgSlugForWordKey("brutus1", slugs, "dull"), null);
  });

  it("maps milk to the carton and salt to the shaker", () => {
    const slugs = new Set([...SLUGS, "milk", "salt"]);
    assert.equal(svgSlugForWordKey("lac", slugs, "milk"), "milk");
    assert.equal(svgSlugForWordKey("sal", slugs, "salt"), "salt");
    assert.equal(svgSlugForWordKey("salio1", slugs, "salt"), "salt");
  });

  it("maps boy and girl to their own icons", () => {
    const slugs = new Set([...SLUGS, "boy", "girl"]);
    assert.equal(svgSlugForWordKey("puer", slugs, "boy"), "boy");
    assert.equal(svgSlugForWordKey("puella", slugs, "girl"), "girl");
    assert.equal(svgSlugForWordKey("puellaris", slugs, "girlish"), null);
  });

  it("maps man, woman, sailor and pirate", () => {
    const slugs = new Set([...SLUGS, "man", "woman", "sailor", "pirate"]);
    assert.equal(svgSlugForWordKey("vir", slugs, "man"), "man");
    assert.equal(svgSlugForWordKey("mulier", slugs, "woman"), "woman");
    assert.equal(svgSlugForWordKey("nauta", slugs, "sailor"), "sailor");
    assert.equal(svgSlugForWordKey("pirata", slugs, "pirate"), "pirate");
    assert.equal(svgSlugForWordKey("homo", slugs, "person"), null);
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
