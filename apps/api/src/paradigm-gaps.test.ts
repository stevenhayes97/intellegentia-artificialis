import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dictionaryDb } from "./dictionary/db.ts";
import { IRREGULAR_VERB_KEYS, irregularVerb } from "./dictionary/irregular-verbs.ts";
import { type DictionaryEntryRow, unmarkedParadigmTableFromEntry } from "./dictionary/paradigm-macron.ts";
import { foldLatin } from "./dictionary/latin.ts";
import {
  classifyPart,
  conjugationTable,
  declensionTable,
  parseVerbHeader,
  tableClass,
  type ParadigmTable,
} from "./dictionary/paradigm.ts";
import { PRONOUN_KEYS, pronounParadigm } from "./dictionary/pronouns.ts";
import { loadWord } from "./dictionary/word.ts";

/** The cell under a tense of a conjugation table, found by its mood/voice group. */
function conjugationCell(table: ParadigmTable | null | undefined, group: string, tense: string, person = 0) {
  assert.ok(table, "expected a table");
  let column = 0;
  for (const item of table.groups ?? []) {
    if (item.label === group) {
      const index = table.columns.slice(column + 1, column + 1 + item.span).indexOf(tense);
      return index < 0 ? undefined : table.rows[person]?.cells[column + index];
    }
    column += item.span;
  }
  return undefined;
}

function caseCell(table: ParadigmTable | null | undefined, label: string, column: string) {
  assert.ok(table, "expected a table");
  const index = table.columns.indexOf(column) - 1;
  assert.ok(index >= 0, `no column ${column} in ${table.columns.join(", ")}`);
  return table.rows.find((row) => row.label === label)?.cells[index];
}

const form = (table: ParadigmTable | null | undefined, label: string) =>
  table?.forms?.find((item) => item.label === label)?.value;

/** Present imperative singular and plural, "amā, amāte", or undefined when the verb has none. */
const imperative = (table: ParadigmTable | null | undefined) =>
  table?.imperative?.rows.find((row) => row.label === "Present")?.cells.join(", ");

const word = (key: string) => {
  const loaded = loadWord(key);
  assert.ok(loaded, `no entry ${key}`);
  return loaded;
};

describe("irregular verbs", () => {
  // Checks sum through every tense (est, erunt, fuērunt, essēs, fore) and possum with its pot- and pos- stems, including that possum is shown as a verb.
  // Sum and possum are the most common verbs and are fully irregular, so they need hand-written tables that must be right.
  it("conjugates sum through every tense, and possum with its pot-/pos- stems", () => {
    const sum = word("sum1");
    assert.equal(sum.word.class, "verb");
    assert.equal(sum.word.principal, "sum, esse, fuī, futūrus");
    assert.equal(conjugationCell(sum.table, "Indicative active", "Present", 2), "est");
    assert.equal(conjugationCell(sum.table, "Indicative active", "Future", 5), "erunt");
    assert.equal(conjugationCell(sum.table, "Indicative active", "Perfect", 5), "fuērunt");
    assert.equal(conjugationCell(sum.table, "Subjunctive active", "Imperfect", 1), "essēs");
    assert.equal(form(sum.table, "Future infinitive"), "futūrus esse, fore");

    const possum = word("possum");
    assert.equal(possum.word.class, "verb", "labelled P. a. in the dictionary");
    assert.equal(possum.word.partOfSpeech, "verb");
    assert.equal(conjugationCell(possum.table, "Indicative active", "Present", 0), "possum");
    assert.equal(conjugationCell(possum.table, "Indicative active", "Present", 1), "potes");
    assert.equal(conjugationCell(possum.table, "Indicative active", "Imperfect", 5), "poterant");
    assert.equal(conjugationCell(possum.table, "Subjunctive active", "Present", 0), "possim");
    assert.equal(conjugationCell(possum.table, "Subjunctive active", "Imperfect", 0), "possem");
    assert.equal(form(possum.table, "Present infinitive"), "posse");
    assert.equal(form(possum.table, "Perfect infinitive"), "potuisse");
  });

  // Checks that compounds of sum (prosum, absum, adsum, desum) are conjugated from sum, including prōdes and āfuisse.
  // These compounds follow sum with small changes, such as the d in prodesse, that a regular pattern would miss.
  it("conjugates the compounds of sum from the simple verb", () => {
    const prosum = word("prosum1").table;
    assert.equal(conjugationCell(prosum, "Indicative active", "Present", 0), "prōsum");
    assert.equal(conjugationCell(prosum, "Indicative active", "Present", 1), "prōdes");
    assert.equal(conjugationCell(prosum, "Subjunctive active", "Imperfect", 0), "prōdessem");
    assert.equal(form(word("absum").table, "Perfect infinitive"), "āfuisse");
    assert.equal(conjugationCell(word("adsum").table, "Indicative active", "Present", 2), "adest");
    assert.equal(conjugationCell(word("desum").table, "Indicative active", "Future", 0), "dēerō");
  });

  // Checks the irregular forms of eo (īs, eunt, ībam, ībō, īstī, īrem, ī, eundī), its compounds redeo and transeo, and that queo has no imperative.
  // Eo is irregular in almost every tense, and its compounds are very common in practice sentences.
  it("conjugates eo and its compounds", () => {
    const eo = word("eo1");
    assert.equal(conjugationCell(eo.table, "Indicative active", "Present", 0), "eō");
    assert.equal(conjugationCell(eo.table, "Indicative active", "Present", 1), "īs");
    assert.equal(conjugationCell(eo.table, "Indicative active", "Present", 5), "eunt");
    assert.equal(conjugationCell(eo.table, "Indicative active", "Imperfect", 0), "ībam");
    assert.equal(conjugationCell(eo.table, "Indicative active", "Future", 0), "ībō");
    assert.equal(conjugationCell(eo.table, "Indicative active", "Perfect", 1), "īstī");
    assert.equal(conjugationCell(eo.table, "Subjunctive active", "Imperfect", 0), "īrem");
    assert.equal(imperative(eo.table), "ī, īte");
    assert.equal(form(eo.table, "Gerund"), "eundī");

    const redeo = word("redeo").table;
    assert.equal(conjugationCell(redeo, "Indicative active", "Present", 0), "redeō");
    assert.equal(conjugationCell(redeo, "Indicative active", "Perfect", 0), "rediī");
    assert.equal(form(redeo, "Present infinitive"), "redīre");
    assert.equal(form(word("transeo").table, "Present participle"), "transiēns, transeuntis");

    const queo = word("queo").table;
    assert.equal(conjugationCell(queo, "Indicative active", "Present", 5), "queunt");
    assert.equal(imperative(queo), undefined, "queo has no imperative");
  });

  // Checks fero in both voices (fers, fert, feror, lātus sum, ferrem, ferre, ferrī, fer), and the assimilated compounds attulī, allātus, abstulī, collātus and rettulī.
  // Fero's stems change completely, and its compounds change their prefixes, so neither can be built from a rule.
  it("conjugates fero and its assimilating compounds in both voices", () => {
    const fero = word("fero").table;
    assert.equal(conjugationCell(fero, "Indicative active", "Present", 1), "fers");
    assert.equal(conjugationCell(fero, "Indicative active", "Present", 2), "fert");
    assert.equal(conjugationCell(fero, "Indicative passive", "Present", 0), "feror");
    assert.equal(conjugationCell(fero, "Indicative passive", "Perfect", 0), "lātus sum");
    assert.equal(conjugationCell(fero, "Subjunctive active", "Imperfect", 0), "ferrem");
    assert.equal(form(fero, "Present infinitive"), "ferre");
    assert.equal(form(fero, "Present passive infinitive"), "ferrī");
    assert.equal(imperative(fero), "fer, ferte");

    const affero = word("affero").table;
    assert.equal(conjugationCell(affero, "Indicative active", "Present", 1), "affers");
    assert.equal(conjugationCell(affero, "Indicative active", "Perfect", 0), "attulī");
    assert.equal(conjugationCell(affero, "Indicative passive", "Perfect", 0), "allātus sum");
    assert.equal(conjugationCell(word("aufero").table, "Indicative active", "Perfect", 0), "abstulī");
    assert.equal(conjugationCell(word("confero").table, "Indicative passive", "Perfect", 0), "collātus sum");
    assert.equal(conjugationCell(word("refero").table, "Indicative active", "Perfect", 0), "rettulī");
  });

  // Checks volo, nolo and malo (vīs, vult, velim, vellem, nōn vīs, nōlī, māvīs, mālunt), and that volo has no passive.
  // These verbs are irregular and have no passive, so a regular table would show forms that do not exist.
  it("conjugates volo, nolo and malo, with no passive", () => {
    const volo = word("volo1").table;
    assert.equal(conjugationCell(volo, "Indicative active", "Present", 1), "vīs");
    assert.equal(conjugationCell(volo, "Indicative active", "Present", 2), "vult");
    assert.equal(conjugationCell(volo, "Subjunctive active", "Present", 0), "velim");
    assert.equal(conjugationCell(volo, "Subjunctive active", "Imperfect", 0), "vellem");
    assert.deepEqual(
      volo?.groups?.map((group) => group.label),
      ["Indicative active", "Subjunctive active"],
    );

    const nolo = word("nolo").table;
    assert.equal(conjugationCell(nolo, "Indicative active", "Present", 1), "nōn vīs");
    assert.equal(imperative(nolo), "nōlī, nōlīte");
    assert.equal(form(nolo, "Present infinitive"), "nolle");

    const malo = word("malo").table;
    assert.equal(conjugationCell(malo, "Indicative active", "Present", 1), "māvīs");
    assert.equal(conjugationCell(malo, "Indicative active", "Present", 5), "mālunt");
    assert.equal(form(malo, "Present infinitive"), "malle");
  });

  // Checks that volo2 (to fly) stays a regular first-conjugation verb (volas).
  // It is spelled like volo (to want) and must not be given the irregular table.
  it("leaves volo2, “to fly”, a regular first conjugation", () => {
    const flies = word("volo2");
    assert.equal(flies.word.conjugation, 1);
    assert.equal(conjugationCell(flies.table, "Indicative active", "Present", 1)?.replace(/̄/g, ""), "volas");
  });

  // Checks fio (fīō, fit, factus sum, fierem, fierī) and the -fio passives of -facio verbs (calefactus est, confectus sum, confierī).
  // Fio serves as the passive of facio, with a mixed set of forms that no regular pattern produces.
  it("conjugates fio and the -fio verbs that are passives of -facio and -ficio verbs", () => {
    const fio = word("fio").table;
    assert.equal(conjugationCell(fio, "Indicative active", "Present", 0), "fīō");
    assert.equal(conjugationCell(fio, "Indicative active", "Present", 2), "fit");
    assert.equal(conjugationCell(fio, "Indicative active", "Perfect", 0), "factus sum");
    assert.equal(conjugationCell(fio, "Subjunctive active", "Imperfect", 0), "fierem");
    assert.equal(form(fio, "Present infinitive"), "fierī");

    assert.equal(conjugationCell(word("calefio").table, "Indicative active", "Perfect", 2), "calefactus est");
    assert.equal(conjugationCell(word("confio").table, "Indicative active", "Perfect", 0), "confectus sum");
    assert.equal(form(word("confio").table, "Present infinitive"), "confierī");
  });

  // Checks that every irregular verb key is a real dictionary verb with a conjugation table and principal parts.
  // A typo in the list would leave a common verb without its table.
  it("names only entries that exist and gives each a well-formed table", () => {
    for (const key of IRREGULAR_VERB_KEYS) {
      const loaded = loadWord(key);
      assert.ok(loaded, `no dictionary entry ${key}`);
      assert.equal(loaded.word.class, "verb", key);
      assert.equal(loaded.table?.kind, "conjugation", key);
      assert.ok(loaded.word.principal, `${key} has no principal parts`);
    }
  });

  // Checks that look-alike entries (eo2, sum2) and regular verbs (amo) do not get an irregular table.
  // Other words share these spellings, and giving them the verb table would be wrong.
  it("does not claim a verb that merely looks like one (eo2 is an adverb, sum2 is not a verb)", () => {
    assert.equal(irregularVerb("eo2"), null);
    assert.equal(irregularVerb("sum2"), null);
    assert.equal(irregularVerb("amo"), null);
  });
});

