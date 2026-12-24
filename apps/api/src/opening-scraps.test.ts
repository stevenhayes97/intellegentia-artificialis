// db-fix 0070: the end of an article's opening line is not listed as its first definition.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadWord } from "./dictionary/word.ts";

const data: { remove: [string, string][]; headers: [string, string][] } = JSON.parse(
  readFileSync(new URL("../db-fixes/0070-lewis-short-opening-scraps.json", import.meta.url), "utf8"),
);
const page = (key: string) => {
  const found = loadWord(key);
  assert.ok(found, `${key} has no entry`);
  return found;
};

describe("Lewis & Short entries with a split opening line", () => {
  // Checks every repaired entry: a learner should meet a meaning first, not "A." or "facio.",
  // and the opening line that the scrap came from should be on the page.
  it("start with a definition, not a scrap of the opening line", () => {
    for (const [key, scrap] of data.remove) {
      const found = page(key);
      assert.ok(found.lewisShort.length > 0, `${key} has no definitions left`);
      assert.notEqual(found.lewisShort[0].text, scrap, key);
      assert.ok(found.lewisShortHeader, `${key} has no opening line`);
    }
  });

  // Checks that the grammar and etymology in the scrap moved to the opening line instead of being lost.
  it("keep what the scrap said in the opening line", () => {
    for (const [key, header, first] of [
      ["hio", /1, v\. n\. and a\. \[weakened from ΧΑΩ/, /^Neutr\., to open/],
      ["simulo", /v\. a\. \[similis\]$/, /^In gen\., to make a thing like/],
      ["strepo", /3, v\. n\. and a\.$/, /^Neutr/],
      ["Chaos", /= Χάος\.$/, /^The boundless, empty space/],
    ] as const) {
      const found = page(key);
      assert.match(found.lewisShortHeader ?? "", header, key);
      assert.match(found.lewisShort[0].text, first, key);
    }
  });

  // Checks a real first definition that looks like a scrap: it must not be swept away with them.
  it("keep a short first definition that is a meaning", () => {
    assert.match(page("glacies").lewisShort[0].text, /^Ice/);
    assert.match(page("circa1").lewisShort[0].text, /^Adv/);
  });
});
