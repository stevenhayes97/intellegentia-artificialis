import { foldLatin } from "./latin.ts";
import { dropMarkedSuffix } from "./marked-latin.ts";
import {
  PRONOMINAL_ADJECTIVES,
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
};

/** -lis adjectives whose superlative is -limus (facillimus), not -lissimus. */
const LIMUS_ADJECTIVES = new Set(["facilis", "difficilis", "similis", "dissimilis", "gracilis", "humilis"]);

const CASES = ["Nominative", "Genitive", "Dative", "Accusative", "Ablative", "Vocative"];
const COLUMNS = ["Case", "M. sg.", "F. sg.", "N. sg.", "M. pl.", "F. pl.", "N. pl."];

export type DegreeOptions = {
  /** Whether a generated form is attested in the dictionary; defaults to accepting every form. */
  isAttested?: (form: string) => boolean;
};

/**
 * Comparative and superlative tables for an adjective, with long vowels marked. Regular
 * formation (stem + -ior/-ius, stem + -issimus; -er adjectives take -rimus; the six -lis
 * adjectives take -limus) plus a few suppletive pairs. A degree is omitted unless the
 * dictionary attests it, and pronominal adjectives take none. Returns null when neither degree
 * remains.
 */
export function adjectiveDegreeTables(
  entry: {
    declension: number | null;
    orthography: string | null;
    mainNotes?: string | null;
    key?: string;
  },
  options: DegreeOptions = {},
): AdjectiveDegrees | null {
  const key = entry.key ?? "";
  if (PRONOMINAL_ADJECTIVES.has(key)) return null;

  const resolved = resolveAdjectivePattern(entry.mainNotes ?? null, key, entry.declension, entry.orthography);
  if (!resolved) return null;
  const word = foldLatin(resolved.masculine);
  if (!/^[a-z]+$/.test(word)) return null;
  if (resolved.pattern === "aum" && entry.declension !== null && entry.declension !== 1 && entry.declension !== 2) {
    return null;
  }
  if (resolved.pattern === "three-e" && entry.declension !== null && entry.declension !== 3) return null;

  const irregular = IRREGULAR_DEGREES[key];
  let comparative: ParadigmTable;
  let superlative: ParadigmTable;
  if (irregular) {
    comparative = comparativeTable(irregular.comparative, irregular.neuter);
    superlative = superlativeTable(irregular.superlative);
  } else {
    const stems = regularStems(resolved.masculine, word, resolved.keepsE);
    if (!stems) return null;
    comparative = comparativeTable(`${stems.comparative}ior`, `${stems.comparative}ius`);
    superlative = superlativeTable(stems.superlative);
  }

  const isAttested = options.isAttested ?? (() => true);
  // A bare neuter comparative in -ius also spells proper names (Novius) and adverbs, so only
  // the other forms count as evidence that the adjective itself is compared.
  const attested = (table: ParadigmTable) =>
    table.rows.some((row) => row.cells.some((cell) => !/ius$/.test(foldLatin(cell)) && isAttested(cell)));
  const kept: AdjectiveDegrees = {
    comparative: irregular || attested(comparative) ? comparative : null,
    superlative: irregular || attested(superlative) ? superlative : null,
  };
  return kept.comparative || kept.superlative ? kept : null;
}

/** Marked stems before -ior/-ius and before -us of the superlative. */
function regularStems(
  masculine: string,
  word: string,
  keepE: boolean | undefined,
): { comparative: string; superlative: string } | null {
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