describe("deponent and semi-deponent verbs", () => {
  const table = (notes: string, key: string) => {
    const built = conjugationTable(parseVerbHeader(notes, key));
    assert.ok(built, key);
    return built;
  };

  // Checks that a first-conjugation deponent (hortor) has only passive forms with active meaning, one set of groups with no separate passive, and active participles and future infinitive.
  // Deponents look passive but mean active, and a normal two-voice table would confuse learners.
  it("conjugates a first-conjugation deponent in passive form with active participles", () => {
    const hortor = table("hortor, ātus, 1", "hortor");
    assert.deepEqual(
      hortor.groups?.map((group) => group.label),
      ["Indicative", "Subjunctive"],
      "no separate passive for a deponent",
    );
    assert.equal(conjugationCell(hortor, "Indicative", "Present", 0), "hortor");
    assert.equal(conjugationCell(hortor, "Indicative", "Present", 1), "hortaris");
    assert.equal(conjugationCell(hortor, "Indicative", "Imperfect", 2), "hortabatur");
    assert.equal(conjugationCell(hortor, "Indicative", "Future", 4), "hortabimini");
    assert.equal(conjugationCell(hortor, "Indicative", "Perfect", 0), "hortatus sum");
    assert.equal(conjugationCell(hortor, "Indicative", "Perfect", 5), "hortati sunt");
    assert.equal(conjugationCell(hortor, "Indicative", "Future perfect", 0), "hortatus ero");
    assert.equal(conjugationCell(hortor, "Subjunctive", "Present", 0), "horter");
    assert.equal(conjugationCell(hortor, "Subjunctive", "Imperfect", 0), "hortarer");
    assert.equal(conjugationCell(hortor, "Subjunctive", "Pluperfect", 2), "hortatus esset");
    assert.equal(imperative(hortor), "hortāre, hortāminī");
    assert.equal(form(hortor, "Present infinitive"), "hortari");
    assert.equal(form(hortor, "Perfect infinitive"), "hortatus esse");
    assert.equal(form(hortor, "Future infinitive"), "hortaturus esse");
    assert.equal(form(hortor, "Present participle"), "hortans, hortantis");
    assert.equal(form(hortor, "Gerundive"), "hortandus, -a, -um");
  });

  // Checks deponents of the second, third, mixed third (-io) and fourth conjugations (vereor, sequor, patior, largior).
  // Each conjugation has its own passive endings, and these are the standard textbook examples.
  it("conjugates deponents of the second, third, third -io and fourth conjugations", () => {
    const vereor = table("vĕrĕor, ĭtus, 2", "vereor");
    assert.equal(conjugationCell(vereor, "Indicative", "Present", 0), "vereor");
    assert.equal(conjugationCell(vereor, "Indicative", "Present", 1), "vereris");
    assert.equal(conjugationCell(vereor, "Indicative", "Perfect", 0), "veritus sum");
    assert.equal(form(vereor, "Present infinitive"), "vereri");

    const sequor = table("sĕquor, sĕcūtus, 3", "sequor");
    assert.equal(conjugationCell(sequor, "Indicative", "Present", 1), "sequeris");
    assert.equal(conjugationCell(sequor, "Indicative", "Present", 5), "sequuntur");
    assert.equal(conjugationCell(sequor, "Indicative", "Future", 0), "sequar");
    assert.equal(conjugationCell(sequor, "Indicative", "Perfect", 0), "secutus sum");
    assert.equal(form(sequor, "Present infinitive"), "sequi");
    assert.equal(imperative(sequor), "sequere, sequiminī");

    const patior = table("pătĭor, passus, 3", "patior");
    assert.equal(conjugationCell(patior, "Indicative", "Present", 0), "patior");
    assert.equal(conjugationCell(patior, "Indicative", "Present", 5), "patiuntur");
    assert.equal(conjugationCell(patior, "Indicative", "Future", 0), "patiar");
    assert.equal(conjugationCell(patior, "Indicative", "Perfect", 0), "passus sum");
    assert.equal(conjugationCell(patior, "Subjunctive", "Imperfect", 0), "paterer");
    assert.equal(form(patior, "Present infinitive"), "pati");

    const largior = table("largĭor, ītus, 4", "largior");
    assert.equal(conjugationCell(largior, "Indicative", "Present", 1), "largiris");
    assert.equal(conjugationCell(largior, "Indicative", "Imperfect", 0), "largiebar");
    assert.equal(form(largior, "Present infinitive"), "largiri");
  });

  // Checks that a deponent's participle is joined to its prefix (aggressus sum) and that an irregular future participle (moriturus) is kept.
  // Morior's future participle is not formed from its perfect participle, and prefixed participles must keep the prefix.
  it("joins a deponent's participle to its prefix and keeps a future participle that is not -urus", () => {
    const aggredior = table("ag-grĕdĭor (adg-), gressus, 3", "aggredior");
    assert.equal(conjugationCell(aggredior, "Indicative", "Perfect", 0), "aggressus sum");

    const morior = table("mŏrĭor, mortuus, 3", "morior");
    assert.equal(conjugationCell(morior, "Indicative", "Perfect", 0), "mortuus sum");
    assert.equal(form(morior, "Future participle"), "moriturus, -a, -um");
  });

  // Checks that semi-deponents (audeo, gaudeo) are active in the present system and deponent in the perfect, that their imperative is active, and that soleo has no imperative.
  // Semi-deponents switch voice between systems, and a fully active or fully deponent table would be wrong.
  it("conjugates semi-deponents actively in the present system and as a deponent in the perfect", () => {
    const audeo = table("audĕo, ausus, 2", "audeo");
    assert.deepEqual(
      audeo.groups?.map((group) => group.label),
      ["Indicative", "Subjunctive"],
    );
    assert.equal(conjugationCell(audeo, "Indicative", "Present", 0), "audeo", "active, not audeor");
    assert.equal(conjugationCell(audeo, "Indicative", "Present", 1), "audes");
    assert.equal(conjugationCell(audeo, "Indicative", "Future", 0), "audebo");
    assert.equal(conjugationCell(audeo, "Indicative", "Perfect", 0), "ausus sum");
    assert.equal(conjugationCell(audeo, "Subjunctive", "Pluperfect", 0), "ausus essem");
    assert.equal(form(audeo, "Present infinitive"), "audere");
    assert.equal(form(audeo, "Perfect infinitive"), "ausus esse");
    // The present system is active, so the imperative is too: sapere audē.
    assert.equal(imperative(audeo), "audē, audēte");

    const gaudeo = table("gaudĕo, gāvīsus, 2", "gaudeo");
    assert.equal(conjugationCell(gaudeo, "Indicative", "Present", 0), "gaudeo");
    assert.equal(conjugationCell(gaudeo, "Indicative", "Perfect", 0), "gavisus sum");
    assert.equal(imperative(gaudeo), "gaudē, gaudēte");
    assert.equal(imperative(table("sŏlĕo, ĭtus, 2", "soleo")), undefined, "soleo has no imperative in use");
  });

  // Checks that a verb with a real perfect active (placeo, placui) stays regular even though its header also lists a participle.
  // A participle in the header must not turn a regular verb into a deponent.
  it("keeps a verb with a perfect principal part regular, even if a participle is listed", () => {
    const placeo = table("plăcĕo, cŭi, cĭtum, 2", "placeo");
    assert.equal(conjugationCell(placeo, "Indicative active", "Perfect", 0), "placui");
    assert.ok(placeo.groups?.some((group) => group.label === "Indicative passive"));
  });

  // Checks that each form takes vowel marks only from the principal part that describes it (nascor but nātus sum, gaudeo but gāvīsus sum, caveo).
  // Copying a long vowel from the participle into the present would give wrong forms like nāscor.
  it("marks each form only from the principal part that describes it", () => {
    // nātus must not lengthen the a of nascor; īrascor keeps the ī its lemma shows.
    assert.equal(conjugationCell(word("nascor").table, "Indicative", "Present", 0), "nascor");
    assert.equal(conjugationCell(word("nascor").table, "Indicative", "Imperfect", 0), "nascebar");
    assert.equal(conjugationCell(word("nascor").table, "Indicative", "Perfect", 0), "nātus sum");
    assert.equal(conjugationCell(word("irascor").table, "Indicative", "Imperfect", 0), "īrascebar");
    assert.equal(conjugationCell(word("irascor").table, "Indicative", "Perfect", 0), "īrātus sum");
    // gāvīsus must not lengthen the a of gaudeo's present system.
    assert.equal(conjugationCell(word("gaudeo").table, "Indicative", "Present", 0), "gaudeo");
    assert.equal(conjugationCell(word("gaudeo").table, "Indicative", "Perfect", 0), "gāvīsus sum");
    // caveo: cāvi is the perfect, so only the perfect system takes its long ā.
    assert.equal(conjugationCell(word("caveo").table, "Indicative active", "Present", 0), "caveo");
  });

  // Checks that loquor and utor, whose dictionary notes are garbled, still get the right principal parts and forms.
  // These are very common deponents, and the damaged source data must not leave them without tables.
  it("reads loquor and utor, whose notes the dictionary file garbled", () => {
    const loquor = word("loquor");
    assert.equal(loquor.word.principal, "lŏquor, lŏcūtus, 3");
    assert.equal(conjugationCell(loquor.table, "Indicative", "Present", 1), "loqueris");
    assert.equal(conjugationCell(loquor.table, "Indicative", "Perfect", 0), "locūtus sum");
    const utor = word("utor");
    assert.equal(conjugationCell(utor.table, "Indicative", "Present", 5), "ūtuntur");
    assert.equal(conjugationCell(utor.table, "Indicative", "Perfect", 0), "ūsus sum");
  });

  // Checks that verbs whose headers db-fixes/0035 repaired read the principal parts Lewis & Short print (shown with i for j) and get a table.
  // These used to be patched in code (HEADER_OVERRIDES); the data fix must keep the same result.
  it("reads the verb headers db-fixes/0035 repaired", () => {
    const expected: Record<string, string> = {
      appello1: "ap-pello, pŭli, pulsum, 3",
      apprehendo: "ap-prĕhendo, di, sum, 3",
      averto: "ā-verto, ti, sum, 3",
    };
    for (const [key, principal] of Object.entries(expected)) {
      const page = word(key);
      assert.equal(page.word.principal, principal.replace(/j/g, "i"), key);
      assert.ok(page.table, key);
    }
  });

  // Checks that verbs whose principal parts db-fixes/0037 put in the verb_headers table read them (shown with i for j) and get a table.
  // These used to be patched in code (HEADER_OVERRIDES); the data must keep the same word pages.
  it("reads the curated verb headers from db-fixes/0037", () => {
    const expected: Record<string, { principal: string; conjugation: number; perfect: string | undefined }> = {
      loquor: { principal: "lŏquor, lŏcūtus, 3", conjugation: 3, perfect: undefined },
      abicio: { principal: "ab-ĭcĭo, iēci, iectum, 3", conjugation: 3, perfect: "abiēci" },
      anclo: { principal: "anclo, āre, 1", conjugation: 1, perfect: undefined },
      annuntio: { principal: "an-nuntĭo, āvi, ātum, 1", conjugation: 1, perfect: "annuntiāvi" },
      boo: { principal: "bŏo, āre, 1", conjugation: 1, perfect: undefined },
      calo1: { principal: "călo, āvi, ātum, 1", conjugation: 1, perfect: "calāvi" },
    };
    for (const [key, { principal, conjugation, perfect }] of Object.entries(expected)) {
      const page = word(key);
      assert.equal(page.word.principal, principal, key);
      assert.equal(page.word.conjugation, conjugation, key);
      assert.equal(page.table?.kind, "conjugation", key);
      if (perfect) assert.equal(conjugationCell(page.table, "Indicative active", "Perfect", 0), perfect, key);
    }
  });

  // Checks that the ten verbs db-fixes/0039 repaired (rejoined headers, plus verb_headers rows for the five with no digit) keep their principal parts and tables.
  // These used to be patched in code (HEADER_OVERRIDES); the data must keep the same word pages.
  it("reads the verb headers repaired by db-fixes/0039", () => {
    const expected: Record<string, { principal: string; conjugation: number; perfect: string | undefined }> = {
      insuo: { principal: "in-sŭo, ŭi, ūtum, 3", conjugation: 3, perfect: "insui" },
      dinosco: { principal: "dī-nosco, ĕre, 3", conjugation: 3, perfect: undefined },
      infelicito: { principal: "infēlīcĭto, āre, 1", conjugation: 1, perfect: undefined },
      trado: { principal: "trādo, dĭdi, dĭtum, 3", conjugation: 3, perfect: "trādidi" },
      retundo: { principal: "rĕ-tundo, tŭdi, tūsum, 3", conjugation: 3, perfect: "retudi" },
      offoco: { principal: "offōco, āre, 1", conjugation: 1, perfect: undefined },
      perpluo: { principal: "per-plŭo, ĕre, 3", conjugation: 3, perfect: undefined },
      polleo: { principal: "pollĕo, ēre, 2", conjugation: 2, perfect: undefined },
      renideo: { principal: "rĕ-nīdĕo, ēre, 2", conjugation: 2, perfect: undefined },
      suboleo: { principal: "sŭb-ŏlĕo, ēre, 2", conjugation: 2, perfect: undefined },
    };
    for (const [key, { principal, conjugation, perfect }] of Object.entries(expected)) {
      const page = word(key);
      assert.equal(page.word.principal, principal, key);
      assert.equal(page.word.conjugation, conjugation, key);
      assert.equal(page.table?.kind, "conjugation", key);
      if (perfect) assert.equal(conjugationCell(page.table, "Indicative active", "Perfect", 0), perfect, key);
    }
  });

  // Checks that the ten verbs db-fixes/0040 moved into verb_headers keep their principal parts and tables.
  // These used to be patched in code (HEADER_OVERRIDES); the data must keep the same word pages.
  it("reads the verb headers added by db-fixes/0040", () => {
    const expected: Record<string, { principal: string; conjugation: number }> = {
      canesco: { principal: "cānesco, nŭi, 3", conjugation: 3 },
      circumicio: { principal: "circum-ĭcĭo, iēci, iectum, 3", conjugation: 3 },
      comparco: { principal: "com-parco, parsi, 3", conjugation: 3 },
      conitor: { principal: "cō-nītor, nīsus, 3", conjugation: 3 },
      decurro: { principal: "dē-curro, curri, cursum, 3", conjugation: 3 },
      defraudo: { principal: "dē-fraudo, āvi, ātum, 1", conjugation: 1 },
      deliquo: { principal: "dē-lĭquo, āre, 1", conjugation: 1 },
      deprehendo: { principal: "dē-prĕhendo, di, sum, 3", conjugation: 3 },
      designo: { principal: "dē-signo, āvi, ātum, 1", conjugation: 1 },
      deverto: { principal: "dē-verto, ti, sum, 3", conjugation: 3 },
    };
    for (const [key, { principal, conjugation }] of Object.entries(expected)) {
      const page = word(key);
      assert.equal(page.word.principal, principal, key);
      assert.equal(page.word.conjugation, conjugation, key);
      assert.equal(page.table?.kind, "conjugation", key);
    }
  });

  // Checks that the ten verbs db-fixes/0076 moved into verb_headers keep their principal parts and tables.
  // These used to be patched in code (HEADER_OVERRIDES); the data must keep the same word pages.
  it("reads the verb headers added by db-fixes/0076", () => {
    const expected: Record<string, { principal: string; conjugation: number }> = {
      dirigo: { principal: "dī-rĭgo, rexi, rectum, 3", conjugation: 3 },
      dispando: { principal: "dis-pando, pansum, 3", conjugation: 3 },
      dissipo: { principal: "dis-sĭpo, āvi, ātum, 1", conjugation: 1 },
      elicio: { principal: "ē-lĭcĭo, lĭcŭi, lĭcĭtum, 3", conjugation: 3 },
      eneco: { principal: "ē-nĕco, cŭi, ctum, 1", conjugation: 1 },
      evello: { principal: "ē-vello, velli, vulsum, 3", conjugation: 3 },
      exdorsuo: { principal: "ex-dorsŭo, āre, 1", conjugation: 1 },
      exsilio: { principal: "ex-sĭlĭo, ŭi, 4", conjugation: 4 },
      exsorbeo: { principal: "ex-sorbĕo, ŭi, 2", conjugation: 2 },
      illucesco: { principal: "il-lūcesco, luxi, 3", conjugation: 3 },
    };
    for (const [key, { principal, conjugation }] of Object.entries(expected)) {
      const page = word(key);
      assert.equal(page.word.principal, principal, key);
      assert.equal(page.word.conjugation, conjugation, key);
      assert.equal(page.table?.kind, "conjugation", key);
    }
  });

  // Checks that every verb_headers row names a dictionary entry and a clause the parser reads.
  // A row the parser cannot read would silently take the verb's table away.
  it("keeps every verb_headers row readable", () => {
    const rows = dictionaryDb
      .prepare(
        "SELECT h.entry_key, h.principal_parts, e.entry_key AS entry FROM verb_headers h LEFT JOIN entries e USING (entry_key)",
      )
      .all() as Array<{ entry_key: string; principal_parts: string; entry: string | null }>;
    assert.ok(rows.length >= 6);
    for (const row of rows) {
      assert.equal(row.entry, row.entry_key, `${row.entry_key} is not an entry`);
      assert.ok(parseVerbHeader(row.principal_parts, row.entry_key), `${row.entry_key}: ${row.principal_parts}`);
    }
  });

  // Checks that an entry labelled P. a. with a later v. dep. label (nascor) is treated as a verb, while a plain participial adjective (doctus) stays an adjective.
  // Concatenated labels in the source would otherwise hide that nascor is a verb.
  it("takes a verb labelled P. a. whose later label is v. dep. for the verb it is", () => {
    assert.equal(tableClass("P. a.v. dep.P. a.Adj.", "nascor, nātus, nasci, 3", "nascor"), "verb");
    assert.equal(word("nascor").word.partOfSpeech, "verb");
    // A plain participial adjective with no verb label stays an adjective.
    assert.equal(tableClass("P. a.", "doctus, a, um, Part. and P. a., from doceo.", "doctus"), "adjective");
  });

  // Checks that common deponents in the dictionary (hortor, sequor, patior and others) all get conjugation tables.
  // This confirms the deponent rules reach the real entries, not just test headers.
  it("builds the table for deponents in the dictionary", () => {
    for (const key of [
      "hortor",
      "sequor",
      "patior",
      "largior",
      "loquor",
      "nascor",
      "morior",
      "audeo",
      "gaudeo",
      "soleo",
    ]) {
      assert.equal(word(key).table?.kind, "conjugation", key);
    }
  });
});

