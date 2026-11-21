import { dictionaryDb } from "./db.ts";
import { deriveDeclension, expandGenitive } from "./daily.ts";
import {
  DEFAULT_LATIN_LETTERFORM,
  foldLatin,
  ijKeyVariants,
  lemmaFromKey,
  normalizeSearch,
  type LatinLetterform,
} from "./latin.ts";
import {
  classifyPart,
  type ParadigmTable,
  type WordClass,
} from "./paradigm.ts";
import { pluraleTantum, thirdDeclensionStem, vocativeInI } from "./noun-stems.ts";
import { loadWord } from "./word.ts";

export type ParadigmHit = {
  ok: true;
  word: {
    key: string;
    headword: string;
    principal: string | null;
    class: WordClass;
    gloss: string | null;
    declension: number | null;
    conjugation: number | null;
  };
  table: ParadigmTable | null;
};

type EntryRow = {
  entry_key: string;
  title_orthography: string | null;
  title_genitive: string | null;
  declension: number | bigint | null;
  gender: string | null;
  part_of_speech: string | null;
  gloss: string | null;
};

const candidates = dictionaryDb.prepare(`
  SELECT e.entry_key, e.title_orthography, e.title_genitive, e.declension, e.gender,
         e.part_of_speech,
         (SELECT definition FROM curated_definitions d
          WHERE d.entry_key = e.entry_key AND d.rank = 1) AS gloss
  FROM entries e
  WHERE lower(e.entry_key) = lower(?)
     OR lower(e.entry_key) GLOB lower(?) || '[0-9]*'
`);

const CASES = ["Nominative", "Genitive", "Dative", "Accusative", "Ablative", "Vocative"];
const PERSONS = ["I", "you (sg.)", "he, she, it", "we", "you (pl.)", "they"];

/** Exact Latin headword from the Lewis & Short file, with a paradigm table when one can be built. */
export function lookupParadigm(
  raw: string,
  prefer: "noun" | "verb",
  letterform: LatinLetterform = DEFAULT_LATIN_LETTERFORM,
): ParadigmHit | null {
  const query = normalizeSearch(raw);
  if (!query) return null;

  const seen = new Set<string>();
  const rows = ijKeyVariants(query)
    .flatMap((variant) => candidates.all(variant, variant) as EntryRow[])
    .filter((row) => {
      if (seen.has(row.entry_key)) return false;
      seen.add(row.entry_key);
      return lemmaFromKey(row.entry_key) === query;
    });
  if (rows.length === 0) return null;

  const ranked = rows
    .map((row) => {
      const detail = loadWord(row.entry_key, letterform);
      const table = detail?.table ?? extraTable(row);
      return { row, detail, table };
    })
    .filter((item) => item.detail)
    .sort((left, right) => {
      const score = rank(right.row, right.table, prefer) - rank(left.row, left.table, prefer);
      if (score !== 0) return score;
      return left.row.entry_key.length - right.row.entry_key.length
        || left.row.entry_key.localeCompare(right.row.entry_key);
    });

  const best = ranked[0];
  if (!best?.detail) return null;
  const word = best.detail.word;
  return {
    ok: true,
    word: {
      key: word.key,
      headword: word.headword,
      principal: word.principal,
      class: word.class,
      gloss: word.gloss,
      declension: word.declension,
      conjugation: word.conjugation,
    },
    table: best.table,
  };
}

function rank(row: EntryRow, table: ParadigmTable | null, prefer: "noun" | "verb"): number {
  const kind = classifyPart(row.part_of_speech);
  let score = 0;
  if (kind === prefer) score += 100;
  else if (kind === "noun" || kind === "verb") score += 20;
  if (table) score += 50;
  if (row.gloss?.trim()) score += 5;
  return score;
}

function extraTable(row: EntryRow): ParadigmTable | null {
  if (classifyPart(row.part_of_speech) === "noun") return textbookNoun(row);
  if (lemmaFromKey(row.entry_key) === "sum") return sumTable();
  return null;
}

/** Paradigm table from entry metadata only (safe to call from loadWord). */
export function paradigmTableFromEntry(row: {
  entry_key: string;
  part_of_speech: string | null;
  title_orthography: string | null;
  title_genitive: string | null;
  declension: number | bigint | null;
  gender: string | null;
}): ParadigmTable | null {
  return extraTable(row as EntryRow);
}

