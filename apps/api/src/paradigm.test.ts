import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { adjectiveDegreeTables } from "./dictionary/adjective-degrees.ts";
import { foldLatin } from "./dictionary/latin.ts";
import { conjugationTable, declensionTable, parseVerbHeader } from "./dictionary/paradigm.ts";
import { loadWord } from "./dictionary/word.ts";

function genitives(orthography: string, genitive: string): [string, string] | null {
  const table = declensionTable({ className: "noun", declension: 2, gender: "M", orthography, genitive });
  const row = table?.rows.find((item) => item.label === "Genitive");
  return row ? [row.cells[0] ?? "", row.cells[1] ?? ""] : null;
}

describe("declensionTable for first-declension nouns", () => {
  // Checks that a first-declension feminine noun gets a long -ā in the ablative singular and a plain nominative.
  // The long ā is the only written difference between these two cases, so the table must show it.
  it("uses long -ā in the feminine singular ablative", () => {
    const table = declensionTable({
      className: "noun",
      declension: 1,
      gender: "F",
      orthography: "puella",
      genitive: "ae",
    });
    const ablative = table?.rows.find((row) => row.label === "Ablative");
    assert.equal(ablative?.cells[0], "puellā");
    const nominative = table?.rows.find((row) => row.label === "Nominative");
    assert.equal(nominative?.cells[0], "puella");
  });
});

describe("declensionTable for adjectives", () => {
  // Checks that a/um adjectives get a six-column table for three genders and two numbers, with the right endings and the long feminine ablative ā.
  // Adjectives must agree with nouns in gender, so learners need all three genders laid out.
  it("builds a three-gender table for a, um adjectives", () => {
    const table = declensionTable({
      className: "adjective",
      declension: null,
      gender: null,
      orthography: null,
      genitive: null,
      mainNotes: "bellus, a, um, adj.",
      key: "bellus",
    });
    assert.equal(table?.kind, "declension");
    assert.deepEqual(table?.columns, ["Case", "M. sg.", "F. sg.", "N. sg.", "M. pl.", "F. pl.", "N. pl."]);
    const nominative = table?.rows.find((row) => row.label === "Nominative");
    assert.deepEqual(nominative?.cells, ["bellus", "bella", "bellum", "belli", "bellae", "bella"]);
    const fAblative = table?.rows.find((row) => row.label === "Ablative");
    assert.equal(fAblative?.cells[1], "bellā");
  });

  // Checks that a two-ending third-declension adjective (fortis, forte) gets the right nominatives in every gender and number.
  // Third-declension adjectives share masculine and feminine forms, which differs from the a/um pattern.
  it("builds a two-ending third-declension adjective table", () => {
    const table = declensionTable({
      className: "adjective",
      declension: 3,
      gender: null,
      orthography: null,
      genitive: null,
      mainNotes: "fortis, e, fortis",
      key: "fortis",
    });
    const nominative = table?.rows.find((row) => row.label === "Nominative");
    assert.deepEqual(nominative?.cells, ["fortis", "fortis", "forte", "fortes", "fortes", "fortia"]);
  });
});

describe("-er adjectives", () => {
  const table = (key: string, mainNotes: string) =>
    declensionTable({
      className: "adjective",
      declension: 1,
      gender: null,
      orthography: null,
      genitive: null,
      mainNotes,
      key,
    });
  const nominative = (t: ReturnType<typeof table>) => t?.rows.find((r) => r.label === "Nominative")?.cells;
  const genitive = (t: ReturnType<typeof table>) => t?.rows.find((r) => r.label === "Genitive")?.cells;

  // Checks that -er adjectives whose feminine is -chra or -gra drop the e in the other forms (pulchra, aegri).
  // Some -er adjectives drop the e and others keep it, and the feminine in the header tells which.
  it("drops the e when the feminine is -chra, -gra", () => {
    const pulcher = table("pulcher1", "pulcher, chra, chrum, and less correctly pulcer, cra, crum, adj.");
    assert.deepEqual(nominative(pulcher), ["pulcher", "pulchra", "pulchrum", "pulchri", "pulchrae", "pulchra"]);
    assert.equal(genitive(table("aeger", "aeger, gra, grum, adj."))?.[0], "aegri");
  });

  // Checks that -er adjectives whose feminine is -era keep the e (misera, teneri).
  // Dropping the e here would give wrong forms like misra.
  it("keeps the e when the feminine is -era", () => {
    const miser = table("miser", "mĭser, ĕra, ĕrum, adj.");
    assert.deepEqual(nominative(miser), ["miser", "misera", "miserum", "miseri", "miserae", "misera"]);
    assert.equal(genitive(table("tener", "tĕner, ĕra, ĕrum, adj."))?.[0], "teneri");
  });

  // Checks that when the header's feminine is unclear, the e is kept based on the spelling (asperi).
  // Some headers have extra notes in place of a clean feminine, and the table must still be built.
  it("falls back to the spelling when the header has no feminine", () => {
    assert.equal(genitive(table("asper1", "asper, ĕra, ĕrum,  (aspra = aspera"))?.[0], "asperi");
  });
});