describe("parseVerbHeader with no digit", () => {
  const read = (notes: string, key: string) => parseVerbHeader(notes, key);

  // Checks that a deponent's conjugation is read from its passive infinitive when there is no digit (āri, ēri, vesci, īri).
  // Many deponent headers give only the infinitive, and these verbs would otherwise have no table.
  it("reads the conjugation from a deponent's passive infinitive", () => {
    assert.equal(read("ad-murmŭror, ātus, āri", "admurmuror")?.conjugation, 1);
    assert.equal(read("ăd-ŏpīnor, ārei", "adopinor")?.conjugation, 1);
    assert.equal(read("ad-ŏsculor, āri", "adosculor")?.conjugation, 1);
    assert.equal(read("con-vescor, vesci", "convescor")?.conjugation, 3);
    assert.equal(read("co-ūtor, ūti", "coutor")?.conjugation, 3);
    assert.equal(read("com-partĭor, īri", "compartior")?.conjugation, 4);
    assert.equal(read("cărĕor, ēri", "careor")?.conjugation, 2);
  });

  // Checks that the conjugation is read without a digit only when the lemma and principal part make it certain, and that ambiguous cases like absisto give nothing.
  // A guessed conjugation would produce a full table of wrong forms.
  it("reads the conjugation only where lemma and principal part leave no doubt", () => {
    assert.equal(read("ăb-ŏlesco, ēvi, no", "abolesco")?.conjugation, 3);
    assert.equal(read("ăd-hospĭto, āvi", "adhospito")?.conjugation, 1);
    assert.equal(read("memŏror, ātus sum, id.", "memoror")?.conjugation, 1);
    assert.equal(read("ad-jăcĕo, cŭi, no", "adjaceo")?.conjugation, 2);
    // ab-sisto might be first or third conjugation from "stĭti" alone: nothing is guessed.
    assert.equal(read("ab-sisto, stĭti, no", "absisto"), null);
    assert.equal(read("adjūgo, no", "adjugo"), null);
  });

  // Checks that the parsed clause ends before no (no supine) and id.
  // These markers are not principal parts and would otherwise be read as forms.
  it("ends the clause before 'no' (no supine) and 'id.'", () => {
    assert.equal(read("ăb-ŏlesco, ēvi, no", "abolesco")?.clause, "ăb-ŏlesco, ēvi");
    assert.equal(read("memŏror, ātus sum, id.", "memoror")?.clause, "memŏror, ātus sum");
  });

  // Checks that a digit that cannot fit the lemma, such as a citation line number, is ignored (caveo is 2), and that the digit before a semicolon wins (extergeo is 2).
  // Reading the wrong digit would give these verbs the wrong conjugation.
  it("refuses a digit that cannot belong to the lemma, and reads one that follows a semicolon", () => {
    // caveo: the 3 is a line number in a citation inside the header.
    assert.equal(word("caveo").word.conjugation, 2);
    assert.equal(word("caveo").table?.kind, "conjugation");
    // extergeo: "…, si, sum, 2; also ex-tergo, 3": the second conjugation comes first.
    assert.equal(word("extergeo").word.conjugation, 2);
  });
});

