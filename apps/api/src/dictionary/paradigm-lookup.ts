import { readFileSync } from "node:fs";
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
import { classifyPart, type ParadigmTable, type WordClass } from "./paradigm.ts";
import { ablativeInI, pluraleTantum, thirdDeclensionStem, vocativeInI } from "./noun-stems.ts";
import { candidateRowids } from "./key-index.ts";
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
  /** Characters of Lewis & Short's article. */
  article_length: number | bigint;
};

const CANDIDATE_COLUMNS = `
  SELECT e.entry_key, e.title_orthography, e.title_genitive, e.declension, e.gender,
         e.part_of_speech,
         (SELECT definition FROM curated_definitions d
          WHERE d.entry_key = e.entry_key AND d.rank = 1) AS gloss,
         coalesce(length(e.raw_json), 0) AS article_length
  FROM entries e`;
const candidateByRowid = dictionaryDb.prepare(`${CANDIDATE_COLUMNS} WHERE e.rowid = ?`);
const candidatesBySql = dictionaryDb.prepare(`${CANDIDATE_COLUMNS}
  WHERE lower(e.entry_key) = lower(?)
     OR lower(e.entry_key) GLOB lower(?) || '[0-9]*'
`);

/**
 * Entries whose key is `variant` or `variant` plus a homograph number, case-insensitively (ASCII),
 * in table order. The key index answers without scanning the table; a variant holding a GLOB
 * metacharacter goes to SQLite, which reads it as a pattern.
 */
function candidates(variant: string): EntryRow[] {
  const rowids = candidateRowids(variant);
  if (!rowids) return candidatesBySql.all(variant, variant) as EntryRow[];
  return rowids.flatMap((rowid) => (candidateByRowid.get(rowid) as EntryRow | undefined) ?? []);
}