function textbookNoun(row: EntryRow): ParadigmTable | null {
  const nominative = (row.title_orthography?.trim() || lemmaFromKey(row.entry_key)).replace(/-/g, "");
  const ending = row.title_genitive?.trim() ?? "";
  if (!nominative || !ending) return null;

  const plural = pluraleTantum(nominative, ending);
  if (plural) {
    const stem = foldLatin(nominative).slice(0, -plural.strip.length);
    return declinePlural(plural.endings.map((suffix) => stem + foldLatin(suffix)));
  }

  const expanded = expandGenitive(nominative, ending);
  const declension = declensionNumber(row.declension, ending);
  if (!expanded || !declension) return null;

  const nom = foldLatin(nominative);
  const gen = foldLatin(expanded);
  if (!/^[a-z]+$/.test(nom) || !/^[a-z]+$/.test(gen)) return null;
  const neuter = (row.gender?.trim()[0] ?? "").toUpperCase() === "N";

  if (declension === 1 && nom.endsWith("a") && gen.endsWith("ae")) {
    const stem = nom.slice(0, -1);
    return decline(stemEndings(stem, ["a", "ae", "ae", "am", "ā", "a"]), stemEndings(stem, ["ae", "arum", "is", "as", "is", "ae"]));
  }
  if (declension === 2 && nom.endsWith("us") && gen.endsWith("i")) {
    const stem = nom.slice(0, -2);
    const singular = stemEndings(stem, ["us", "i", "o", "um", "o", "e"]);
    if (vocativeInI(nominative)) singular[5] = `${nom.slice(0, -3)}i`;
    return decline(singular, stemEndings(stem, ["i", "orum", "is", "os", "is", "i"]));
  }
  if (declension === 2 && nom.endsWith("um") && gen.endsWith("i")) {
    const stem = nom.slice(0, -2);
    return decline(stemEndings(stem, ["um", "i", "o", "um", "o", "um"]), stemEndings(stem, ["a", "orum", "is", "a", "is", "a"]));
  }
  if (declension === 2 && (nom.endsWith("er") || nom.endsWith("ir")) && gen.endsWith("i")) {
    const stem = gen.slice(0, -1);
    return decline(
      [nom, gen, `${stem}o`, `${stem}um`, `${stem}o`, nom],
      stemEndings(stem, ["i", "orum", "is", "os", "is", "i"]),
    );
  }
  if (declension === 3 && gen.endsWith("is") && gen.length > 2) {
    const stem = gen.slice(0, -2);
    const kind = thirdDeclensionStem(nominative, expanded, row.gender);
    const genPl = kind === "consonant" ? `${stem}um` : `${stem}ium`;
    if (neuter && kind === "pure") {
      return decline(
        [nom, gen, `${stem}i`, nom, `${stem}i`, nom],
        [`${stem}ia`, genPl, `${stem}ibus`, `${stem}ia`, `${stem}ibus`, `${stem}ia`],
      );
    }
    if (neuter) {
      return decline(
        [nom, gen, `${stem}i`, nom, `${stem}e`, nom],
        [`${stem}a`, genPl, `${stem}ibus`, `${stem}a`, `${stem}ibus`, `${stem}a`],
      );
    }
    const [accusative, ablative] = kind === "pure" ? [`${stem}im`, `${stem}i`] : [`${stem}em`, `${stem}e`];
    return decline(
      [nom, gen, `${stem}i`, accusative, ablative, nom],
      [`${stem}es`, genPl, `${stem}ibus`, `${stem}es`, `${stem}ibus`, `${stem}es`],
    );
  }
  if (declension === 4 && nom.endsWith("us")) {
    const stem = nom.slice(0, -2);
    if (neuter) {
      return decline(
        [nom, nom, `${stem}u`, nom, `${stem}u`, nom],
        [`${stem}ua`, `${stem}uum`, `${stem}ibus`, `${stem}ua`, `${stem}ibus`, `${stem}ua`],
      );
    }
    return decline(
      [nom, `${stem}us`, `${stem}ui`, `${stem}um`, `${stem}u`, nom],
      [`${stem}us`, `${stem}uum`, `${stem}ibus`, `${stem}us`, `${stem}ibus`, `${stem}us`],
    );
  }
  if (declension === 4 && neuter && nom.endsWith("u") && gen.endsWith("us")) {
    const stem = nom.slice(0, -1);
    return decline(
      [nom, `${stem}us`, nom, nom, nom, nom],
      [`${stem}ua`, `${stem}uum`, `${stem}ibus`, `${stem}ua`, `${stem}ibus`, `${stem}ua`],
    );
  }
  if (declension === 5 && nom.endsWith("es") && gen.endsWith("ei")) {
    const stem = nom.slice(0, -2);
    return decline(
      [nom, gen, gen, `${stem}em`, `${stem}e`, nom],
      [nom, `${stem}erum`, `${stem}ebus`, nom, `${stem}ebus`, nom],
    );
  }
  return null;
}

function declensionNumber(stored: number | bigint | null, genitive: string): number | null {
  const value = typeof stored === "bigint" ? Number(stored) : stored;
  if (value === 1 || value === 2 || value === 3 || value === 4 || value === 5) return value;
  const derived = deriveDeclension(genitive);
  if (derived === "I") return 1;
  if (derived === "II") return 2;
  if (derived === "III") return 3;
  if (derived === "IV") return 4;
  if (derived === "V") return 5;
  return null;
}

function sumTable(): ParadigmTable {
  const present = ["sum", "es", "est", "sumus", "estis", "sunt"];
  const imperfect = ["eram", "eras", "erat", "eramus", "eratis", "erant"];
  const future = ["ero", "eris", "erit", "erimus", "eritis", "erunt"];
  return {
    kind: "conjugation",
    columns: ["Person", "Present", "Imperfect", "Future"],
    rows: PERSONS.map((label, index) => ({
      label,
      cells: [present[index] ?? "", imperfect[index] ?? "", future[index] ?? ""],
    })),
  };
}

function decline(singular: string[], plural: string[]): ParadigmTable {
  return {
    kind: "declension",
    columns: ["Case", "Singular", "Plural"],
    rows: CASES.map((label, index) => ({
      label,
      cells: [singular[index] ?? "", plural[index] ?? ""],
    })),
  };
}

/** Table for a plural-only noun: no singular column. */
function declinePlural(plural: string[]): ParadigmTable {
  return {
    kind: "declension",
    columns: ["Case", "Plural"],
    rows: CASES.map((label, index) => ({ label, cells: [plural[index] ?? ""] })),
  };
}

function stemEndings(stem: string, suffixes: readonly string[]): string[] {
  return suffixes.map((suffix) => stem + suffix);
}