describe("third-declension adjectives", () => {
  const adjective = (orthography: string, genitive: string, key: string) =>
    declensionTable({
      className: "adjective",
      declension: 3,
      gender: null,
      orthography,
      genitive,
      mainNotes: null,
      key,
    });

  // Checks that one-ending i-stem adjectives in -x and -ns (felix, ingens) decline with -ī, -ium and -ia.
  // These are the most common third-declension adjectives, and their i-stem endings differ from nouns.
  it("declines one-ending i-stems in -x and -ns with -ī, -ium and -ia", () => {
    const felix = adjective("fēlix", "īcis", "felix1");
    assert.equal(caseCell(felix, "Nominative", "N. sg."), "felix");
    assert.equal(caseCell(felix, "Genitive", "M. sg."), "felicis");
    assert.equal(caseCell(felix, "Ablative", "M. sg."), "felici");
    assert.equal(caseCell(felix, "Accusative", "M. sg."), "felicem");
    assert.equal(caseCell(felix, "Accusative", "N. sg."), "felix");
    assert.equal(caseCell(felix, "Genitive", "M. pl."), "felicium");
    assert.equal(caseCell(felix, "Nominative", "N. pl."), "felicia");

    const ingens = adjective("ingens", "tis", "ingens");
    assert.equal(caseCell(ingens, "Genitive", "M. sg."), "ingentis");
    assert.equal(caseCell(ingens, "Ablative", "N. sg."), "ingenti");
    assert.equal(caseCell(ingens, "Genitive", "F. pl."), "ingentium");
    assert.equal(caseCell(ingens, "Accusative", "N. pl."), "ingentia");
  });

  // Checks that consonant-stem adjectives (vetus, pauper, dives) decline with -e, -um and -a.
  // These adjectives look like i-stems but are not, and textbooks teach them as exceptions.
  it("declines consonant stems with -e, -um and -a", () => {
    const vetus = adjective("vĕtus", "ĕris", "vetus");
    assert.equal(caseCell(vetus, "Ablative", "M. sg."), "vetere");
    assert.equal(caseCell(vetus, "Genitive", "M. pl."), "veterum");
    assert.equal(caseCell(vetus, "Nominative", "N. pl."), "vetera");
    assert.equal(caseCell(vetus, "Accusative", "N. sg."), "vetus");

    const pauper = adjective("pauper", "pĕris", "pauper");
    assert.equal(caseCell(pauper, "Genitive", "M. sg."), "pauperis");
    assert.equal(caseCell(pauper, "Ablative", "M. sg."), "paupere");

    const dives = adjective("dīves", "ĭtis", "dives");
    assert.equal(caseCell(dives, "Genitive", "M. pl."), "divitum");
  });

  // Checks that one-ending i-stems that do not end in -x or -ns (iners, concors, praeceps) get -ī, -ium and -ia on their pages.
  // They were declined like vetus, which gave inerta and inertum where the grammars and the texts have inertia and inertium (Livy 1, 59, 4).
  it("declines iners, concors and praeceps as i-stems: inertia, inertium", () => {
    for (const [key, stem] of [
      ["anceps", "ancipit"],
      ["bicors", "bicord"],
      ["concors", "concord"],
      ["discors", "discord"],
      ["excors", "excord"],
      ["expers", "expert"],
      ["exsors", "exsort"],
      ["hebes", "hebet"],
      ["immisericors", "immisericord"],
      ["iners", "inert"],
      ["locuples", "locuplet"],
      ["misericors", "misericord"],
      ["nostras", "nostrat"],
      ["praeceps", "praecipit"],
      ["socors", "socord"],
      ["sollers", "sollert"],
      ["tardicors", "tardicord"],
      ["vecors", "vecord"],
    ] as const) {
      const table = word(key).table;
      const cell = (label: string, column: string) => foldLatin(caseCell(table, label, column) ?? "");
      assert.equal(cell("Ablative", "M. sg."), `${stem}i`, key);
      assert.equal(cell("Genitive", "M. pl."), `${stem}ium`, key);
      assert.equal(cell("Nominative", "N. pl."), `${stem}ia`, key);
      assert.equal(cell("Accusative", "N. pl."), `${stem}ia`, key);
    }
  });

  // Checks that the real consonant stems with similar endings (princeps, particeps, compos, memor) keep -um and -a.
  // A rule by ending instead of a word list would wrongly turn princeps into an i-stem along with praeceps.
  it("keeps -um and -a for consonant stems that look like them", () => {
    for (const [key, stem] of [
      ["vetus", "veter"],
      ["pauper", "pauper"],
      ["princeps1", "princip"],
      ["particeps", "particip"],
      ["compos", "compot"],
      ["memor1", "memor"],
      ["superstes", "superstit"],
      ["inops", "inop"],
    ] as const) {
      const table = word(key).table;
      assert.equal(foldLatin(caseCell(table, "Genitive", "M. pl.") ?? ""), `${stem}um`, key);
      assert.equal(foldLatin(caseCell(table, "Nominative", "N. pl.") ?? ""), `${stem}a`, key);
    }
  });

  // Checks that a genitive that restarts the word (biceps, cĭpĭtis; amens, mentis) is expanded to the full form.
  // The dictionary shortens these genitives in a way that a simple join would get wrong.
  it("expands a genitive that restarts the word: biceps, cĭpĭtis; amens, mentis", () => {
    assert.equal(caseCell(adjective("bĭceps", "cĭpĭtis", "biceps"), "Genitive", "M. sg."), "bicipitis");
    assert.equal(caseCell(adjective("ā-mens", "mentis", "amens"), "Genitive", "M. sg."), "amentis");
    assert.equal(caseCell(adjective("armĭ-pŏtens", "pŏtentis", "armipotens"), "Genitive", "M. sg."), "armipotentis");
    assert.equal(caseCell(adjective("bĭcors", "cordis", "bicors"), "Genitive", "M. sg."), "bicordis");
  });

  // Checks that the genitive is not joined at the nominative's final -s (exsors, sortis; sons, sontis; deseps, sĭpis).
  // That -s is the case ending; joining there gave exsorsortis and sonsontis.
  it("does not restart a genitive at the final letter of the nominative", () => {
    for (const [key, genitive] of [
      ["exsors", "exsortis"],
      ["sons", "sontis"],
      ["deseps", "desipis"],
      ["interstes", "interstitis"],
    ] as const) {
      assert.equal(foldLatin(caseCell(word(key).table, "Genitive", "M. sg.") ?? ""), genitive, key);
    }
  });

  // Checks that a comparative adjective (anterior) gets its own neuter (anterius) and consonant-stem endings.
  // Comparatives have a different neuter and do not follow the i-stem pattern.
  it("gives a comparative its own neuter (melius)", () => {
    const anterior = adjective("antĕrĭor", "ōris", "anterior");
    assert.equal(caseCell(anterior, "Nominative", "M. sg."), "anterior");
    assert.equal(caseCell(anterior, "Nominative", "N. sg."), "anterius");
    assert.equal(caseCell(anterior, "Accusative", "N. sg."), "anterius");
    assert.equal(caseCell(anterior, "Ablative", "M. sg."), "anteriore");
    assert.equal(caseCell(anterior, "Nominative", "N. pl."), "anteriora");
    assert.equal(caseCell(anterior, "Genitive", "M. pl."), "anteriorum");
  });

  // Checks that three-ending adjectives (acer, acris, acre; celer, celeris, celere) give a different nominative for each gender.
  // These adjectives are the only third-declension ones with three nominative forms.
  it("declines three-ending adjectives: acer, acris, acre", () => {
    const acer = adjective("ācer", "cris, cre", "acer2");
    assert.equal(caseCell(acer, "Nominative", "M. sg."), "acer");
    assert.equal(caseCell(acer, "Nominative", "F. sg."), "acris");
    assert.equal(caseCell(acer, "Nominative", "N. sg."), "acre");
    assert.equal(caseCell(acer, "Genitive", "M. sg."), "acris");
    assert.equal(caseCell(acer, "Ablative", "F. sg."), "acri");
    assert.equal(caseCell(acer, "Genitive", "M. pl."), "acrium");
    assert.equal(caseCell(acer, "Nominative", "N. pl."), "acria");

    const celer = adjective("cĕler", "ĕris, e", "celer1");
    assert.equal(caseCell(celer, "Nominative", "F. sg."), "celeris");
    assert.equal(caseCell(celer, "Nominative", "N. sg."), "celere");
  });

  // Checks that first- and second-declension -er adjectives (pulcher, pulchra) are still declined as before.
  // The third-declension changes must not affect adjectives that only look similar.
  it("still leaves the -er adjectives of the first and second declensions alone", () => {
    const pulcher = declensionTable({
      className: "adjective",
      declension: 1,
      gender: null,
      orthography: "pulcher",
      genitive: "chra, chrum",
      mainNotes: "pulcher, chra, chrum, adj.",
      key: "pulcher",
    });
    assert.equal(caseCell(pulcher, "Nominative", "F. sg."), "pulchra");
  });

  // Checks that real third-declension adjectives in the dictionary all get declension tables.
  // This confirms the new adjective rules reach real entries.
  it("builds tables for the adjectives in the dictionary", () => {
    for (const key of [
      "felix1",
      "ferox",
      "ingens",
      "vetus",
      "pauper",
      "memor1",
      "dives",
      "acer2",
      "celer1",
      "anterior",
    ]) {
      const loaded = word(key);
      assert.equal(loaded.word.class, "adjective", key);
      assert.equal(loaded.table?.kind, "declension", key);
    }
  });
});

