import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { grammarHref, searchHref, wordHref } from "./src/page-links.ts";

describe("page links", () => {
  // Checks that word and search links encode spaces and macrons, so any entry key or query makes a working link.
  it("encodes entry keys and queries", () => {
    assert.equal(wordHref("nec1"), "#word/nec1");
    assert.equal(wordHref("res publica"), "#word/res%20publica");
    assert.equal(searchHref("cūdo"), "#search/c%C5%ABdo");
  });

  // Checks the address of a Grammar tab. Readers may save these links, so they must not change by accident.
  it("gives each Grammar tab an address", () => {
    assert.equal(grammarHref("set-phrases"), "#grammar/set-phrases");
  });
});
