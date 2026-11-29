import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dictionaryDb } from "./dictionary/db.ts";
import { IRREGULAR_VERB_KEYS, irregularVerb } from "./dictionary/irregular-verbs.ts";
import { type DictionaryEntryRow, unmarkedParadigmTableFromEntry } from "./dictionary/paradigm-macron.ts";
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

  it("conjugates the compounds of sum from the simple verb", () => {
    const prosum = word("prosum1").table;
    assert.equal(conjugationCell(prosum, "Indicative active", "Present", 0), "prōsum");
    assert.equal(conjugationCell(prosum, "Indicative active", "Present", 1), "prōdes");
    assert.equal(conjugationCell(prosum, "Subjunctive active", "Imperfect", 0), "prōdessem");
    assert.equal(form(word("absum").table, "Perfect infinitive"), "āfuisse");
    assert.equal(conjugationCell(word("adsum").table, "Indicative active", "Present", 2), "adest");
    assert.equal(conjugationCell(word("desum").table, "Indicative active", "Future", 0), "dēerō");
  });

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

  it("leaves volo2, “to fly”, a regular first conjugation", () => {
    const flies = word("volo2");
    assert.equal(flies.word.conjugation, 1);
    assert.equal(conjugationCell(flies.table, "Indicative active", "Present", 1)?.replace(/̄/g, ""), "volas");
  });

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

  it("names only entries that exist and gives each a well-formed table", () => {
    for (const key of IRREGULAR_VERB_KEYS) {
      const loaded = loadWord(key);
      assert.ok(loaded, `no dictionary entry ${key}`);
      assert.equal(loaded.word.class, "verb", key);
      assert.equal(loaded.table?.kind, "conjugation", key);
      assert.ok(loaded.word.principal, `${key} has no principal parts`);
    }
  });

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

  it("joins a deponent's participle to its prefix and keeps a future participle that is not -urus", () => {
    const aggredior = table("ag-grĕdĭor (adg-), gressus, 3", "aggredior");
    assert.equal(conjugationCell(aggredior, "Indicative", "Perfect", 0), "aggressus sum");

    const morior = table("mŏrĭor, mortuus, 3", "morior");
    assert.equal(conjugationCell(morior, "Indicative", "Perfect", 0), "mortuus sum");
    assert.equal(form(morior, "Future participle"), "moriturus, -a, -um");
  });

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

  it("keeps a verb with a perfect principal part regular, even if a participle is listed", () => {
    const placeo = table("plăcĕo, cŭi, cĭtum, 2", "placeo");
    assert.equal(conjugationCell(placeo, "Indicative active", "Perfect", 0), "placui");
    assert.ok(placeo.groups?.some((group) => group.label === "Indicative passive"));
  });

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

  it("reads loquor and utor, whose notes the dictionary file garbled", () => {
    const loquor = word("loquor");
    assert.equal(loquor.word.principal, "lŏquor, lŏcūtus, 3");
    assert.equal(conjugationCell(loquor.table, "Indicative", "Present", 1), "loqueris");
    assert.equal(conjugationCell(loquor.table, "Indicative", "Perfect", 0), "locūtus sum");
    const utor = word("utor");
    assert.equal(conjugationCell(utor.table, "Indicative", "Present", 5), "ūtuntur");
    assert.equal(conjugationCell(utor.table, "Indicative", "Perfect", 0), "ūsus sum");
  });

  it("takes a verb labelled P. a. whose later label is v. dep. for the verb it is", () => {
    assert.equal(tableClass("P. a.v. dep.P. a.Adj.", "nascor, nātus, nasci, 3", "nascor"), "verb");
    assert.equal(word("nascor").word.partOfSpeech, "verb");
    // A plain participial adjective with no verb label stays an adjective.
    assert.equal(tableClass("P. a.", "doctus, a, um, Part. and P. a., from doceo.", "doctus"), "adjective");
  });

  it("builds the table for deponents in the dictionary", () => {
    for (const key of ["hortor", "sequor", "patior", "largior", "loquor", "nascor", "morior", "audeo", "gaudeo", "soleo"]) {
      assert.equal(word(key).table?.kind, "conjugation", key);
    }
  });
});