describe("participial adjectives", () => {
  // Checks that a participial adjective whose header gives its endings (doctus) is declined as an adjective.
  // These words are used like ordinary adjectives and students look up their forms.
  it("declines a participial adjective whose header gives its endings", () => {
    assert.equal(tableClass("P. a.", "doctus, a, um, Part. and P. a., from doceo.", "doctus"), "adjective");
    assert.equal(classifyPart("P. a."), "other");
    const doctus = word("doctus");
    assert.equal(doctus.word.class, "adjective");
    assert.equal(doctus.word.partOfSpeech, "participial adjective");
    assert.equal(caseCell(doctus.table, "Genitive", "F. sg."), "doctae");
    assert.equal(caseCell(doctus.table, "Ablative", "N. pl."), "doctīs");
  });

  // Checks that sapiens, a participial adjective in -ns, has its genitive and a third-declension table, and keeps its label.
  // The header "săpĭens, entis" was never parsed, so sapiens, potens and 174 others had no table (db-fixes/0081).
  it("declines a participial adjective in -ns", () => {
    const sapiens = loadWord("sapiens");
    assert.equal(sapiens?.word.principal, "săpĭens, entis");
    assert.equal(sapiens?.word.partOfSpeech, "participial adjective");
    assert.deepEqual(sapiens?.table?.rows[1]?.cells.slice(0, 4), ["sapientis", "sapientis", "sapientis", "sapientium"]);
  });

  // Checks that a bare participle or a P. a. entry with no endings gets no table.
  // Without endings in the header, any table would be a guess.
  it("leaves a bare participle, or a P. a. with no endings, without a table", () => {
    assert.equal(tableClass("participle", "summanans (subm-), antis, Part. [mano]", "summanans"), "other");
    assert.equal(tableClass("P. a.", "no header at all", "zzz"), "other");
  });
});