const CASES = ["Nominative", "Genitive", "Dative", "Accusative", "Ablative", "Vocative"];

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
    .flatMap((variant) => candidates(variant))
    .filter((row) => {
      if (seen.has(row.entry_key)) return false;
      seen.add(row.entry_key);
      return lemmaFromKey(row.entry_key) === query;
    });
  if (rows.length === 0) return null;

  const longest = longestArticle(rows);
  const ranked = rows
    .map((row) => {
      const detail = loadWord(row.entry_key, letterform);
      const table = detail?.table ?? extraTable(row);
      return { row, detail, table };
    })
    .filter((item) => item.detail)
    .sort((left, right) => {
      const score = rank(right, prefer, longest) - rank(left, prefer, longest);
      if (score !== 0) return score;
      return (
        left.row.entry_key.length - right.row.entry_key.length || left.row.entry_key.localeCompare(right.row.entry_key)
      );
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

/**
 * Entries reviewed as the usual word of their spelling where article length says otherwise: edo (eat)
 * has a shorter article than edo (give forth), malum (evil) is only a pointer to malus, and lego
 * (read) is close in length to lego (depute). Shared with the Rust service.
 */
const usualNamesakes = new Set(
  JSON.parse(readFileSync(new URL("./usual-namesakes.json", import.meta.url), "utf8")) as string[],
);

/** The longest article among the common words (not names) that have a gloss. */
function longestArticle(rows: readonly EntryRow[]): number {
  const words = rows.filter((row) => row.gloss?.trim() && !/^[A-Z]/.test(row.entry_key));
  return Math.max(0, ...words.map((row) => Number(row.article_length)));
}

type Ranked = { row: EntryRow; detail: ReturnType<typeof loadWord>; table: ParadigmTable | null };

/** Ranks by the class the word page shows, not the stored part of speech: volo (want) is stored as "adj.adv.". */
function rank({ row, detail, table }: Ranked, prefer: "noun" | "verb", longest: number): number {
  const kind = detail?.word.class;
  let score = 0;
  if (kind === prefer) score += 100;
  else if (kind === "noun" || kind === "verb") score += 20;
  if (table) score += 50;
  // Rare namesakes have a gloss too. One whose article is under half as long as the longest is the
  // less usual word: litus (a smearing) beside litus (shore).
  if (usualNamesakes.has(row.entry_key)) score += 6;
  else if (row.gloss?.trim()) score += 2 * Number(row.article_length) < longest ? 4 : 5;
  return score;
}

function extraTable(row: EntryRow): ParadigmTable | null {
  if (classifyPart(row.part_of_speech) === "noun") return textbookNoun(row);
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
  // Lewis & Short lists alternate genitives ("ūs and i" on domus, "ŏris or ĭnis" on femur);
  // the first is the one the stored declension follows.
  const ending = (row.title_genitive?.trim() ?? "").split(/,?\s+(?:and|or)\s+/)[0]?.trim() ?? "";
  if (!nominative || !ending) return null;

  const plural = pluraleTantum(nominative, ending);
  if (plural) {
    const stem = foldLatin(nominative).slice(0, -plural.strip.length);
    return declinePlural(plural.endings.map((suffix) => stem + foldLatin(suffix)));
  }

  if (/^indecl\.?$/i.test(ending)) return indeclinableNoun(nominative);
  const greek = greekNoun(nominative, ending, declensionNumber(row.declension, ending));
  if (greek) return greek;

  const expanded = expandGenitive(nominative, ending);
  const declension = declensionNumber(row.declension, ending);
  if (!expanded || !declension) return null;

  const nom = foldLatin(nominative);
  const gen = foldLatin(expanded);
  if (!/^[a-z]+$/.test(nom) || !/^[a-z]+$/.test(gen)) return null;
  const neuter = (row.gender?.trim()[0] ?? "").toUpperCase() === "N";

  if (declension === 1 && nom.endsWith("a") && gen.endsWith("ae")) {
    const stem = nom.slice(0, -1);
    return decline(
      stemEndings(stem, ["a", "ae", "ae", "am", "ā", "a"]),
      stemEndings(stem, ["ae", "arum", "is", "as", "is", "ae"]),
    );
  }
  if (declension === 2 && nom.endsWith("us") && gen.endsWith("i")) {
    const stem = nom.slice(0, -2);
    const singular = stemEndings(stem, ["us", "i", "o", "um", "o", "e"]);
    if (vocativeInI(nominative)) singular[5] = `${nom.slice(0, -3)}i`;
    return decline(singular, stemEndings(stem, ["i", "orum", "is", "os", "is", "i"]));
  }
  if (declension === 2 && nom.endsWith("um") && gen.endsWith("i")) {
    const stem = nom.slice(0, -2);
    return decline(
      stemEndings(stem, ["um", "i", "o", "um", "o", "um"]),
      stemEndings(stem, ["a", "orum", "is", "a", "is", "a"]),
    );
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
    const [accusative, ablative] =
      kind === "pure" ? [`${stem}im`, `${stem}i`] : [`${stem}em`, ablativeInI(nominative) ? `${stem}i` : `${stem}e`];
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

const GREEK_FIRST_PLURAL = ["ae", "arum", "is", "as", "is", "ae"] as const;
const GREEK_SECOND_PLURAL = ["i", "orum", "is", "os", "is", "i"] as const;

/**
 * Greek nouns of the first and second declensions, which Latin borrowed with their own
 * endings: acalēphē, ēs (-e, -es, -ae, -en, -e); Acestēs, ae and Aenēas, ae (accusative -en / -an,
 * vocative -e / -a); acanos, i (-os … accusative -on, vocative -e) and acanthion, i (-on).
 * The tail printed after the headword names the pattern; nothing is built from a guess.
 */
function greekNoun(nominative: string, ending: string, declension: number | null): ParadigmTable | null {
  const nom = foldLatin(nominative);
  const gen = foldLatin(ending);
  if (!/^[a-z]{3,}$/.test(nom) || !/^[a-z]+$/.test(gen)) return null;

  const sameAs = (suffix: string, length: number) => nom.length > length && nom.endsWith(suffix);
  if (declension === 1 && gen === "es" && sameAs("e", 1)) {
    const stem = nom.slice(0, -1);
    return decline(
      stemEndings(stem, ["e", "es", "ae", "en", "e", "e"]),
      stemEndings(stem, GREEK_FIRST_PLURAL),
      GREEK_NOTES.firstE,
    );
  }
  if (declension === 1 && gen === "ae" && sameAs("es", 2)) {
    const stem = nom.slice(0, -2);
    return decline(
      stemEndings(stem, ["es", "ae", "ae", "en", "e", "e"]),
      stemEndings(stem, GREEK_FIRST_PLURAL),
      GREEK_NOTES.firstEs,
    );
  }
  if (declension === 1 && gen === "ae" && sameAs("as", 2)) {
    const stem = nom.slice(0, -2);
    return decline(
      stemEndings(stem, ["as", "ae", "ae", "an", "a", "a"]),
      stemEndings(stem, GREEK_FIRST_PLURAL),
      GREEK_NOTES.firstAs,
    );
  }
  if (declension === 2 && (gen === "i" || gen === "ii") && sameAs("os", 2)) {
    const stem = nom.slice(0, -2);
    return decline(
      stemEndings(stem, ["os", "i", "o", "on", "o", "e"]),
      stemEndings(stem, GREEK_SECOND_PLURAL),
      GREEK_NOTES.secondOs,
    );
  }
  if (declension === 2 && (gen === "i" || gen === "ii") && sameAs("on", 2)) {
    const stem = nom.slice(0, -2);
    return decline(
      stemEndings(stem, ["on", "i", "o", "on", "o", "on"]),
      stemEndings(stem, ["a", "orum", "is", "a", "is", "a"]),
      GREEK_NOTES.secondOn,
    );
  }
  return null;
}

const GREEK_NOTES = {
  firstE:
    "A Greek noun of the first declension: the singular ends in -ē, -ēs, -ae, -ēn, -ē. Latin texts often Latinize it (accusative -am, ablative -ā).",
  firstEs:
    "A Greek masculine of the first declension: nominative -ēs, accusative -ēn, ablative and vocative -ē. Latin texts often Latinize it (accusative -am, ablative and vocative -ā).",
  firstAs:
    "A Greek masculine of the first declension: nominative -ās, accusative -ān, ablative and vocative -ā. Latin texts often Latinize the accusative to -am.",
  secondOs:
    "A Greek noun of the second declension: it differs from the Latin -us nouns in the nominative -os, the accusative -on (also written -um) and the vocative -e.",
  secondOn: "A Greek neuter of the second declension: nominative and accusative -on (also written -um in Latin texts).",
} as const;

/** A foreign or Hebrew name with no inflection: one form serves every case. */
function indeclinableNoun(nominative: string): ParadigmTable | null {
  const form = foldLatin(nominative);
  if (!/^[a-z]+$/.test(form)) return null;
  return {
    kind: "declension",
    columns: ["Case", "Singular and plural"],
    rows: CASES.map((label) => ({ label, cells: [form] })),
    note: "Indeclinable: the same form is used in every case and number.",
  };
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

function decline(singular: string[], plural: string[], note?: string): ParadigmTable {
  return {
    kind: "declension",
    columns: ["Case", "Singular", "Plural"],
    rows: CASES.map((label, index) => ({
      label,
      cells: [singular[index] ?? "", plural[index] ?? ""],
    })),
    ...(note ? { note } : {}),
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