describe("adjectiveDegreeTables", () => {
  const degrees = (
    key: string,
    mainNotes: string,
    declension: number | null = null,
    isAttested?: (f: string) => boolean,
  ) => adjectiveDegreeTables({ declension, orthography: null, mainNotes, key }, { isAttested });
  const row = (t: { rows: Array<{ label: string; cells: string[] }> } | null | undefined, label: string) =>
    t?.rows.find((r) => r.label === label)?.cells;

  // Checks that a regular a/um adjective gets comparative and superlative tables with long vowels in the right places (belliōris, bellissimā).
  // Degree tables are shown on the word page, and their long vowels are part of what students learn.
  it("declines a regular a, um comparative and superlative with long vowels", () => {
    const d = degrees("bellus", "bellus, a, um, adj.");
    assert.deepEqual(row(d?.comparative, "Nominative"), [
      "bellior",
      "bellior",
      "bellius",
      "belliōrēs",
      "belliōrēs",
      "belliōra",
    ]);
    assert.deepEqual(row(d?.comparative, "Genitive")?.slice(0, 3), ["belliōris", "belliōris", "belliōris"]);
    assert.deepEqual(row(d?.comparative, "Ablative")?.slice(0, 3), ["belliōre", "belliōre", "belliōre"]);
    assert.deepEqual(row(d?.superlative, "Nominative"), [
      "bellissimus",
      "bellissima",
      "bellissimum",
      "bellissimī",
      "bellissimae",
      "bellissima",
    ]);
    assert.equal(row(d?.superlative, "Ablative")?.[1], "bellissimā");
  });

  // Checks that the degree tables keep the headword's vowel marks in the stem (făcĭllimus, făcĭlius).
  // The stem vowels should match the dictionary headword, not be lost when endings are added.
  it("keeps the headword's vowel marks in the stem", () => {
    const d = degrees("facilis", "făcĭlis, e", 3);
    assert.equal(row(d?.superlative, "Nominative")?.[0], "făcĭllimus");
    assert.equal(row(d?.comparative, "Accusative")?.[2], "făcĭlius");
  });

  // Checks the degree forms of third-declension and -er adjectives (fortissimus, fortius, pulcherrimus, pulchrior, mĭserrimus, mĭserior).
  // -er adjectives form the superlative with -rimus, not -issimus, which a single rule would get wrong.
  it("handles third-declension and -er adjectives", () => {
    assert.equal(row(degrees("fortis", "fortis, e", 3)?.superlative, "Nominative")?.[0], "fortissimus");
    assert.equal(row(degrees("fortis", "fortis, e", 3)?.comparative, "Accusative")?.[2], "fortius");
    const pulcher = degrees("pulcher1", "pulcher, chra, chrum, adj.", 1);
    assert.equal(row(pulcher?.superlative, "Nominative")?.[0], "pulcherrimus");
    assert.equal(row(pulcher?.comparative, "Nominative")?.[0], "pulchrior");
    const miser = degrees("miser", "mĭser, ĕra, ĕrum, adj.", 1);
    assert.equal(row(miser?.superlative, "Nominative")?.[0], "mĭserrimus");
    assert.equal(row(miser?.comparative, "Nominative")?.[0], "mĭserior");
  });

  // Checks that compounds in -ficus, -dicus and -volus take -entior, -entissimus (magnificentior, maledīcentior), and that pudicus and mendicus stay regular.
  // The regular rule gave magnificior, a form Cato used but classical Latin had dropped (Allen & Greenough 127).
  it("compares -ficus, -dicus and -volus on the participle stem", () => {
    const first = (key: string, mainNotes: string) => {
      const d = degrees(key, mainNotes, 1);
      return [row(d?.comparative, "Nominative")?.[0], row(d?.superlative, "Nominative")?.[0]];
    };
    assert.deepEqual(first("magnificus", "magnĭfĭcus, a, um"), ["magnĭfĭcentior", "magnĭfĭcentissimus"]);
    assert.deepEqual(first("maledicus", "mălĕdĭcus, a, um"), ["mălĕdīcentior", "mălĕdīcentissimus"]);
    assert.deepEqual(first("malevolus", "mălĕvŏlus, a, um"), ["mălĕvŏlentior", "mălĕvŏlentissimus"]);
    assert.deepEqual(first("pudicus", "pŭdīcus, a, um"), ["pŭdīcior", "pŭdīcissimus"]);
    assert.deepEqual(first("mendicus", "mendīcus, a, um"), ["mendīcior", "mendīcissimus"]);
  });

  // Checks the same adjectives against the real dictionary: a degree shows only where Lewis & Short quotes it.
  // Noun genitives (veneficiorum, indiciorum) once passed as comparatives of veneficus and Indicus.
  it("shows the attested degrees of the dictionary's -ficus, -dicus and -volus adjectives", () => {
    const expected: Record<string, [string | null, string | null]> = {
      magnificus: ["magnificentior", "magnificentissimus"],
      beneficus: ["beneficentior", "beneficentissimus"],
      benevolus: ["benevolentior", "benevolentissimus"],
      maledicus: ["maledicentior", "maledicentissimus"],
      maleficus: [null, "maleficentissimus"],
      malevolus: [null, "malevolentissimus"],
      // Terence; mirificentissimus is only in Augustine.
      mirificus: [null, "mirificissimus"],
      honorificus: ["honorificentior", "honorificentissimus"],
      veneficus: [null, null],
      sacrificus: [null, null],
      Indicus: [null, null],
      pudicus: ["pudicior", "pudicissimus"],
    };
    for (const [key, forms] of Object.entries(expected)) {
      const d = loadWord(key)?.degrees;
      const shown = [d?.comparative, d?.superlative].map((table) => {
        const cell = row(table, "Nominative")?.[0];
        return cell ? foldLatin(cell) : null;
      });
      assert.deepEqual(shown, forms, key);
    }
  });

  // Checks the comparison of third-declension adjectives against the real dictionary: felix and audax on the genitive stem, acer and pauper with -errimus, vetus with vetustior, and participial adjectives such as sapiens.
  // These common words showed no comparison tables; the a/um and -is patterns were the only ones built.
  it("compares third-declension adjectives of one and three endings", () => {
    const expected: Record<string, [string | null, string | null]> = {
      felix1: ["felicior", "felicissimus"],
      audax: ["audacior", "audacissimus"],
      prudens: ["prudentior", "prudentissimus"],
      acer2: ["acrior", "acerrimus"],
      celer1: ["celerior", "celerrimus"],
      pauper: ["pauperior", "pauperrimus"],
      dives: ["divitior", "divitissimus"],
      vetus: ["vetustior", "veterrimus"],
      sapiens: ["sapientior", "sapientissimus"],
      potens: ["potentior", "potentissimus"],
      diligens: ["diligentior", "diligentissimus"],
      // Already a comparative.
      superior: [null, null],
      // Lewis & Short's expertissimus is from expertus, perpetior is a verb, quietior is from quietus.
      expers: [null, null],
      perpes: [null, null],
      quies2: [null, null],
    };
    for (const [key, forms] of Object.entries(expected)) {
      const d = loadWord(key)?.degrees;
      const shown = [d?.comparative, d?.superlative].map((table) => {
        const cell = row(table, "Nominative")?.[0];
        return cell ? foldLatin(cell) : null;
      });
      assert.deepEqual(shown, forms, key);
    }
  });

  // Checks that a noun's genitive plural (prodigiorum, from prodigium) does not count as a comparative of prodigus.
  // Showing prodigior on that evidence would teach a form no author used.
  it("does not take a noun's genitive plural for a comparative", () => {
    const d = degrees("prodigus", "prodigus, a, um", 1, (form) => form === "prodigiōrum");
    assert.equal(d, null);
  });

  // Checks that irregular adjectives use their suppletive degrees (melior, optimus, minōris), and that pronominal adjectives like unus get no degrees.
  // Bonus and parvus have completely different comparative stems, and unus has no comparative at all.
  it("uses suppletive degrees and skips pronominal adjectives", () => {
    const bonus = degrees("bonus", "bonus, a, um");
    assert.equal(row(bonus?.comparative, "Nominative")?.[0], "melior");
    assert.equal(row(bonus?.comparative, "Genitive")?.[0], "meliōris");
    assert.equal(row(bonus?.superlative, "Nominative")?.[0], "optimus");
    assert.equal(row(degrees("parvus", "parvus, a, um")?.comparative, "Genitive")?.[0], "minōris");
    assert.equal(degrees("unus", "unus, a, um", 1), null);
  });

  // Checks that a degree the dictionary does not attest is left out, and that no tables are shown when neither degree is attested.
  // Showing forms nobody used, like aureior, would teach Latin that does not exist.
  it("omits a degree the dictionary does not attest", () => {
    const onlySuperlative = degrees("novus", "novus, a, um", 1, (f) => f.startsWith("novissim"));
    assert.equal(onlySuperlative?.comparative, null);
    assert.equal(row(onlySuperlative?.superlative, "Nominative")?.[0], "novissimus");
    assert.equal(
      degrees("aureus", "aureus, a, um", 1, () => false),
      null,
    );
  });
});