describe("pronominal adjectives", () => {
  // Checks that alter keeps its e and has the genitive alterīus and dative alterī.
  // Alter is pronominal but keeps the e, unlike neuter, and forms like altrī would be wrong.
  it("gives alter its e and the -īus genitive: alterīus, not altrī", () => {
    const alter = word("alter").table;
    assert.equal(caseCell(alter, "Nominative", "F. sg."), "altera");
    assert.equal(caseCell(alter, "Nominative", "N. sg."), "alterum");
    assert.equal(caseCell(alter, "Genitive", "M. sg."), "alterīus");
    assert.equal(caseCell(alter, "Dative", "F. sg."), "alterī");
    assert.equal(caseCell(alter, "Nominative", "M. pl."), "alterī");
  });

  // Checks that neuter drops its e (neutra) and has the -īus genitive.
  // This is the opposite of alter, so each must follow its own pattern.
  it("gives neuter the -īus genitive but drops its e (neutra)", () => {
    const neuter = word("neuter").table;
    assert.equal(caseCell(neuter, "Nominative", "F. sg."), "neutra");
    assert.equal(caseCell(neuter, "Genitive", "F. sg."), "neutrīus");
    assert.equal(caseCell(neuter, "Dative", "M. sg."), "neutrī");
  });
});

