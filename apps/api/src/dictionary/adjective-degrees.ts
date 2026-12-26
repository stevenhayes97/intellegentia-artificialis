import { foldLatin } from "./latin.ts";
import { dropMarkedSuffix } from "./marked-latin.ts";
import {
  PRONOMINAL_ADJECTIVES,
  expandAdjectiveGenitive,
  keepsE,
  resolveAdjectivePattern,
  type ParadigmTable,
} from "./paradigm.ts";

export type AdjectiveDegrees = {
  /** null when the dictionary shows no comparative for this adjective. */
  comparative: ParadigmTable | null;
  /** null when the dictionary shows no superlative for this adjective. */
  superlative: ParadigmTable | null;
};

type Irregular = { comparative: string; neuter: string; superlative: string };

/** Suppletive degrees, keyed by Lewis & Short entry key. Superlative is the stem before -us. */
const IRREGULAR_DEGREES: Record<string, Irregular> = {
  bonus: { comparative: "melior", neuter: "melius", superlative: "optim" },
  malus1: { comparative: "peior", neuter: "peius", superlative: "pessim" },
  malus: { comparative: "peior", neuter: "peius", superlative: "pessim" },
  magnus1: { comparative: "maior", neuter: "maius", superlative: "maxim" },
  magnus: { comparative: "maior", neuter: "maius", superlative: "maxim" },
  parvus: { comparative: "minor", neuter: "minus", superlative: "minim" },
  // vetustus lends its comparative; the superlative is that of the old form veter (Allen & Greenough 125).
  vetus: { comparative: "vetustior", neuter: "vetustius", superlative: "veterrim" },
};

/**
 * Adjectives whose regular degrees would be spelled like another word's, which is the one Lewis &
 * Short quotes: expertissimus is from expertus, quietior from quietus, violentior from violentus,
 * principiorum from principium; perpetior and copior are verbs.
 */
const OTHER_WORDS_DEGREES = new Set([
  "cops",
  "expers",
  "inquies2",
  "mundicors",
  "nitens2",
  "opulens",
  "perpes",
  "princeps1",
  "quies2",
  "violens",
]);

/** -lis adjectives whose superlative is -limus (facillimus), not -lissimus. */
const LIMUS_ADJECTIVES = new Set(["facilis", "difficilis", "similis", "dissimilis", "gracilis", "humilis"]);

/**
 * Compounds of dico, facio and volo compare on the participle stem: maledicentior,
 * magnificentissimus, benevolentior (Allen & Greenough 127). The vowel before -dicus tells
 * them from pudicus, mendicus and modicus, which are regular.
 */
export function comparesInEnt(word: string): boolean {
  return /(?:[ei]dic|fic|vol)us$/.test(word);
}

/**
 * The page shows mirificus with its only classical superlative, Terence's mirificissimus;
 * mirificentissimus is quoted only from Augustine. The form recognizer accepts both.
 */
function showsEntDegrees(word: string): boolean {
  return comparesInEnt(word) && word !== "mirificus";
}

const CASES = ["Nominative", "Genitive", "Dative", "Accusative", "Ablative", "Vocative"];
const COLUMNS = ["Case", "M. sg.", "F. sg.", "N. sg.", "M. pl.", "F. pl.", "N. pl."];

export type DegreeOptions = {
  /** Whether a generated form is attested in the dictionary; defaults to accepting every form. */
  isAttested?: (form: string) => boolean;
};

/**
 * Comparative and superlative tables for an adjective, with long vowels marked. Regular
 * formation (stem + -ior/-ius, stem + -issimus; -er adjectives take -rimus; the six -lis
 * adjectives take -limus; -dicus, -ficus and -volus take -entior, -entissimus) plus a few
 * suppletive pairs. A degree is omitted unless the
 * dictionary attests it, and pronominal adjectives take none. Returns null when neither degree
 * remains.
 */
export function adjectiveDegreeTables(
  entry: {
    declension: number | null;
    orthography: string | null;
    /** As the dictionary prints it (īcis; cris, cre): third-declension adjectives compare on its stem. */
    genitive?: string | null;
    mainNotes?: string | null;
    key?: string;
  },
  options: DegreeOptions = {},
): AdjectiveDegrees | null {
  const key = entry.key ?? "";
  if (PRONOMINAL_ADJECTIVES.has(key) || OTHER_WORDS_DEGREES.has(key)) return null;

  const base = degreeBase(entry, key);
  if (!base) return null;
  const { word } = base;

  const irregular = IRREGULAR_DEGREES[key];
  let comparative: ParadigmTable;
  let superlative: ParadigmTable;
  if (irregular) {
    comparative = comparativeTable(irregular.comparative, irregular.neuter);
    superlative = superlativeTable(irregular.superlative);
  } else {
    comparative = comparativeTable(`${base.comparative}ior`, `${base.comparative}ius`);
    superlative = superlativeTable(base.superlative);
  }

  const isAttested = options.isAttested ?? (() => true);
  // A neuter in -ius also spells proper names (Novius) and adverbs, and a genitive in -iorum
  // also belongs to nouns in -ium (maleficiorum, from maleficium), so only the other forms
  // count as evidence that the adjective itself is compared. Nothing else is spelled like
  // honorificentius.
  const ambiguous = (cell: string) => !showsEntDegrees(word) && /(?:ius|iorum)$/.test(foldLatin(cell));
  const attested = (table: ParadigmTable) =>
    table.rows.some((row) => row.cells.some((cell) => !ambiguous(cell) && isAttested(cell)));
  const kept: AdjectiveDegrees = {
    comparative: irregular || attested(comparative) ? comparative : null,
    superlative: irregular || attested(superlative) ? superlative : null,
  };
  return kept.comparative || kept.superlative ? kept : null;
}

