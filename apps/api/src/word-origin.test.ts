// db-fix 0063: where each word comes from.
import { test } from "node:test";
import assert from "node:assert/strict";
import { dictionaryDb } from "./dictionary/db.ts";
import { loadWord } from "./dictionary/word.ts";
import { wordOrigin } from "./dictionary/word-origin.ts";

type Row = Record<string, string | null>;
const rows = dictionaryDb.prepare("SELECT * FROM word_origins").all() as Row[];

// Checks that the word page carries the origin, with the Greek word for a Greek loan.
// The Origin section reads it from there.
test("a Greek loan names its Greek word", () => {
  const origin = loadWord("philosophia")?.origin;
  assert.equal(origin?.relation, "borrowed");
  assert.equal(origin?.language, "Greek");
  assert.equal(origin?.form, "φιλοσοφία");
  assert.equal(origin?.sources, null);
});

// Checks that words merely related to Greek are not called loans.
// Lewis & Short lists cognates beside loans, and confusing them is the easiest mistake here.
test("cognates are not loans", () => {
  for (const key of ["nox", "pater", "mater", "tres"]) {
    assert.notEqual(wordOrigin(key)?.relation, "borrowed", key);
  }
  // lupus came through a neighbouring Italic language; Greek λύκος is only its cousin.
  assert.notEqual(wordOrigin("lupus1")?.language, "Greek");
});

// Checks that medeor is called inherited, with its Greek cousin beside it.
// Lewis & Short only compares a Greek word, which reads as if the Latin came from it.
test("medeor is native Latin, not from Greek", () => {
  const origin = wordOrigin("medeor");
  assert.equal(origin?.relation, "inherited");
  assert.equal(origin?.language, null);
  assert.match(origin?.note ?? "", /relative, not the source/);
});

// Checks that roots link to entries and follow the chosen letterform.
// They must be spelled like the rest of the page.
test("a formed word lists its Latin roots", () => {
  assert.deepEqual(wordOrigin("subjugus")?.roots[1], { form: "iugum", key: "jugum", gloss: "yoke" });
  assert.equal(wordOrigin("subjugus", "j")?.roots[1]?.form, "jugum");
});

// Checks that "id." in Lewis & Short was replaced by the etymology it repeats, and that a
// hyphenated headword (con-curso) gives its parts.
// Both are how the dictionary abbreviates origins; left alone they would say nothing.
test("abbreviated origins are filled in", () => {
  assert.equal(wordOrigin("accusatio")?.roots[0]?.key, "accuso");
  assert.deepEqual(
    wordOrigin("concurso")?.roots.map((root) => root.form),
    ["cum", "curso"],
  );
  assert.equal(rows.filter((row) => /^id\b/.test(row.lewis_short ?? "")).length, 0);
});

// Checks that a reviewed origin replaces Lewis & Short's but keeps its wording beside it.
// Learners should see that scholarship has moved on.
test("a reviewed origin keeps what Lewis & Short said", () => {
  const origin = wordOrigin("persona");
  assert.equal(origin?.language, "Etruscan");
  assert.equal(origin?.certainty, "possible");
  assert.ok(origin?.sources);
  assert.match(origin?.lewisShort ?? "", /Gabius Bassus/);
});

// Checks origins that named the wrong word: abolitor came "from olitor", a kitchen gardener.
// Splitting a headword at its hyphen finds words that only look like its parts.
test("roots are the words the headword was made from", () => {
  const roots = (key: string) => wordOrigin(key)?.roots.map((root) => root.key);
  assert.deepEqual(roots("abolitor"), ["aboleo"]);
  assert.deepEqual(roots("abolefacio"), ["aboleo", "facio"]);
  assert.deepEqual(roots("absonus"), ["ab", "sono"]);
  assert.deepEqual(roots("circumsonus"), ["circumsono"]);
  assert.deepEqual(roots("consonus"), ["cum1", "sono"]);
  // dis- is the prefix (dis3), not dis, "rich"; in- here is "not" (in2), not the preposition.
  assert.deepEqual(roots("dissonus"), ["dis3", "sono"]);
  assert.deepEqual(roots("insonus"), ["in2", "sonus1"]);
  assert.deepEqual(roots("personus"), ["per1", "sono"]);
  assert.equal(wordOrigin("abascantus")?.form, "ἀβάσκαντος");
});

// Checks that every root key exists and every row has something to show.
// A dead link or an empty section would look broken.
test("every row is complete", () => {
  const keys = new Set(
    (dictionaryDb.prepare("SELECT entry_key FROM entries").all() as Array<{ entry_key: string }>).map(
      (row) => row.entry_key,
    ),
  );
  for (const row of rows) {
    assert.ok(row.relation || row.lewis_short, `${row.entry_key} has nothing to show`);
    for (const root of row.roots?.split("|") ?? []) {
      const target = root.split(">")[1];
      assert.ok(!target || (keys.has(target) && target !== row.entry_key), `${row.entry_key}: ${root}`);
    }
  }
});

// Checks that reviewed rows name a source and use no em dash, and that no Greek form has lost its accents.
// These are the rows people edit by hand, and the marks the scan most often garbled.
test("forms and notes are well formed", () => {
  for (const row of rows) {
    if (row.note) assert.ok(row.sources, `${row.entry_key} has a note but no source`);
    assert.doesNotMatch(`${row.note}${row.meaning}`, /—/, row.entry_key ?? "");
    if (row.language === "Greek" && row.form && !row.form.startsWith("*")) {
      assert.match(row.form.normalize("NFD"), /[\u0300\u0301\u0342]/, `${row.entry_key}: ${row.form}`);
    }
  }
});

// Checks that de- and dis- verbs are traced to the preposition and the prefix, and the "book" words to liber (book).
// They pointed to namesakes: de as in susque deque, dis (rich) and the god Liber. In the same way super- pointed to a
// form of superus, se- (apart) to the pronoun, and in- (not) to the preposition; infundo (pour in) does have that one.
test("roots point to the right namesake", () => {
  assert.deepEqual(
    rows
      .filter((row) => /(^|\|)(de>de1|dis>dis[124]|super>super1|se>se1|e>e)(\||$)/i.test(row.roots ?? ""))
      .map((row) => row.entry_key),
    [],
  );
  for (const [key, root] of [
    ["defero", "de2"],
    ["discedo", "dis3"],
    ["libellus", "liber4"],
    ["librarius2", "liber4"],
    ["oportet", "opus1"],
    ["Libera", "Liber3"],
    ["supervenio", "super2"],
    ["secedo", "se2"],
    ["semodius", "semi"],
    ["injustus", "in2"],
    ["innocentia", "in2"],
    ["inoboedio", "in2"],
    ["infundo", "in1"],
    ["edissero", "dissero2"],
    ["praepilatus", "pila3"],
    ["enaris", "ex"],
  ] as const) {
    assert.ok(
      wordOrigin(key)?.roots.some((entry) => entry.key === root),
      `${key} should come from ${root}`,
    );
  }
});
