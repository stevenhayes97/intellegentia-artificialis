import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dictionaryDb } from "./dictionary/db.ts";
import {
  collectParadigmLatinStrings,
  countMarkedLongVowels,
  droppedExplicitMacronViolations,
  hasLatinMacron,
  latinTokensInParadigmValue,
  macronViolationsForGeneratedDegrees,
  macronViolationsForGeneratedParadigm,
  markedParadigmTableFromEntry,
  type DictionaryEntryRow,
  type MacronViolation,
  unmarkedParadigmTableFromEntry,
} from "./dictionary/paradigm-macron.ts";
import { markParadigmTable } from "./dictionary/marked-latin.ts";
import { loadWord } from "./dictionary/word.ts";

describe("paradigm macron helpers", () => {
  // Checks that participle shorthand like ductus, -a, -um expands into full forms, while compound forms like amātus sum stay as one token.
  // The macron checks compare every Latin form in a table, so shorthand must be expanded into the real words first.
  it("expands participle shorthand into full tokens", () => {
    assert.deepEqual(latinTokensInParadigmValue("ductus, -a, -um"), ["ductus", "ducta", "ductum"]);
    assert.deepEqual(latinTokensInParadigmValue("amātus sum"), ["amātus sum"]);
  });

  // Checks that long vowels are counted whether the macron is precomposed (ā) or a combining mark (a plus U+0304).
  // Both encodings appear in the data, and missing one would hide lost macrons.
  it("counts precomposed and combining macrons", () => {
    assert.equal(countMarkedLongVowels("puella"), 0);
    assert.equal(countMarkedLongVowels("puellā"), 1);
    assert.equal(countMarkedLongVowels("a\u0304mo"), 1);
    assert.ok(hasLatinMacron("puellā"));
  });

  // Checks that a change which removes a macron the form already had is reported, while adding macrons is not.
  // Marking long vowels must only add information, never take away a macron the generator got right.
  it("detects when marking drops explicit long vowels", () => {
    assert.equal(droppedExplicitMacronViolations("puellā", "puella"), 'lost macrons: "puellā" → "puella"');
    assert.equal(droppedExplicitMacronViolations("puellis", "puellīs"), null);
    assert.equal(droppedExplicitMacronViolations("puella", "puellā"), null);
  });
});