describe("declensionTable for -er and -ir nouns", () => {
  // Checks that -er nouns whose genitive is written -eri keep the e (pueri, generi).
  // Puer and gener keep the e in every case, unlike ager.
  it("keeps the e when Lewis & Short writes the genitive as -eri", () => {
    assert.deepEqual(genitives("pŭer", "ĕri"), ["pueri", "puerorum"]);
    assert.deepEqual(genitives("gĕner", "ĕri"), ["generi", "generorum"]);
  });

  // Checks that when the genitive starts at the consonant before the e (gri, bri, tri), the e is dropped (agri, libri, magistri).
  // This is how Lewis & Short marks nouns that drop the e, and missing it would give wrong forms like ageri.
  it("drops the e when the genitive fragment starts at the consonant before it", () => {
    assert.deepEqual(genitives("ăger", "gri"), ["agri", "agrorum"]);
    assert.deepEqual(genitives("liber", "bri"), ["libri", "librorum"]);
    assert.deepEqual(genitives("măgister", "tri"), ["magistri", "magistrorum"]);
  });

  // Checks that a genitive written in full (vĭri) or as a bare -i is joined correctly to the stem.
  // The dictionary writes genitives in several ways, and each must give the right forms.
  it("accepts a genitive written in full or as a bare -i", () => {
    assert.deepEqual(genitives("vĭr", "vĭri"), ["viri", "virorum"]);
    assert.deepEqual(genitives("puer", "i"), ["pueri", "puerorum"]);
  });

  // Checks that a genitive fragment that cannot be attached gives no table.
  // No table is better than a table of wrong forms.
  it("gives up on a fragment it cannot attach", () => {
    assert.equal(genitives("puer", "ōrum"), null);
    assert.equal(genitives("puer", "xi"), null);
  });
});