describe("parseVerbHeader with no digit", () => {
  const read = (notes: string, key: string) => parseVerbHeader(notes, key);

  it("reads the conjugation from a deponent's passive infinitive", () => {
    assert.equal(read("ad-murmŭror, ātus, āri", "admurmuror")?.conjugation, 1);
    assert.equal(read("ăd-ŏpīnor, ārei", "adopinor")?.conjugation, 1);
    assert.equal(read("ad-ŏsculor, āri", "adosculor")?.conjugation, 1);
    assert.equal(read("con-vescor, vesci", "convescor")?.conjugation, 3);
    assert.equal(read("co-ūtor, ūti", "coutor")?.conjugation, 3);
    assert.equal(read("com-partĭor, īri", "compartior")?.conjugation, 4);
    assert.equal(read("cărĕor, ēri", "careor")?.conjugation, 2);
  });

  it("reads the conjugation only where lemma and principal part leave no doubt", () => {
    assert.equal(read("ăb-ŏlesco, ēvi, no", "abolesco")?.conjugation, 3);
    assert.equal(read("ăd-hospĭto, āvi", "adhospito")?.conjugation, 1);
    assert.equal(read("memŏror, ātus sum, id.", "memoror")?.conjugation, 1);
    assert.equal(read("ad-jăcĕo, cŭi, no", "adjaceo")?.conjugation, 2);
    // ab-sisto might be first or third conjugation from "stĭti" alone: nothing is guessed.
    assert.equal(read("ab-sisto, stĭti, no", "absisto"), null);
    assert.equal(read("adjūgo, no", "adjugo"), null);
  });

  it("ends the clause before 'no' (no supine) and 'id.'", () => {
    assert.equal(read("ăb-ŏlesco, ēvi, no", "abolesco")?.clause, "ăb-ŏlesco, ēvi");
    assert.equal(read("memŏror, ātus sum, id.", "memoror")?.clause, "memŏror, ātus sum");
  });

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

  it("expands a genitive that restarts the word: biceps, cĭpĭtis; amens, mentis", () => {
    assert.equal(caseCell(adjective("bĭceps", "cĭpĭtis", "biceps"), "Genitive", "M. sg."), "bicipitis");
    assert.equal(caseCell(adjective("ā-mens", "mentis", "amens"), "Genitive", "M. sg."), "amentis");
    assert.equal(caseCell(adjective("armĭ-pŏtens", "pŏtentis", "armipotens"), "Genitive", "M. sg."), "armipotentis");
    assert.equal(caseCell(adjective("bĭcors", "cordis", "bicors"), "Genitive", "M. sg."), "bicordis");
  });

  it("gives a comparative its own neuter (melius)", () => {
    const anterior = adjective("antĕrĭor", "ōris", "anterior");
    assert.equal(caseCell(anterior, "Nominative", "M. sg."), "anterior");
    assert.equal(caseCell(anterior, "Nominative", "N. sg."), "anterius");
    assert.equal(caseCell(anterior, "Accusative", "N. sg."), "anterius");
    assert.equal(caseCell(anterior, "Ablative", "M. sg."), "anteriore");
    assert.equal(caseCell(anterior, "Nominative", "N. pl."), "anteriora");
    assert.equal(caseCell(anterior, "Genitive", "M. pl."), "anteriorum");
  });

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

  it("builds tables for the adjectives in the dictionary", () => {
    for (const key of ["felix1", "ferox", "ingens", "vetus", "pauper", "memor1", "dives", "acer2", "celer1", "anterior"]) {
      const loaded = word(key);
      assert.equal(loaded.word.class, "adjective", key);
      assert.equal(loaded.table?.kind, "declension", key);
    }
  });
});

describe("participial adjectives", () => {
  it("declines a participial adjective whose header gives its endings", () => {
    assert.equal(tableClass("P. a.", "doctus, a, um, Part. and P. a., from doceo.", "doctus"), "adjective");
    assert.equal(classifyPart("P. a."), "other");
    const doctus = word("doctus");
    assert.equal(doctus.word.class, "adjective");
    assert.equal(doctus.word.partOfSpeech, "participial adjective");
    assert.equal(caseCell(doctus.table, "Genitive", "F. sg."), "doctae");
    assert.equal(caseCell(doctus.table, "Ablative", "N. pl."), "doctīs");
  });

  it("leaves a bare participle, or a P. a. with no endings, without a table", () => {
    assert.equal(tableClass("participle", "summanans (subm-), antis, Part. [mano]", "summanans"), "other");
    assert.equal(tableClass("P. a.", "no header at all", "zzz"), "other");
  });
});

