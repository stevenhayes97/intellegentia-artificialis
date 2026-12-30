import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { markedRuns } from "./src/marked-runs.ts";
import { phraseRuns } from "./src/phrase-words.ts";
import phrases from "./src/set-phrases.json" with { type: "json" };
import { SET_PHRASE_GROUPS, setPhrasesFor } from "./src/set-phrases.ts";

describe("set phrases", () => {
  // Checks that the page for et explains et ... et as both ... and, with the word-for-word reading beside it.
  // Translating it as "and ... and" is the puzzle the section exists to solve.
  it("explains et ... et on the page for et", () => {
    const [phrase] = setPhrasesFor("et");
    assert.equal(phrase?.latin, "et ... et");
    assert.equal(phrase?.literal, "and ... and");
    assert.equal(phrase?.english, "both ... and");
  });

  // Checks that a phrase made of different words appears on the page of each one.
  // A reader may look up either half of ne ... quidem.
  it("shows a phrase on the page of every word in it", () => {
    for (const key of ["ne1", "quidem"]) {
      assert.ok(
        setPhrasesFor(key).some((phrase) => phrase.latin === "nē ... quidem"),
        key,
      );
    }
  });

  // Checks that a word in no phrase gets an empty list, so its page shows no empty section.
  it("gives other words no phrases", () => {
    assert.deepEqual(setPhrasesFor("puella"), []);
  });

  // Checks that the Grammar page's groups hold every phrase in the list exactly once, and that no group is empty.
  // A phrase with a misspelled group would show on its word pages but be missing from the Grammar page.
  it("lists every phrase in one group of the Grammar page", () => {
    const grouped = SET_PHRASE_GROUPS.flatMap((group) => group.phrases.map((phrase) => phrase.latin));
    assert.deepEqual(grouped.toSorted(), phrases.map((phrase) => phrase.latin).toSorted());
    for (const group of SET_PHRASE_GROUPS) assert.ok(group.phrases.length > 0, group.title);
  });

  // Checks that each word of a phrase carries its own dictionary entry, and the dots between them none.
  // nec is filed as nec1, so a link built from the spelling alone would open the wrong page.
  it("gives each word of a phrase its dictionary entry", () => {
    assert.deepEqual(phraseRuns({ latin: "neque, nec ... nec", words: { neque: "neque", nec: "nec1" } }), [
      { text: "neque", entryKey: "neque" },
      { text: ", ", entryKey: null },
      { text: "nec", entryKey: "nec1" },
      { text: " ... ", entryKey: null },
      { text: "nec", entryKey: "nec1" },
    ]);
  });

  // Checks that the text between asterisks is marked and the asterisks are gone.
  // Otherwise readers would see stray asterisks, or the wrong words in bold.
  it("splits a sentence into marked and plain runs", () => {
    assert.deepEqual(markedRuns("*Et* pater *et* mater."), [
      { text: "Et", marked: true },
      { text: " pater ", marked: false },
      { text: "et", marked: true },
      { text: " mater.", marked: false },
    ]);
  });
});