describe("pronominal adjectives", () => {
  const table = (key: string, orthography: string) =>
    declensionTable({
      className: "adjective",
      declension: 1,
      gender: null,
      orthography,
      genitive: "a, um",
      mainNotes: `${orthography}, a, um`,
      key,
    });
  const row = (t: ReturnType<typeof table>, label: string) => t?.rows.find((r) => r.label === label)?.cells;

  // Checks that pronominal adjectives get the -ius genitive and -i dative in every gender (unius, uni, totius).
  // These adjectives decline differently from bonus in those two cases, and students often miss it.
  it("gives -ius genitive and -i dative in every gender", () => {
    const unus = table("unus", "ūnus");
    assert.deepEqual(row(unus, "Genitive")?.slice(0, 3), ["unius", "unius", "unius"]);
    assert.deepEqual(row(unus, "Dative")?.slice(0, 3), ["uni", "uni", "uni"]);
    assert.equal(row(table("totus1", "tōtus"), "Genitive")?.[1], "totius");
  });

  // Checks that the other tŏtus (so many) keeps regular endings.
  // Two different words are spelled totus, and only one is pronominal, so the vowel length decides.
  it("keeps the regular tŏtus 'so many' regular", () => {
    assert.deepEqual(row(table("totus2", "tŏtus"), "Genitive")?.slice(0, 3), ["toti", "totae", "toti"]);
  });
});