describe("pronominal adjectives", () => {
  it("gives alter its e and the -īus genitive: alterīus, not altrī", () => {
    const alter = word("alter").table;
    assert.equal(caseCell(alter, "Nominative", "F. sg."), "altera");
    assert.equal(caseCell(alter, "Nominative", "N. sg."), "alterum");
    assert.equal(caseCell(alter, "Genitive", "M. sg."), "alterīus");
    assert.equal(caseCell(alter, "Dative", "F. sg."), "alterī");
    assert.equal(caseCell(alter, "Nominative", "M. pl."), "alterī");
  });

  it("gives neuter the -īus genitive but drops its e (neutra)", () => {
    const neuter = word("neuter").table;
    assert.equal(caseCell(neuter, "Nominative", "F. sg."), "neutra");
    assert.equal(caseCell(neuter, "Genitive", "F. sg."), "neutrīus");
    assert.equal(caseCell(neuter, "Dative", "M. sg."), "neutrī");
  });
});

describe("pronouns and numerals", () => {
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

  it("declines alius, uter, nemo", () => {
    assert.equal(caseCell(word("alius2").table, "Nominative", "N. sg."), "aliud");
    assert.equal(caseCell(word("alius2").table, "Dative", "M. sg."), "aliī");
    assert.equal(caseCell(word("uter3").table, "Genitive", "F. sg."), "utrīus");
    assert.equal(caseCell(word("uterque").table, "Nominative", "N. sg."), "utrumque");
    assert.equal(caseCell(word("nemo").table, "Dative", "Singular"), "nēminī");
  });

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

  it("declines plural-only numerals read from the header: bīnī, singulī, trecentī", () => {
    assert.equal(caseCell(word("bini").table, "Nominative", "F. pl."), "bīnae");
    assert.equal(caseCell(word("bini").table, "Genitive", "M. pl."), "bīnōrum");
    assert.equal(caseCell(word("singuli").table, "Dative", "N. pl."), "singulīs");
    assert.equal(caseCell(word("trecenti").table, "Accusative", "M. pl."), "trecentōs");
  });

  it("names only entries that exist and gives each a table", () => {
    for (const key of PRONOUN_KEYS) {
      const loaded = word(key);
      assert.equal(loaded.table?.kind, "declension", key);
      assert.equal(loaded.word.class, "other", key);
    }
  });

  it("does not take a noun, an adverb or an ordinary adjective for a pronoun", () => {
    assert.equal(pronounParadigm({ key: "puella", orthography: "puella", genitive: "ae" }), null);
    assert.equal(pronounParadigm({ key: "hic2", orthography: "Hīc", genitive: null, mainNotes: "hīc, adv." }), null);
    assert.equal(pronounParadigm({ key: "uter1", orthography: "ūter", genitive: "tris" }), null);
    assert.equal(word("uter1").word.class, "noun");
  });
});

describe("Greek and indeclinable nouns", () => {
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

  it("gives an indeclinable noun one form in every case", () => {
    const aaron = word("Aaron").table;
    assert.equal(aaron?.columns.length, 2);
    const forms = new Set(aaron?.rows.map((row) => row.cells[0]));
    assert.equal(forms.size, 1);
    assert.equal(aaron?.rows.length, 6);
  });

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
        assert.doesNotMatch(item.value, /\bundefined\b|\bnull\b|\bNaN\b|\s{2,}/, `${where}: ${item.label} "${item.value}"`);
      }
      assert.equal(table.kind, table.columns[0] === "Person" ? "conjugation" : "declension", `${where}: kind`);
    }
    assert.ok(checked > 40_000, `expected tens of thousands of tables, got ${checked}`);
  });

  it("gives a deponent no passive voice of its own, and an intransitive verb none either", () => {
    for (const row of entries) {
      if (classifyPart(row.part_of_speech) !== "verb" || !row.entry_key.replace(/\d+$/, "").endsWith("or")) continue;
      const table = generated(row);
      if (!table) continue;
      const labels = table.groups?.map((group) => group.label) ?? [];
      assert.deepEqual(labels, ["Indicative", "Subjunctive"], row.entry_key);
    }
  });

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