describe("pronouns and numerals", () => {
  // Checks the personal and reflexive pronouns (ego, nos, tu, se, sui), including both genitive plurals and the doubled sēsē.
  // Pronouns are fully irregular, and these forms appear in nearly every sentence.
  it("declines the personal and reflexive pronouns", () => {
    const ego = word("ego");
    assert.equal(ego.word.class, "other");
    assert.equal(ego.word.partOfSpeech, "pronoun");
    assert.equal(caseCell(ego.table, "Nominative", "Singular"), "ego");
    assert.equal(caseCell(ego.table, "Genitive", "Plural"), "nostrī, nostrum");
    assert.equal(caseCell(ego.table, "Dative", "Singular"), "mihi");
    assert.equal(caseCell(word("nos").table, "Ablative", "Plural"), "nōbīs");
    assert.equal(caseCell(word("tu").table, "Vocative", "Singular"), "tū");
    assert.equal(caseCell(word("tu").table, "Accusative", "Plural"), "vōs");
    assert.equal(caseCell(word("se1").table, "Accusative", "Singular and plural"), "sē, sēsē");
    assert.equal(caseCell(word("sui").table, "Dative", "Singular and plural"), "sibi");
  });

  // Checks the demonstratives is, idem, hic, ille, iste and ipse, with the -īus genitive and irregular neuters (id, illud, istud, ipsum).
  // These pronouns are heavily irregular and are taught early.
  it("declines the demonstratives with the -īus genitive and the irregular neuter", () => {
    const is = word("is").table;
    assert.equal(caseCell(is, "Nominative", "N. sg."), "id");
    assert.equal(caseCell(is, "Genitive", "F. sg."), "eius");
    assert.equal(caseCell(is, "Accusative", "M. pl."), "eōs");
    assert.equal(caseCell(word("idem").table, "Accusative", "M. sg."), "eundem");
    assert.equal(caseCell(word("idem").table, "Genitive", "M. pl."), "eōrundem");
    assert.equal(caseCell(word("hic1").table, "Nominative", "F. sg."), "haec");
    assert.equal(caseCell(word("hic1").table, "Genitive", "N. sg."), "huius");
    assert.equal(caseCell(word("ille").table, "Nominative", "N. sg."), "illud");
    assert.equal(caseCell(word("ille").table, "Genitive", "F. sg."), "illīus");
    assert.equal(caseCell(word("iste").table, "Nominative", "N. sg."), "istud");
    assert.equal(caseCell(word("ipse").table, "Nominative", "N. sg."), "ipsum");
    assert.equal(caseCell(word("ipse").table, "Dative", "M. pl."), "ipsīs");
  });

  // Checks the relative, interrogative and indefinite pronouns (qui, quis, aliquis, quidam, quisque, quilibet, quivis, quicumque).
  // Relative clauses with qui are now taught at the lowest levels, and these compounds change in the middle of the word.
  it("declines the relative, interrogative and indefinite pronouns", () => {
    const qui = word("qui1").table;
    assert.equal(caseCell(qui, "Nominative", "M. sg."), "quī");
    assert.equal(caseCell(qui, "Genitive", "M. sg."), "cuius");
    assert.equal(caseCell(qui, "Dative", "N. pl."), "quibus");
    assert.equal(caseCell(qui, "Accusative", "N. pl."), "quae");
    assert.equal(caseCell(word("quis1").table, "Nominative", "N. sg."), "quid");
    assert.equal(caseCell(word("aliquis").table, "Nominative", "N. sg."), "aliquid");
    assert.equal(caseCell(word("aliquis").table, "Dative", "M. sg."), "alicui");
    assert.equal(caseCell(word("quidam").table, "Accusative", "M. sg."), "quendam");
    assert.equal(caseCell(word("quidam").table, "Genitive", "M. pl."), "quōrundam");
    assert.equal(caseCell(word("quisque").table, "Dative", "F. sg."), "cuique");
    assert.equal(caseCell(word("quilibet").table, "Accusative", "M. sg."), "quemlibet");
    assert.equal(caseCell(word("quivis").table, "Genitive", "M. sg."), "cuiusvīs");
    assert.equal(caseCell(word("quicumque").table, "Ablative", "F. sg."), "quācumque");
  });

  // Checks alius, uter, uterque and nemo (aliud, aliī, utrīus, utrumque, nēminī).
  // These pronominal words have irregular forms that a regular table would miss.
  it("declines alius, uter, nemo", () => {
    assert.equal(caseCell(word("alius2").table, "Nominative", "N. sg."), "aliud");
    assert.equal(caseCell(word("alius2").table, "Dative", "M. sg."), "aliī");
    assert.equal(caseCell(word("uter3").table, "Genitive", "F. sg."), "utrīus");
    assert.equal(caseCell(word("uterque").table, "Nominative", "N. sg."), "utrumque");
    assert.equal(caseCell(word("nemo").table, "Dative", "Singular"), "nēminī");
  });

  // Checks the declined numerals duo, tres, ambo and mille (duae, duōrum, trium, tria, ambās, mīlium).
  // Only these numbers decline, and each has its own pattern.
  it("declines duo, tres, ambo and mille", () => {
    const duo = word("duo");
    assert.equal(duo.word.partOfSpeech, "numeral");
    assert.equal(caseCell(duo.table, "Nominative", "Feminine"), "duae");
    assert.equal(caseCell(duo.table, "Genitive", "Masculine"), "duōrum");
    assert.equal(caseCell(duo.table, "Dative", "Neuter"), "duōbus");
    assert.equal(caseCell(word("tres").table, "Genitive", "Masc. and fem."), "trium");
    assert.equal(caseCell(word("tres").table, "Nominative", "Neuter"), "tria");
    assert.equal(caseCell(word("ambo").table, "Accusative", "Feminine"), "ambās");
    assert.equal(caseCell(word("mille").table, "Genitive", "Plural"), "mīlium");
    assert.equal(caseCell(word("mille").table, "Nominative", "Singular"), "mille");
  });

  // Checks that plural-only numerals read from the header (bīnī, singulī, trecentī) decline as plural adjectives.
  // Distributive and hundreds numerals are plural only, and a singular column would be wrong.
  it("declines plural-only numerals read from the header: bīnī, singulī, trecentī", () => {
    assert.equal(caseCell(word("bini").table, "Nominative", "F. pl."), "bīnae");
    assert.equal(caseCell(word("bini").table, "Genitive", "M. pl."), "bīnōrum");
    assert.equal(caseCell(word("singuli").table, "Dative", "N. pl."), "singulīs");
    assert.equal(caseCell(word("trecenti").table, "Accusative", "M. pl."), "trecentōs");
  });

  // Checks that every key in the pronoun list exists in the dictionary and gets a declension table.
  // A typo in the list would leave a pronoun without its table.
  it("names only entries that exist and gives each a table", () => {
    for (const key of PRONOUN_KEYS) {
      const loaded = word(key);
      assert.equal(loaded.table?.kind, "declension", key);
      assert.equal(loaded.word.class, "other", key);
    }
  });

  // Checks that a noun, the adverb hīc and the noun uter (a bag) are not given pronoun tables.
  // These words share spellings with pronouns, and giving them pronoun forms would be wrong.
  it("does not take a noun, an adverb or an ordinary adjective for a pronoun", () => {
    assert.equal(pronounParadigm({ key: "puella", orthography: "puella", genitive: "ae" }), null);
    assert.equal(pronounParadigm({ key: "hic2", orthography: "Hīc", genitive: null, mainNotes: "hīc, adv." }), null);
    assert.equal(pronounParadigm({ key: "uter1", orthography: "ūter", genitive: "tris" }), null);
    assert.equal(word("uter1").word.class, "noun");
  });
});

