import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  comparesRelatives,
  expandAbbreviations,
  originLang,
  originLead,
  readWordOrigin,
  rootHref,
  type WordOrigin,
} from "./src/word-origin.ts";

const origin = (fields: Partial<WordOrigin>): WordOrigin => ({
  relation: null,
  language: null,
  form: null,
  meaning: null,
  certainty: null,
  via: null,
  viaForm: null,
  roots: [],
  note: null,
  sources: null,
  lewisShort: null,
  ...fields,
});

describe("readWordOrigin", () => {
  // Checks that a well-formed origin from the API is kept as sent.
  // The Origin section builds its wording and links from it.
  it("reads a formed word with its roots", () => {
    const sent = origin({
      relation: "formed",
      language: "Latin",
      roots: [{ form: "ob", key: "ob", gloss: "towards" }],
    });
    assert.deepEqual(readWordOrigin(sent), sent);
  });

  // Checks that a missing or empty origin reads as none, as from an API that predates the field.
  // The page must not show a heading with nothing under it.
  it("reads nothing as no origin", () => {
    assert.equal(readWordOrigin(undefined), null);
    assert.equal(readWordOrigin({ relation: null, lewisShort: " " }), null);
    assert.equal(readWordOrigin({ relation: "invented" }), null);
  });
});

describe("originLead", () => {
  // Checks that a doubtful loan is worded as doubtful.
  // Presenting a theory as fact would mislead learners.
  it("hedges by certainty", () => {
    const loan = { relation: "borrowed", language: "Etruscan" } as const;
    assert.equal(originLead(origin(loan)), "Borrowed from Etruscan");
    assert.equal(originLead(origin({ ...loan, certainty: "probable" })), "Probably borrowed from Etruscan");
    assert.equal(originLead(origin({ ...loan, certainty: "possible" })), "Possibly borrowed from Etruscan");
  });

  // Checks that an entry with only Lewis & Short's wording gets no claim of its own.
  // Those texts often list cognates, which must not be read as loans.
  it("says nothing when the relation is not known", () => {
    assert.equal(originLead(origin({ lewisShort: "kindr. with ῥόδον" })), null);
  });
});

describe("links and languages", () => {
  // Checks that a root with one entry links to it, and an ambiguous one to a search.
  // Guessing between homographs would send the learner to the wrong word.
  it("links roots", () => {
    assert.equal(rootHref({ form: "caput", key: "caput", gloss: null }), "#word/caput");
    assert.equal(rootHref({ form: "cūdo", key: null, gloss: null }), "#search/c%C5%ABdo");
  });

  // Checks that Greek source words are tagged as ancient Greek.
  // Screen readers choose a voice from this tag.
  it("tags the source language", () => {
    assert.equal(originLang("Greek"), "grc");
    assert.equal(originLang("Punic"), undefined);
  });
});

describe("expandAbbreviations", () => {
  // Checks that the language names and hedges are written out, and citations left alone.
  // A learner cannot be expected to know "kindr. with Sanscr."
  it("writes out Lewis & Short's abbreviations", () => {
    assert.equal(expandAbbreviations("kindr. with ῥόδον"), "related to Greek ῥόδον");
    assert.equal(
      expandAbbreviations("perh. Sanscr. root tarsh-; cf. O. H. Germ. durst"),
      "perhaps Sanskrit root tarsh-; compare Old High German durst",
    );
    assert.equal(expandAbbreviations("Punic, Quint. 1, 5, 57"), "Punic, Quint. 1, 5, 57");
  });
});

describe("naming the languages", () => {
  // Checks that Greek letters are called Greek, once, and Zend by its modern name.
  // Not every learner knows the alphabet on sight.
  it("names Greek and Avestan", () => {
    assert.equal(
      expandAbbreviations("Zend, madha; cf. μάθος, also medicus"),
      "Avestan, madha; compare Greek μάθος, also medicus",
    );
    assert.equal(expandAbbreviations("fr. ἄκρις and κεραυνός"), "fr. Greek ἄκρις and κεραυνός");
    assert.equal(expandAbbreviations("Gr. μέδομαι, μήστωρ"), "Greek μέδομαι, μήστωρ");
    assert.equal(expandAbbreviations("Gr. root γεν-, in γένος"), "Greek root γεν-, in γένος");
  });

  // Checks that compared words are flagged only when there is no origin line.
  // A compared Greek word reads as the source when nothing says otherwise.
  it("flags compared words", () => {
    assert.equal(comparesRelatives(origin({ lewisShort: "cf. μάθος" })), true);
    assert.equal(comparesRelatives(origin({ lewisShort: "Heb. destruction" })), false);
    assert.equal(comparesRelatives(origin({ relation: "inherited", lewisShort: "cf. μάθος" })), false);
  });
});