type DegreeBase = { word: string; comparative: string; superlative: string };

/** The unmarked masculine, with the marked stems before -ior/-ius and before -us of the superlative. */
function degreeBase(
  entry: {
    declension: number | null;
    orthography: string | null;
    genitive?: string | null;
    mainNotes?: string | null;
  },
  key: string,
): DegreeBase | null {
  const { declension } = entry;
  const resolved = resolveAdjectivePattern(entry.mainNotes ?? null, key, declension, entry.orthography);
  const fits =
    resolved?.pattern === "aum"
      ? declension === null || declension === 1 || declension === 2
      : declension === null || declension === 3;
  if (resolved && fits) {
    const word = foldLatin(resolved.masculine);
    const stems = /^[a-z]+$/.test(word) ? regularStems(resolved.masculine, word, resolved.keepsE) : null;
    return stems && { word, ...stems };
  }
  return declension === 3 ? thirdDeclensionBase(entry.orthography, entry.genitive ?? null) : null;
}

/**
 * Third-declension adjectives named by their genitive: fēlīcior, fēlīcissimus; ācrior, ācerrimus;
 * pauperior, pauperrimus. A headword that is itself a comparative (superior) has no further degrees.
 */
function thirdDeclensionBase(orthography: string | null, genitive: string | null): DegreeBase | null {
  const masculine = orthography?.trim().replace(/-/g, "") ?? "";
  const word = foldLatin(masculine);
  const fragment = genitive?.split(",")[0]?.trim() ?? "";
  if (!/^[a-z]+$/.test(word) || !fragment || word.endsWith("ior")) return null;
  const stem = dropMarkedSuffix(expandAdjectiveGenitive(masculine, fragment) ?? "", "is");
  if (!stem) return null;
  const superlative = word.endsWith("er") ? `${masculine}rim` : `${stem}issim`;
  return { word, comparative: stem, superlative };
}

/** Marked stems before -ior/-ius and before -us of the superlative. */
function regularStems(
  masculine: string,
  word: string,
  keepE: boolean | undefined,
): { comparative: string; superlative: string } | null {
  if (showsEntDegrees(word)) {
    // -dicus has a short i, but its degrees have the long i of dīcēns.
    const dicus = word.endsWith("dicus") ? dropMarkedSuffix(masculine, "icus") : null;
    const stem = dicus ? `${dicus}īc` : dropMarkedSuffix(masculine, "us");
    return stem ? { comparative: `${stem}ent`, superlative: `${stem}entissim` } : null;
  }
  if (word.endsWith("us") || word.endsWith("is")) {
    const stem = dropMarkedSuffix(masculine, word.slice(-2));
    if (!stem) return null;
    return { comparative: stem, superlative: `${stem}${LIMUS_ADJECTIVES.has(word) ? "lim" : "issim"}` };
  }
  if (word.endsWith("er")) {
    const stem = (keepE ?? keepsE(word)) ? masculine : `${dropMarkedSuffix(masculine, "er") ?? ""}r`;
    return { comparative: stem, superlative: `${masculine}rim` };
  }
  return null;
}

/** Comparatives decline like third-declension consonant stems: -or/-us, -ōris, -ōrī, -ōrem, -ōre. */
function comparativeTable(masculine: string, neuter: string): ParadigmTable {
  const base = masculine.slice(0, -2);
  const ending = (suffixes: string[]) => suffixes.map((suffix) => `${base}${suffix}`);
  const mfSingular = [masculine, ...ending(["ōris", "ōrī", "ōrem", "ōre"]), masculine];
  const nSingular = [neuter, ...ending(["ōris", "ōrī"]), neuter, ...ending(["ōre"]), neuter];
  const mfPlural = ending(["ōrēs", "ōrum", "ōribus", "ōrēs", "ōribus", "ōrēs"]);
  const nPlural = ending(["ōra", "ōrum", "ōribus", "ōra", "ōribus", "ōra"]);
  return gendersTable(mfSingular, mfSingular, nSingular, mfPlural, mfPlural, nPlural);
}

/** Superlatives decline like bonus, -a, -um. */
function superlativeTable(stem: string): ParadigmTable {
  const ending = (suffixes: string[]) => suffixes.map((suffix) => `${stem}${suffix}`);
  return gendersTable(
    ending(["us", "ī", "ō", "um", "ō", "e"]),
    ending(["a", "ae", "ae", "am", "ā", "a"]),
    ending(["um", "ī", "ō", "um", "ō", "um"]),
    ending(["ī", "ōrum", "īs", "ōs", "īs", "ī"]),
    ending(["ae", "ārum", "īs", "ās", "īs", "ae"]),
    ending(["a", "ōrum", "īs", "a", "īs", "a"]),
  );
}

function gendersTable(
  mSg: string[],
  fSg: string[],
  nSg: string[],
  mPl: string[],
  fPl: string[],
  nPl: string[],
): ParadigmTable {
  return {
    kind: "declension",
    columns: COLUMNS,
    rows: CASES.map((label, index) => ({
      label,
      cells: [mSg[index], fSg[index], nSg[index], mPl[index], fPl[index], nPl[index]].map((cell) => cell ?? ""),
    })),
  };
}
