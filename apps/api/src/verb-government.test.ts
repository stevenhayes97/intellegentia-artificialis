import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  curatedGovernmentKeys,
  curatedVerbGovernment,
  lewisShortVerbGovernment,
} from "./dictionary/verb-government.ts";
import { loadWord } from "./dictionary/word.ts";

describe("verb case government", () => {
  it("keys every curated verb to an existing dictionary entry", () => {
    const missing = curatedGovernmentKeys().filter((key) => loadWord(key)?.word.key !== key);
    assert.deepEqual(missing, []);
  });

  it("gives every curated pattern a role and every curated verb at least one example", () => {
    for (const key of curatedGovernmentKeys()) {
      const government = curatedVerbGovernment(key);
      assert.ok(government, key);
      assert.ok(government.patterns.length > 0, key);
      assert.ok(government.patterns.every((pattern) => pattern.role.trim()), key);
      assert.ok(government.patterns.some((pattern) => pattern.example), key);
    }
  });

  it("shows special dative verbs on the word page", () => {
    const government = loadWord("pareo")?.government;
    assert.equal(government?.source, "curated");
    assert.deepEqual(government?.patterns[0]?.cases, ["dative"]);
    assert.equal(government?.patterns[0]?.example?.latin, "Milites duci parent.");
    assert.match(government?.note ?? "", /dative, not the accusative/);

    for (const key of ["credo", "noceo", "persuadeo", "parco", "studeo", "faveo", "ignosco", "impero"]) {
      assert.equal(loadWord(key)?.government?.patterns[0]?.cases[0], "dative", key);
    }
  });

  it("covers ablative, genitive, and double-accusative verbs", () => {
    assert.deepEqual(loadWord("utor")?.government?.patterns[0]?.cases, ["ablative"]);
    assert.deepEqual(loadWord("memini")?.government?.patterns[0]?.cases, ["genitive", "accusative"]);
    const doceo = loadWord("doceo")?.government?.patterns.map((pattern) => pattern.cases[0]);
    assert.deepEqual(doceo, ["accusative", "accusative"]);
  });

  it("contrasts accusative verbs learners expect to take the dative", () => {
    assert.deepEqual(loadWord("jubeo")?.government?.patterns[0]?.cases, ["accusative"]);
    assert.match(loadWord("adjuvo")?.government?.note ?? "", /subvenio/);
  });

  it("follows the letterform in Latin examples and marked note words, not English text", () => {
    assert.equal(loadWord("jubeo", "i")?.government?.patterns[0]?.example?.latin, "Dux milites pugnare iubet.");
    assert.equal(loadWord("jubeo", "j")?.government?.patterns[0]?.example?.latin, "Dux milites pugnare jubet.");
    const note = loadWord("impero", "i")?.government?.note ?? "";
    assert.match(note, /Compare iubeo/);
    assert.match(note, /subjunctive/);
  });

  it("omits government for non-verbs", () => {
    assert.equal(loadWord("puella")?.government, null);
  });

  it("falls back to Lewis & Short construction headings for other verbs", () => {
    const government = loadWord("succenseo")?.government;
    assert.equal(government?.source, "lewis_short");
    assert.equal(government?.patterns[0]?.cases[0], "dative");
  });
});

describe("lewisShortVerbGovernment", () => {
  const cites = "Cic. Off. 1, 4, 11: alteri, id. Att. 12, 47, 1";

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

  it("keeps the person/thing role and the sense a construction carries", () => {
    const government = lewisShortVerbGovernment([
      `With dat. of pers.: ${cites}`,
      `With abl., to stand out with, be full of: ${cites}`,
    ]);
    assert.equal(government?.patterns[0]?.role, "of the person");
    assert.equal(government?.patterns[1]?.role, "in the sense “to stand out with, be full of”");
  });

  it("skips single citations, infinitive clauses, and bare place ablatives", () => {
    assert.equal(lewisShortVerbGovernment(["With gen.: lugere formae,Sil. 3, 424."]), null);
    assert.equal(lewisShortVerbGovernment([`With acc. and inf.: ${cites}`]), null);
    assert.equal(lewisShortVerbGovernment([`With abl. alone: Thebis, ${cites}`]), null);
    assert.equal(lewisShortVerbGovernment([`To do harm: ${cites}`, null]), null);
  });
});
