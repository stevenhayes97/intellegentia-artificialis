import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  curatedGovernmentKeys,
  curatedVerbGovernment,
  lewisShortVerbGovernment,
} from "./dictionary/verb-government.ts";
import { dictionaryDb } from "./dictionary/db.ts";
import { loadWord } from "./dictionary/word.ts";
import { unknownLatinTokens } from "./generate-context.ts";
import { VOCABULARY_UNITS } from "./vocabulary-ladder.ts";

describe("verb case government", () => {
  // Checks that every curated verb in the case-government data is keyed to an existing dictionary entry.
  // A typo in a key would silently leave that verb without its government note.
  it("keys every curated verb to an existing dictionary entry", () => {
    const missing = curatedGovernmentKeys().filter((key) => loadWord(key)?.word.key !== key);
    assert.deepEqual(missing, []);
  });

  // Checks that every curated verb has patterns with a role and at least one example whose marked words use only that verb's cases, with no leftover brackets.
  // These examples teach which case a verb takes, so a wrong or missing case mark would teach the wrong thing.
  it("gives every curated pattern a role and every curated verb a case-marked example", () => {
    for (const key of curatedGovernmentKeys()) {
      const government = curatedVerbGovernment(key);
      assert.ok(government, key);
      if (government.patterns.length === 0) {
        // Intransitive: nothing to mark, so the note must say what follows the verb instead.
        assert.match(government.note ?? "", /^(Takes|Usually takes) no direct object/, key);
        assert.equal(government.examples.length, 0, key);
        continue;
      }
      assert.ok(
        government.patterns.every((pattern) => pattern.role.trim()),
        key,
      );
      assert.ok(government.examples.length > 0, key);
      const cases = new Set(government.patterns.flatMap((pattern) => pattern.cases));
      for (const example of government.examples) {
        const marked = example.segments.filter((segment) => segment.case);
        assert.ok(marked.length > 0, `${key}: ${example.latin}`);
        for (const segment of marked) assert.ok(cases.has(segment.case!), `${key}: ${segment.text}`);
        assert.doesNotMatch(example.latin, /[\[\]]/, key);
      }
    }
  });

  // Checks that every word in every curated example is an attested Lewis & Short form.
  // The examples teach endings, so a misspelled or made-up form would teach a wrong one.
  it("writes examples only in attested dictionary forms", () => {
    for (const key of curatedGovernmentKeys()) {
      for (const example of curatedVerbGovernment(key)?.examples ?? []) {
        assert.deepEqual(unknownLatinTokens(example.latin), [], `${key}: ${example.latin}`);
      }
    }
  });

  // Checks that the do example is split into plain and case-marked parts (Puellae as dative, rosam as accusative).
  // The web page colours each case, which needs the text broken into segments with their cases.
  it("splits examples into plain and case-marked runs", () => {
    assert.deepEqual(loadWord("do1")?.government?.examples[0]?.segments, [
      { text: "Puellae", case: "dative" },
      { text: " ", case: null },
      { text: "rosam", case: "accusative" },
      { text: " do.", case: null },
    ]);
  });

  // Checks that pareo shows a curated dative pattern with its example and note, and that other special dative verbs (credo, noceo, persuadeo and more) take the dative first.
  // These verbs take the dative where English suggests a direct object, which is a classic learner mistake.
  it("shows special dative verbs on the word page", () => {
    const government = loadWord("pareo")?.government;
    assert.equal(government?.source, "curated");
    assert.deepEqual(government?.patterns[0]?.cases, ["dative"]);
    assert.equal(government?.examples[0]?.latin, "Milites duci parent.");
    assert.match(government?.note ?? "", /dative, not the accusative/);

    for (const key of ["credo", "noceo", "persuadeo", "parco", "studeo", "faveo", "ignosco", "impero"]) {
      assert.equal(loadWord(key)?.government?.patterns[0]?.cases[0], "dative", key);
    }
  });

  // Checks that utor takes the ablative, memini the genitive or accusative, and doceo a double accusative.
  // These constructions are easy to get wrong, so their patterns are fixed here.
  it("covers ablative, genitive, and double-accusative verbs", () => {
    assert.deepEqual(loadWord("utor")?.government?.patterns[0]?.cases, ["ablative"]);
    assert.deepEqual(loadWord("memini")?.government?.patterns[0]?.cases, ["genitive", "accusative"]);
    const doceo = loadWord("doceo")?.government?.patterns.map((pattern) => pattern.cases[0]);
    assert.deepEqual(doceo, ["accusative", "accusative"]);
  });

  // Checks that jubeo is shown with the accusative and that adjuvo's note points to subvenio.
  // Learners often expect these verbs to take the dative, so the contrast must be explicit.
  it("contrasts accusative verbs learners expect to take the dative", () => {
    assert.deepEqual(loadWord("jubeo")?.government?.patterns[0]?.cases, ["accusative"]);
    assert.match(loadWord("adjuvo")?.government?.note ?? "", /subvenio/);
  });

  // Checks that Latin examples and marked Latin words in notes follow the i or j letterform, while the English text does not change.
  // Spelling must be consistent with the rest of the page, but English words must not be altered.
  it("follows the letterform in Latin examples and marked note words, not English text", () => {
    assert.equal(loadWord("jubeo", "i")?.government?.examples[0]?.latin, "Dux milites pugnare iubet.");
    assert.equal(loadWord("jubeo", "j")?.government?.examples[0]?.latin, "Dux milites pugnare jubet.");
    const note = loadWord("impero", "i")?.government?.note ?? "";
    assert.match(note, /Compare iubeo/);
    assert.match(note, /subjunctive/);
  });

  // Checks that every verb on the vocabulary ladder has curated case usage, so none falls back to Lewis & Short.
  // Ladder verbs are the ones learners meet first, and the automatic fallback can show a construction from a single sense (scio + genitive).
  it("curates every verb on the vocabulary ladder", () => {
    const curated = new Set(curatedGovernmentKeys());
    // Only build word pages for keys that exist; loadWord on a missing key falls back to a slower fuzzy search.
    const existing = new Set(
      (dictionaryDb.prepare("SELECT entry_key FROM entries").all() as Array<{ entry_key: string }>).map(
        (row) => row.entry_key,
      ),
    );
    const missing: string[] = [];
    for (const word of new Set(VOCABULARY_UNITS.flatMap((unit) => unit.words))) {
      const keys = [word, `${word}1`, `${word}2`, `${word}3`].filter((key) => existing.has(key));
      const entries = keys.flatMap((key) => {
        const page = loadWord(key);
        return page && page.word.key === key ? [page] : [];
      });
      // Skip words that are not only verbs (leo, the lion, beside leo1, a rare verb).
      if (entries.length === 0 || entries.some((page) => page.word.class !== "verb")) continue;
      if (!entries.some((page) => curated.has(page.word.key))) missing.push(word);
    }
    assert.deepEqual(missing, []);
  });

  // Checks constructions where English and Latin differ: respondeo and plaudo take the dative, ludo the ablative, and emo the ablative of price.
  // These are the cases a learner would get wrong by translating the English verb word for word.
  it("marks the constructions that differ from English on ladder verbs", () => {
    assert.deepEqual(loadWord("respondeo")?.government?.patterns[0]?.cases, ["dative"]);
    assert.deepEqual(loadWord("plaudo")?.government?.patterns[0]?.cases, ["dative"]);
    assert.deepEqual(loadWord("ludo")?.government?.patterns[0]?.cases, ["ablative"]);
    assert.deepEqual(
      loadWord("emo")?.government?.patterns.map((pattern) => pattern.cases[0]),
      ["accusative", "ablative"],
    );
  });

  // Checks that an intransitive ladder verb shows no case pattern but a note on what follows it, instead of the Lewis & Short fallback.
  // The fallback showed sto with the ablative (from a poetic sense, "stand thick with"), which would teach the wrong thing.
  it("shows intransitive verbs as taking no direct object", () => {
    const government = loadWord("sto")?.government;
    assert.equal(government?.source, "curated");
    assert.deepEqual(government?.patterns, []);
    assert.match(government?.note ?? "", /^Takes no direct object\./);
    assert.match(loadWord("eo1")?.government?.note ?? "", /Romam eo/);
  });

  // Checks that verbs classical authors also use with an accusative say "usually" and name it.
  // Virgil's Corydon ardebat Alexin and Horace's saltare Cyclopa contradict a flat "takes no direct object".
  it("does not rule out an accusative that classical authors use", () => {
    for (const [key, attested] of [
      ["ardeo", /Alexin/],
      ["salto", /Cyclopa/],
      ["navigo", /aequor/],
    ] as const) {
      const note = loadWord(key)?.government?.note ?? "";
      assert.match(note, /^Usually takes no direct object/, key);
      assert.match(note, attested, key);
    }
  });

  // Checks that nouns have no government section.
  // Case government only applies to verbs, and an empty section on a noun page would be confusing.
  it("omits government for non-verbs", () => {
    assert.equal(loadWord("puella")?.government, null);
  });

  // Checks that a verb without curated data gets its government from the Lewis & Short construction headings.
  // Only a few verbs are curated, and the dictionary data covers many more.
  it("falls back to Lewis & Short construction headings for other verbs", () => {
    const government = loadWord("succenseo")?.government;
    assert.equal(government?.source, "lewis_short");
    assert.equal(government?.patterns[0]?.cases[0], "dative");
  });
});

