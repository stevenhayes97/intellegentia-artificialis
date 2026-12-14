import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { lookupCurated } from "./dictionary/curated-lookup.ts";
import { loadWord } from "./dictionary/word.ts";

describe("lookupCurated", () => {
  // Checks that an inflected form (puellam) is resolved to its lemma puella, with ranked curated definitions starting at rank 1.
  // Students click on inflected words in sentences, so the lookup must find the dictionary word behind the form.
  it("returns curated glosses for an inflected Latin form", () => {
    const result = lookupCurated("puellam");
    assert.equal(result.ok, true);
    assert.equal(result.query, "puellam");
    assert.equal(result.stopword, false);
    assert.ok(result.word);
    assert.equal(result.word.key, "puella");
    assert.ok(result.word.definitions.length > 0);
    assert.equal(result.word.definitions[0]?.rank, 1);
    assert.ok(result.matches.length > 0);
  });

  // Checks that a blank query returns no word and no matches.
  // An empty lookup must give an empty result rather than an error or an arbitrary word.
  it("returns null when the query is empty", () => {
    const result = lookupCurated("  ");
    assert.equal(result.word, null);
    assert.deepEqual(result.matches, []);
  });

  // Checks that a query matching nothing in the dictionary returns no word.
  // The UI needs a clear empty result so it can say the word was not found instead of showing a wrong entry.
  it("returns null when nothing in the dictionary matches", () => {
    const result = lookupCurated("zznotaword");
    assert.equal(result.word, null);
  });

  // Checks that English mode turns girl into a Latin lemma for girl, with puella among the matches.
  // English to Latin lookup is how students find the Latin word they need for a translation.
  it("resolves english mode girl to a girl lemma", () => {
    const result = lookupCurated("girl", { mode: "english" });
    assert.equal(result.stopword, false);
    assert.ok(result.word);
    assert.ok(["puella", "puera"].includes(result.word.key));
    assert.ok(result.matches.some((match) => match.key === "puella"));
  });

  // Checks that English words with no Latin counterpart, like the, are marked as stopwords and get no lemma or matches.
  // Latin has no article, and matching the would show misleading entries.
  it("marks English words with no Latin counterpart as stopwords", () => {
    const result = lookupCurated("the", { mode: "english" });
    assert.equal(result.stopword, true);
    assert.equal(result.word, null);
    assert.deepEqual(result.matches, []);
  });

  // Checks that that offers ille and qui, with ille shown first, in both english and dictionary mode.
  // Function words with a Latin equivalent must be looked up, not refused as stopwords.
  it("offers ille and qui for that, in english and dictionary mode", () => {
    for (const mode of ["english", "dictionary"] as const) {
      const result = lookupCurated("that", { mode });
      assert.equal(result.stopword, false, mode);
      assert.equal(result.word?.key, "ille", mode);
      const keys = result.matches.map((match) => match.key);
      assert.ok(keys.includes("ille") && keys.includes("qui1"), `${mode}: ${keys.join(",")}`);
    }
  });

  // Checks that when the Latin sentence is given as context, the lemma that appears in it (puella) is preferred for girl.
  // When a student looks up an English word from a sentence pair, the Latin word actually used in that sentence is the most helpful answer.
  it("prefers a lemma from Latin context", () => {
    const result = lookupCurated("girl", {
      mode: "english",
      contextLatin: "Puella in horto ambulat.",
    });
    assert.ok(result.word);
    assert.equal(result.word.key, "puella");
  });

  // Checks that the looked-up word carries the word page's principal parts and grammar.
  // The Sentences word lookup shows "rex, rēgis" with the stem rēg bold, then noun · masculine · declension III.
  it("sends the principal parts, genitive stem and grammar of the word", () => {
    const rex = lookupCurated("rex").word;
    const page = loadWord("rex1");
    assert.equal(rex?.key, "rex1");
    assert.equal(rex?.principal, page?.word.principal);
    assert.deepEqual(rex?.principalHighlight, page?.word.principalHighlight);
    assert.deepEqual(rex?.principalHighlight, { genitiveStem: "rēg", genitiveEnding: "is" });
    assert.equal(rex?.class, "noun");
    assert.equal(rex?.partOfSpeech, page?.word.partOfSpeech);
    assert.equal(rex?.gender, "M");
    assert.equal(rex?.declension, 3);
    assert.equal(rex?.conjugation, null);

    const amo = lookupCurated("amat").word;
    assert.equal(amo?.key, "amo");
    assert.equal(amo?.class, "verb");
    assert.equal(amo?.conjugation, 1);
    assert.equal(amo?.principalHighlight, null);
    assert.equal(amo?.principal, loadWord("amo")?.word.principal);
  });

  // Checks that English mode (the Sentences page) also carries the grammar of the Latin word.
  it("sends the grammar in English mode too", () => {
    const word = lookupCurated("king", { mode: "english" }).word;
    assert.ok(word);
    assert.ok(word.principal, "principal parts");
    assert.notEqual(word.class, "other");
  });
});