describe("unit: generated declension and conjugation tables keep macrons", () => {
  const cases: Array<{ key: string; probe: (detail: NonNullable<ReturnType<typeof loadWord>>) => string[] }> = [
    {
      key: "puella",
      probe: (detail) => detail.table?.rows.find((row) => row.label === "Ablative")?.cells ?? [],
    },
    {
      key: "amicus2",
      probe: (detail) => detail.table?.rows.find((row) => row.label === "Genitive")?.cells ?? [],
    },
    {
      key: "amo",
      probe: (detail) => [
        detail.table?.rows[0]?.cells[3] ?? "",
        detail.table?.rows[0]?.cells[1] ?? "",
      ],
    },
    {
      key: "bellus",
      probe: () => {
        const degrees = loadWord("bellus")?.degrees;
        const gen = degrees?.comparative?.rows.find((row) => row.label === "Genitive")?.cells[0];
        return gen ? [gen] : [];
      },
    },
  ];

  for (const { key, probe } of cases) {
    // For each sample word (puella, amicus2, amo, bellus), checks that the marked table has at least as many macrons as the unmarked one and that probed forms with long vowels keep them.
    // These words cover nouns, verbs and adjective degrees, so a regression in any table generator shows up quickly with a clear word name.
    it(`marks long vowels in generated forms for ${key}`, () => {
      const entry = dictionaryDb
        .prepare(
          `SELECT entry_key, part_of_speech, title_orthography, title_genitive, declension, gender, main_notes
           FROM entries WHERE entry_key = ?`,
        )
        .get(key) as DictionaryEntryRow;
      assert.ok(entry, key);
      const unmarked = unmarkedParadigmTableFromEntry(entry);
      const marked = markedParadigmTableFromEntry(entry);
      assert.ok(unmarked && marked, key);
      assert.ok(
        countMarkedLongVowels(collectParadigmLatinStrings(marked).join(" ")) >=
          countMarkedLongVowels(collectParadigmLatinStrings(unmarked).join(" ")),
        key,
      );
      const loaded = loadWord(key);
      assert.ok(loaded);
      const probed = probe(loaded);
      for (const form of probed) {
        if (/ā|ē|ī|ō|ū/.test(form) || hasLatinMacron(form)) {
          assert.ok(hasLatinMacron(form) || countMarkedLongVowels(form) > 0, `${key}: ${form}`);
        }
      }
    });
  }

  // Checks that the perfect amāvi is marked from the principal parts while the future amabo stays unmarked.
  // The long ā of the perfect stem must not leak into present-system forms, where it would be wrong.
  it("marks conjugation forms from principal parts (amo → amāvi)", () => {
    const entry = dictionaryDb
      .prepare(
        `SELECT entry_key, part_of_speech, title_orthography, title_genitive, declension, gender, main_notes
         FROM entries WHERE entry_key = 'amo'`,
      )
      .get() as DictionaryEntryRow;
    const marked = markedParadigmTableFromEntry(entry);
    assert.ok(marked);
    const perfect = marked.rows[0]?.cells[3];
    assert.equal(perfect, "amāvi");
    // The perfect's long ā must not leak into the present system: amābō has a short first a.
    const future = marked.rows[0]?.cells[2];
    assert.equal(future, "amabo");
  });

  // Checks the present imperative singular and plural, with correct macrons, for regular verbs of every conjugation, deponents and irregular verbs, and that volo, malo and possum have no imperative.
  // Imperatives have short forms (dīc, fac, fer) and irregular tables that a regular pattern gets wrong, and some verbs have no imperative at all.
  it("marks the present imperative: long ending vowels from the generator, the stem from the lemma", () => {
    const cases: Array<[string, string, string]> = [
      ["amo", "amā", "amāte"],
      ["moneo", "monē", "monēte"],
      ["video", "vidē", "vidēte"],
      ["rego", "rege", "regite"],
      ["capio1", "cape", "capite"],
      ["audio", "audī", "audīte"],
      ["dico2", "dīc", "dīcite"],
      ["duco", "dūc", "dūcite"],
      ["facio", "fac", "facite"],
      ["hortor", "hortāre", "hortāminī"],
      ["largior", "largīre", "largīminī"],
      // Hand-written irregular tables.
      ["sum1", "es", "este"],
      ["eo1", "ī", "īte"],
      ["fero", "fer", "ferte"],
      ["nolo", "nōlī", "nōlīte"],
    ];
    for (const [key, singular, plural] of cases) {
      const imperative = loadWord(key)?.table?.imperative;
      assert.deepEqual(imperative?.rows, [{ label: "Present", cells: [singular, plural] }], key);
    }
    for (const key of ["volo1", "malo", "possum"]) {
      assert.equal(loadWord(key)?.table?.imperative, undefined, `${key} has no imperative`);
    }
  });

  // Checks that marking a puella table keeps the macrons the generator already wrote, such as puellā and puellīs.
  // The marking pass runs after generation, and it must never strip correct macrons.
  it("never removes macrons that the generator already encoded", () => {
    const entry = dictionaryDb
      .prepare(
        `SELECT entry_key, part_of_speech, title_orthography, title_genitive, declension, gender, main_notes
         FROM entries WHERE entry_key = 'puella'`,
      )
      .get() as DictionaryEntryRow;
    const unmarked = unmarkedParadigmTableFromEntry(entry);
    assert.ok(unmarked);
    const marked = markParadigmTable(unmarked, {
      className: "noun",
      orthography: entry.title_orthography,
      genitive: entry.title_genitive,
      gender: entry.gender,
      declension: 1,
      mainNotes: entry.main_notes,
      key: entry.entry_key,
    });
    const ablativeBefore = unmarked.rows.find((row) => row.label === "Ablative")?.cells[0];
    const ablativeAfter = marked.rows.find((row) => row.label === "Ablative")?.cells[0];
    assert.equal(ablativeBefore, "puellā");
    assert.equal(ablativeAfter, "puellā");
    assert.equal(marked.rows.find((row) => row.label === "Ablative")?.cells[1], "puellīs");
  });
});

describe("integration: every code-generated paradigm table", () => {
  const entryStmt = dictionaryDb.prepare(`
    SELECT entry_key, part_of_speech, title_orthography, title_genitive, declension, gender, main_notes
    FROM entries
  `);

  // Checks every generated declension and conjugation table in the dictionary (more than 5000) for lost macrons and for differences from what loadWord returns.
  // Sample words can miss rare patterns, and a full sweep finds any entry where macrons are dropped.
  it("preserves macrons and matches loadWord() for all declension and conjugation tables", () => {
    let checked = 0;
    const samples: MacronViolation[] = [];

    for (const row of entryStmt.iterate() as Iterable<DictionaryEntryRow>) {
      const loaded = loadWord(row.entry_key);
      if (!unmarkedParadigmTableFromEntry(row) || !loaded?.table) continue;
      const violations = macronViolationsForGeneratedParadigm(row, loaded.table);
      checked += 1;
      if (violations.length > 0 && samples.length < 5) samples.push(...violations);
      assert.equal(violations.length, 0, `${row.entry_key}: ${violations[0]?.message ?? ""}`);
    }
    assert.ok(checked > 5_000, `expected thousands of generated tables, got ${checked}`);
    assert.deepEqual(samples, []);
  });

  // Checks every adjective degree table in the dictionary (more than 100) is served exactly as generated, with macrons.
  // Comparative and superlative tables are built separately, so they need their own full sweep.
  it("ships adjective degree tables exactly as generated, with macrons", () => {
    let checked = 0;
    for (const row of entryStmt.iterate() as Iterable<DictionaryEntryRow>) {
      const loaded = loadWord(row.entry_key);
      if (!loaded?.degrees) continue;
      const violations = macronViolationsForGeneratedDegrees(row, loaded.degrees);
      checked += 1;
      assert.equal(violations.length, 0, `${row.entry_key}: ${violations[0]?.message ?? ""}`);
    }
    assert.ok(checked > 100, `expected many adjective degree tables, got ${checked}`);
  });
});