describe("parseVerbHeader with a parenthesis after the lemma", () => {
  // Checks that a parenthesis after the lemma (conl-) is skipped and the principal parts after it are read, giving third-conjugation forms (colligis).
  // Lewis & Short often puts variant spellings in brackets, which must not stop the parser.
  it("reads the principal parts after it and leaves it out of the clause", () => {
    const header = parseVerbHeader("col-lĭgo (conl-), lēgi, lectum, 3, v. a.", "colligo1");
    assert.equal(header?.conjugation, 3);
    assert.equal(header?.clause, "col-lĭgo, lēgi, lectum, 3");
    assert.equal(conjugationTable(header)?.rows[1]?.cells[0], "colligis");
  });

  // Checks that citation numbers inside a parenthesis are not read as the conjugation number.
  // A citation like 2, 1, 7 would otherwise be taken as the conjugation and give the wrong table.
  it("ignores citation numbers inside the parenthesis", () => {
    const header = parseVerbHeader("bālo (bēlo, Varr. R. R. 2, 1, 7), āvi, ātum, 1, v. n.", "balo");
    assert.equal(header?.conjugation, 1);
    assert.equal(header?.clause, "bālo, āvi, ātum, 1");
  });
});

describe("conjugationTable notes", () => {
  // Checks that a transitive verb gets no impersonal-passive note.
  // The note is only for intransitive verbs, and adding it to transitive ones would be misleading.
  it("leaves the impersonal-passive note off transitive verbs", () => {
    const transitive = conjugationTable(parseVerbHeader("dūco, xi, ctum, 3, v. a.", "duco"));
    assert.equal(transitive?.note, undefined);
  });
});

describe("parseVerbHeader with a parenthesis before the digit", () => {
  // Checks that the conjugation digit after a parenthesis among the principal parts is found (voco is 1).
  // The notes in brackets sit between the parts and the digit, and the parser must skip them.
  it("reads the digit after a parenthesis among the principal parts", () => {
    const header = parseVerbHeader("vŏco, āvi, ātum (inf. vocarier, Plaut. Capt. 5, 4, 27), 1,  and n.", "voco");
    assert.equal(header?.conjugation, 1);
    assert.equal(header?.clause, "vŏco, āvi, ātum, 1");
    assert.equal(conjugationTable(header)?.rows[0]?.cells[0], "voco");
  });

  // Checks that nested parentheses are skipped when reading the principal parts (ruo is 3).
  // Some headers nest brackets, and a simple bracket match would cut the clause in the wrong place.
  it("skips nested parentheses and parts between them", () => {
    const header = parseVerbHeader("rŭo, ŭi, ŭtum (ruiturus, a, um, Ov. M. 4, 459 (al. ruit)), 3, v. n.", "ruo");
    assert.equal(header?.conjugation, 3);
    assert.equal(header?.clause, "rŭo, ŭi, ŭtum, 3");
  });

  // Checks that numbers in a variant reading or citation after the parts are not used, and that a header with no real conjugation marker gives no result.
  // Reading the 4 from al. 4 would conjugate porto as fourth conjugation, so no guess is better than a wrong one.
  it("does not read citation numbers after the principal parts", () => {
    // The 4 and the 3 are a variant reading and a citation; the conjugation is 1, from -āvi.
    const header = parseVerbHeader("porto, āvi, ātum (al. 4), root por-; v. Cic. Fam. 1, 2, 3", "porto");
    assert.equal(header?.conjugation, 1);
    assert.equal(header?.clause, "porto, āvi, ātum");
    // No principal part says which conjugation it is, so nothing is read from the citation.
    assert.equal(parseVerbHeader("zzo (al. 4), root zz-; v. Cic. Fam. 1, 2, 3", "zzo"), null);
  });
});