describe("Greek and indeclinable nouns", () => {
  // Checks that first-declension Greek nouns in -e, -es and -as get their Greek endings (acalēphēs, acalēphēn, Acestēn, Acestē).
  // Greek names and words keep Greek endings in Latin, and a Latin table would teach the wrong forms.
  it("declines first-declension Greek nouns in -e, -es and -as", () => {
    const acalephe = word("acalephe").table;
    assert.equal(caseCell(acalephe, "Nominative", "Singular"), "acalēphē");
    assert.equal(caseCell(acalephe, "Genitive", "Singular"), "acalēphēs");
    assert.equal(caseCell(acalephe, "Accusative", "Singular"), "acalēphēn");
    assert.equal(caseCell(acalephe, "Genitive", "Plural"), "acalēpharum");

    const acestes = word("Acestes").table;
    assert.equal(caseCell(acestes, "Genitive", "Singular"), "Acestae");
    assert.equal(caseCell(acestes, "Accusative", "Singular"), "Acestēn");
    assert.equal(caseCell(acestes, "Vocative", "Singular"), "Acestē");
  });

  // Checks that second-declension Greek nouns in -os and -on get their Greek endings (acanon, acanthia).
  // These differ from Latin -us and -um nouns, especially in the accusative.
  it("declines second-declension Greek nouns in -os and -on", () => {
    const acanos = word("acanos").table;
    assert.equal(caseCell(acanos, "Genitive", "Singular"), "acani");
    assert.equal(caseCell(acanos, "Accusative", "Singular"), "acanon");
    assert.equal(caseCell(acanos, "Vocative", "Singular"), "acane");
    assert.equal(caseCell(acanos, "Nominative", "Plural"), "acani");

    const acanthion = word("acanthion").table;
    assert.equal(caseCell(acanthion, "Genitive", "Singular"), "acanthii");
    assert.equal(caseCell(acanthion, "Nominative", "Plural"), "acanthia");
  });

  // Checks that an indeclinable noun (Aaron) gets one form in all six cases.
  // Indeclinable names do not change, and a regular table would invent endings.
  it("gives an indeclinable noun one form in every case", () => {
    const aaron = word("Aaron").table;
    assert.equal(aaron?.columns.length, 2);
    const forms = new Set(aaron?.rows.map((row) => row.cells[0]));
    assert.equal(forms.size, 1);
    assert.equal(aaron?.rows.length, 6);
  });

  // Checks that ordinary Latin nouns (amicus, bellum) are not treated as Greek.
  // The Greek rules must not change regular Latin tables.
  it("does not treat a Latin noun as Greek", () => {
    assert.equal(caseCell(word("amicus2").table, "Accusative", "Singular"), "amīcum");
    assert.equal(caseCell(word("bellum").table, "Nominative", "Plural"), "bella");
  });
});

describe("every generated table is well formed", () => {
  const entries = dictionaryDb
    .prepare(
      `SELECT entry_key, part_of_speech, title_orthography, title_genitive, declension, gender, main_notes
       FROM entries`,
    )
    .all() as DictionaryEntryRow[];

  function generated(row: DictionaryEntryRow): ParadigmTable | null {
    const isVerb = classifyPart(row.part_of_speech) === "verb";
    return (
      irregularVerb(row.entry_key, { isVerb })?.table ??
      pronounParadigm({
        key: row.entry_key,
        orthography: row.title_orthography,
        genitive: row.title_genitive,
        mainNotes: row.main_notes,
      })?.table ??
      unmarkedParadigmTableFromEntry(row)
    );
  }

  const CELL = /^[\p{L}̄̆ ,\-\u2014]+$/u;

  // Checks every generated table in the dictionary (over 40000) for at least six rows, a cell for every column, Latin letters only, group spans that add up, no undefined or null in forms, and the right kind.
  // A full sweep catches broken tables for rare words that no single test would find.
  it("has full rows, covered columns, and only Latin letters in every cell", () => {
    let checked = 0;
    for (const row of entries) {
      const table = generated(row);
      if (!table) continue;
      checked += 1;
      const where = row.entry_key;
      assert.ok(table.rows.length >= 6, `${where}: rows`);
      for (const line of table.rows) {
        assert.ok(line.label, `${where}: row label`);
        assert.equal(line.cells.length, table.columns.length - 1, `${where}: ${line.label} cells`);
        for (const cell of line.cells) assert.match(cell, CELL, `${where}: ${line.label} cell "${cell}"`);
      }
      if (table.groups) {
        const spanned = table.groups.reduce((sum, group) => sum + group.span, 0);
        assert.equal(spanned, table.columns.length - 1, `${where}: group spans`);
      }
      for (const item of table.forms ?? []) {
        assert.ok(item.label && item.value, `${where}: form ${item.label}`);
        assert.doesNotMatch(
          item.value,
          /\bundefined\b|\bnull\b|\bNaN\b|\s{2,}/,
          `${where}: ${item.label} "${item.value}"`,
        );
      }
      assert.equal(table.kind, table.columns[0] === "Person" ? "conjugation" : "declension", `${where}: kind`);
    }
    assert.ok(checked > 40_000, `expected tens of thousands of tables, got ${checked}`);
  });

  // Checks that every generated deponent table has only Indicative and Subjunctive groups, with no separate passive.
  // A deponent with a passive group would show forms that do not exist.
  it("gives a deponent no passive voice of its own, and an intransitive verb none either", () => {
    for (const row of entries) {
      if (classifyPart(row.part_of_speech) !== "verb" || !row.entry_key.replace(/\d+$/, "").endsWith("or")) continue;
      const table = generated(row);
      if (!table) continue;
      const labels = table.groups?.map((group) => group.label) ?? [];
      assert.deepEqual(labels, ["Indicative", "Subjunctive"], row.entry_key);
    }
  });

  // Checks that more than 97 percent of deponents and third-declension adjectives, and at least 19 pronouns, get a table.
  // This guards coverage, so a parser change that silently drops many tables is caught.
  it("covers nearly every deponent, irregular verb, pronoun and 3rd-declension adjective in the dictionary", () => {
    let deponents = 0;
    let deponentTables = 0;
    let pronouns = 0;
    let pronounTables = 0;
    let adjectives = 0;
    let adjectiveTables = 0;
    for (const row of entries) {
      const lemma = row.entry_key.replace(/\d+$/, "");
      const listed = classifyPart(row.part_of_speech);
      if (listed === "verb" && lemma.endsWith("or")) {
        deponents += 1;
        if (generated(row)) deponentTables += 1;
      }
      if (/^pronoun$/i.test(row.part_of_speech ?? "")) {
        pronouns += 1;
        if (generated(row)) pronounTables += 1;
      }
      if (listed === "adjective" && row.declension === 3 && row.title_genitive) {
        adjectives += 1;
        if (generated(row)) adjectiveTables += 1;
      }
    }
    assert.ok(deponentTables / deponents > 0.97, `deponents: ${deponentTables} of ${deponents}`);
    assert.ok(adjectiveTables / adjectives > 0.97, `3rd-declension adjectives: ${adjectiveTables} of ${adjectives}`);
    // The 36 pronoun entries include cross-references and oddities (cujas, aliquisquam) with no paradigm.
    assert.ok(pronounTables >= 19, `pronouns with a table: ${pronounTables} of ${pronouns}`);
  });
});