describe("lewisShortVerbGovernment", () => {
  const cites = "Cic. Off. 1, 4, 11: alteri, id. Att. 12, 47, 1";

  // Checks that Lewis & Short construction headings are read into cases with frequency labels, with the most frequent first.
  // Showing the rare construction first would mislead learners about how the verb is normally used.
  it("reads cases and frequency labels, most frequent first", () => {
    const government = lewisShortVerbGovernment([
      `With acc. (rare; mostly with neutr. pronn.): ${cites}`,
      `With dat. (so most freq. in prose and poetry): ${cites}`,
    ]);
    assert.deepEqual(
      government?.patterns.map((pattern) => [pattern.cases[0], pattern.usage]),
      [
        ["dative", "common"],
        ["accusative", "rare"],
      ],
    );
  });

  // Checks that the person or thing role and any sense given in the heading are kept on the pattern.
  // Some verbs change meaning with the case, and the role or sense is what tells the learner which to use.
  it("keeps the person/thing role and the sense a construction carries", () => {
    const government = lewisShortVerbGovernment([
      `With dat. of pers.: ${cites}`,
      `With abl., to stand out with, be full of: ${cites}`,
    ]);
    assert.equal(government?.patterns[0]?.role, "of the person");
    assert.equal(government?.patterns[1]?.role, "in the sense “to stand out with, be full of”");
  });

  // Checks that headings with only one citation, infinitive clauses, bare place ablatives, or no case are skipped.
  // These are not real case government patterns and would add noise or wrong advice to the word page.
  it("skips single citations, infinitive clauses, and bare place ablatives", () => {
    assert.equal(lewisShortVerbGovernment(["With gen.: lugere formae,Sil. 3, 424."]), null);
    assert.equal(lewisShortVerbGovernment([`With acc. and inf.: ${cites}`]), null);
    assert.equal(lewisShortVerbGovernment([`With abl. alone: Thebis, ${cites}`]), null);
    assert.equal(lewisShortVerbGovernment([`To do harm: ${cites}`, null]), null);
  });
});