describe("parseVerbHeader with the infinitive instead of a digit", () => {
  const DO = "do, dĕdi, dătum, dăre (also in a longer form, dănunt = dant, Pac.; cf. Paul. ex Fest. p. 68, 12 Müll.)";

  // Checks that the conjugation is taken from the infinitive when there is no digit (dare is 1, -īre is 4, -ĕre is 3), and that the clause ends at the infinitive.
  // Many headers give the infinitive instead of a number, and those verbs would otherwise have no table.
  it("takes the conjugation from the infinitive and ends the clause there", () => {
    const header = parseVerbHeader(DO, "do1");
    assert.equal(header?.conjugation, 1);
    assert.equal(header?.clause, "do, dĕdi, dătum, dăre");
    assert.equal(parseVerbHeader("aucto, āre", "aucto")?.conjugation, 1);
    assert.equal(parseVerbHeader("vīso, ĕre, 3", "viso")?.conjugation, 3);
    assert.equal(parseVerbHeader("sĕpĕlĭo, īre", "sepelio")?.conjugation, 4);
    assert.equal(parseVerbHeader("augesco, ĕre", "augesco")?.conjugation, 3);
  });

  // Checks that -ēre (second) and -ĕre (third) are told apart by the lemma's ending, whatever length the header marks.
  // Headers mark vowel length inconsistently, but a lemma in -eo is always second conjugation.
  it("tells -ēre from -ĕre by the lemma, whatever vowel length the header marks", () => {
    assert.equal(parseVerbHeader("albĕo, ēre, id.", "albeo")?.conjugation, 2);
    assert.equal(parseVerbHeader("crŭcĭfīgo, ēre", "crucifigo")?.conjugation, 3);
  });

  // Checks that a digit after a parenthesis that comes before the infinitive is still read and the note removed from the clause.
  // This is another bracket position the parser must handle without losing the parts.
  it("keeps a digit that follows a parenthesis ahead of the infinitive", () => {
    const header = parseVerbHeader("būlīmo, āre (rare), āvi, ātum, 1", "bulimo");
    assert.equal(header?.clause, "būlīmo, āre, āvi, ātum, 1");
  });

  // Checks the full conjugation of do: short a (dabam, dare), perfect dedi, the subjunctive dem, the imperative dā, date in its own table, and the infinitives and gerund.
  // Do is a common verb whose short a and subjunctive dem do not follow the regular first-conjugation pattern.
  it("conjugates do with its short a and the perfect dedi", () => {
    const table = conjugationTable(parseVerbHeader(DO, "do1"));
    assert.ok(table);
    // Cells run: indicative active (6 tenses), indicative passive (6), subjunctive active (4), passive (4).
    assert.equal(table.columns.length, 21);
    const cell = (person: number, column: number) => table.rows[person]?.cells[column];
    assert.deepEqual(
      table.rows.map((row) => row.cells[0]),
      ["do", "das", "dat", "damus", "datis", "dant"],
    );
    assert.equal(cell(0, 1), "dabam");
    assert.equal(cell(0, 2), "dabo");
    assert.equal(cell(0, 3), "dedi");
    assert.equal(cell(2, 4), "dederat");
    assert.equal(cell(2, 9), "datus est");
    assert.equal(cell(0, 6), "dor");
    // Present subjunctive is dem, not dam.
    assert.equal(cell(0, 12), "dem");
    assert.equal(cell(0, 13), "darem");
    const forms = Object.fromEntries((table.forms ?? []).map((item) => [item.label, item.value]));
    assert.deepEqual(table.imperative?.rows, [{ label: "Present", cells: ["dā", "date"] }]);
    assert.equal(forms["Imperative"], undefined, "the imperative has its own table");
    assert.equal(forms["Present infinitive"], "dare");
    assert.equal(forms["Future infinitive"], "daturus esse");
    assert.equal(forms["Gerund"], "dandi");
  });

  // Checks that verbs with irregular infinitive headers such as abeo get no generated table.
  // Compounds of eo do not follow any regular conjugation, and a generated table would be wrong.
  it("leaves irregular infinitive headers without a table", () => {
    assert.equal(conjugationTable(parseVerbHeader("ăb-ĕo, ĭvi or ii, ītum, īre", "abeo")), null);
  });
});

describe("conjugationTable for the full regular paradigm", () => {
  function verb(notes: string, key: string) {
    const table = conjugationTable(parseVerbHeader(notes, key));
    assert.ok(table, key);
    const cell = (group: string, tense: string, person = 0) => {
      let column = 0;
      for (const item of table.groups ?? []) {
        if (item.label === group) {
          const index = table.columns.slice(column + 1, column + 1 + item.span).indexOf(tense);
          return index < 0 ? undefined : table.rows[person]?.cells[column + index];
        }
        column += item.span;
      }
      return undefined;
    };
    const form = (label: string) => table.forms?.find((item) => item.label === label)?.value;
    return { table, cell, form };
  }

  // Checks that a verb with abbreviated principal parts (duco, xi, ctum) gets every tense, mood and voice, plus the imperative, participle and future infinitive.
  // This is the full table students rely on, built from the short way the dictionary writes the parts.
  it("builds every tense, mood, and voice from abbreviated principal parts", () => {
    const { table, cell, form } = verb("dūco, xi, ctum, 3", "duco");
    assert.equal(cell("Indicative active", "Present", 1), "ducis");
    assert.equal(cell("Indicative active", "Perfect"), "duxi");
    assert.equal(cell("Indicative active", "Future perfect", 5), "duxerint");
    assert.equal(cell("Indicative passive", "Future", 1), "duceris");
    assert.equal(cell("Indicative passive", "Perfect", 3), "ducti sumus");
    assert.equal(cell("Subjunctive active", "Imperfect"), "ducerem");
    assert.equal(cell("Subjunctive active", "Pluperfect", 2), "duxisset");
    assert.equal(cell("Subjunctive passive", "Present", 5), "ducantur");
    assert.deepEqual(table.imperative?.rows[0]?.cells, ["duc", "ducite"]);
    assert.equal(form("Perfect passive participle"), "ductus, -a, -um");
    assert.equal(form("Future infinitive"), "ducturus esse");
  });

  // Checks that each conjugation follows its own present system (amem, moneam, caperis, caperem, capiendi, audiam, audiri).
  // Present-system endings differ by conjugation, and mixed -io verbs like capio are a known trap.
  it("follows each conjugation's present system", () => {
    assert.equal(verb("ămo, āvi, ātum, 1", "amo").cell("Subjunctive active", "Present"), "amem");
    assert.equal(verb("mŏnĕo, ŭi, ĭtum, 2", "moneo").cell("Subjunctive active", "Present"), "moneam");
    const capio = verb("căpĭo, cēpi, captum, 3", "capio1");
    assert.equal(capio.cell("Indicative passive", "Present", 1), "caperis");
    assert.equal(capio.cell("Subjunctive active", "Imperfect"), "caperem");
    assert.equal(capio.form("Gerund"), "capiendi");
    const audio = verb("audĭo, īvi or ii, itum, 4", "audio");
    assert.equal(audio.cell("Indicative active", "Future"), "audiam");
    assert.equal(audio.form("Present passive infinitive"), "audiri");
  });

  // Checks that the present imperative sits in its own table with long ending vowels marked, including short forms (dic, duc, fac), compounds, the first-conjugation indico, and deponents.
  // Imperatives have exceptions that a single rule would get wrong, and deponents use passive forms.
  it("gives the present imperative in its own table, with the long ending vowels marked", () => {
    const imperative = (notes: string, key: string) => {
      const { table } = verb(notes, key);
      assert.deepEqual(table.imperative?.columns, ["Tense", "you (sg.)", "you (pl.)"], key);
      assert.equal(
        table.forms?.some((item) => item.label === "Imperative"),
        false,
        key,
      );
      return table.imperative?.rows.find((row) => row.label === "Present")?.cells;
    };
    assert.deepEqual(imperative("ămo, āvi, ātum, 1", "amo"), ["amā", "amāte"]);
    assert.deepEqual(imperative("mŏnĕo, ŭi, ĭtum, 2", "moneo"), ["monē", "monēte"]);
    assert.deepEqual(imperative("rĕgo, xi, ctum, 3", "rego"), ["rege", "regite"]);
    assert.deepEqual(imperative("căpĭo, cēpi, captum, 3", "capio1"), ["cape", "capite"]);
    assert.deepEqual(imperative("audĭo, īvi or ii, itum, 4", "audio"), ["audī", "audīte"]);
    // dīc, dūc, fac, and the compounds that keep the simple verb's vowel.
    assert.deepEqual(imperative("dīco, xi, ctum, 3", "dico2"), ["dic", "dicite"]);
    assert.deepEqual(imperative("ad-dūco, xi, ctum, 3", "adduco"), ["adduc", "adducite"]);
    assert.deepEqual(imperative("făcĭo, fēci, factum, 3", "facio"), ["fac", "facite"]);
    assert.deepEqual(imperative("pătĕ-făcĭo, fēci, factum, 3", "patefacio"), ["patefac", "patefacite"]);
    assert.deepEqual(imperative("con-fĭcĭo, fēci, fectum, 3", "conficio"), ["confice", "conficite"]);
    // indĭco, āre "point out" is first conjugation, not a compound of dīco.
    assert.deepEqual(imperative("in-dĭco, āvi, ātum, 1", "indico1"), ["indicā", "indicāte"]);
    // Deponents: passive in form.
    assert.deepEqual(imperative("hortor, ātus, 1", "hortor"), ["hortāre", "hortāminī"]);
    assert.deepEqual(imperative("sĕquor, cūtus, 3", "sequor"), ["sequere", "sequiminī"]);
    assert.deepEqual(imperative("pătĭor, passus, 3", "patior"), ["patere", "patiminī"]);
    assert.deepEqual(imperative("largĭor, ītus, 4", "largior"), ["largīre", "largīminī"]);
  });

  // Checks that abbreviated principal parts are joined to the verb the way Lewis & Short means them, across many patterns (amavi, delevi, mansi, scripsi, constiti, reddidi, egi, inieci and more).
  // The dictionary only writes the changed part of each stem, and each pattern needs a different join.
  it("joins principal parts to the verb the way Lewis & Short abbreviates them", () => {
    const perfect = (notes: string, key: string) => verb(notes, key).cell("Indicative active", "Perfect");
    const participle = (notes: string, key: string) => verb(notes, key).form("Perfect passive participle");
    assert.equal(perfect("ămo, āvi, ātum, 1", "amo"), "amavi");
    assert.equal(perfect("dēlĕo, lēvi, lētum, 2", "deleo"), "delevi");
    assert.equal(perfect("mănĕo, nsi, nsum, 2", "maneo"), "mansi");
    assert.equal(participle("rē-spondĕo, di, sum, 2", "respondeo"), "responsus, -a, -um");
    assert.equal(perfect("scrībo, psi, ptum, 3", "scribo"), "scripsi");
    assert.equal(perfect("flecto, xi, xum, 3", "flecto"), "flexi");
    assert.equal(participle("cŏquo, xi, ctum, 3", "coquo"), "coctus, -a, -um");
    assert.equal(perfect("sentĭo, si, sum, 4", "sentio"), "sensi");
    assert.equal(perfect("con-sisto, stĭti, stĭtum, 3", "consisto"), "constiti");
    assert.equal(perfect("red-do, dĭdi, dĭtum, 3", "reddo"), "reddidi");
    assert.equal(perfect("intellĕgo, exi, ectum, 3", "intellego"), "intellexi");
    assert.equal(perfect("ăpĕrĭo, ĕrŭi, ertum, 4", "aperio"), "aperui");
    assert.equal(perfect("ăgo, ēgi, actum, 3", "ago"), "egi");
    assert.equal(perfect("dĭrĭmo, ēmi, emptum, 3", "dirimo"), "diremi");
    assert.equal(perfect("suspĭcĭo, spexi, spectum, 3", "suspicio1"), "suspexi");
    assert.equal(perfect("īnĭcĭo, jēci, jectum, 3", "inicio"), "inieci");
    assert.equal(perfect("stătŭo, ŭi, ūtum, 3", "statuo"), "statui");
    assert.equal(participle("con-cŭpisco, cŭpīvi or cŭpii, ītum, 3", "concupisco"), "concupitus, -a, -um");
  });

  // Checks that tenses whose principal part is missing are left out, and that a verb with no parts after the present gets only present-system columns.
  // Showing perfect passive forms for timeo, which has no supine, would invent Latin.
  it("leaves out tenses whose principal part is missing", () => {
    const timeo = verb("tĭmĕo, ŭi, 2", "timeo");
    assert.equal(timeo.cell("Indicative active", "Perfect"), "timui");
    assert.equal(timeo.cell("Indicative passive", "Perfect"), undefined);
    assert.equal(timeo.form("Perfect passive participle"), undefined);
    const bare = verb("inter-nĭtĕo, 2", "interniteo");
    assert.equal(bare.table.columns.includes("Perfect"), false);
    assert.equal(bare.cell("Indicative active", "Present", 2), "internitet");
  });

  // Checks that verbs labelled intransitive get no passive groups and a note saying they use the passive only impersonally.
  // A full passive table for fugio would teach forms that are not used.
  it("drops the passive for verbs Lewis & Short labels intransitive and says why", () => {
    const { table } = verb("fŭgĭo, fūgi, fŭgĭtum, 3, v. n.", "fugio");
    assert.deepEqual(
      table.groups?.map((group) => group.label),
      ["Indicative active", "Subjunctive active"],
    );
    assert.match(table.note ?? "", /^Intransitive verbs use the passive only impersonally/);
  });
});
