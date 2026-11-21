import { foldLatin, lemmaFromKey } from "./latin.ts";
import { vocativeInI } from "./noun-stems.ts";

export type WordClass = "noun" | "verb" | "adjective" | "other";

export type ParadigmTable = {
  kind: "declension" | "conjugation";
  columns: string[];
  rows: Array<{ label: string; cells: string[] }>;
  /** Header cells spanning the columns after the first, e.g. "Indicative active" over six tenses. */
  groups?: Array<{ label: string; span: number }>;
  /** Forms outside the person grid: infinitives, imperatives, participles. */
  forms?: Array<{ label: string; value: string }>;
  note?: string;
};

export type VerbHeader = {
  clause: string;
  conjugation: number;
  lemma: string;
  presentHasAlternate: boolean;
  /** Lewis & Short labels the verb `v. n.` right after the conjugation digit. */
  intransitive?: boolean;
};

export type AdjectiveHeader = {
  clause: string;
  lemma: string;
  masculine: string;
  pattern: "aum" | "three-e";
};

const CASES = ["Nominative", "Genitive", "Dative", "Accusative", "Ablative", "Vocative"];
const PERSONS = ["I", "you (sg.)", "he, she, it", "we", "you (pl.)", "they"];

const IRREGULARS = new Set(["sum", "eo", "fero", "volo", "nolo", "malo", "fio"]);

const FIRST = [
  ["o", "as", "at", "amus", "atis", "ant"],
  ["abam", "abas", "abat", "abamus", "abatis", "abant"],
  ["abo", "abis", "abit", "abimus", "abitis", "abunt"],
] as const;

const SECOND = [
  ["eo", "es", "et", "emus", "etis", "ent"],
  ["ebam", "ebas", "ebat", "ebamus", "ebatis", "ebant"],
  ["ebo", "ebis", "ebit", "ebimus", "ebitis", "ebunt"],
] as const;

const THIRD = [
  ["o", "is", "it", "imus", "itis", "unt"],
  ["ebam", "ebas", "ebat", "ebamus", "ebatis", "ebant"],
  ["am", "es", "et", "emus", "etis", "ent"],
] as const;

const IO = [
  ["io", "is", "it", "imus", "itis", "iunt"],
  ["iebam", "iebas", "iebat", "iebamus", "iebatis", "iebant"],
  ["iam", "ies", "iet", "iemus", "ietis", "ient"],
] as const;

export function classifyPart(partOfSpeech: string | null): WordClass {
  const raw = partOfSpeech?.trim() ?? "";
  if (!raw) return "other";
  const lower = raw.toLowerCase();
  if (lower === "noun" || lower.startsWith("noun")) return "noun";
  if (lower === "adjective" || lower.startsWith("adj")) return "adjective";
  if (lower === "verb" || lower.startsWith("verb")) return "verb";
  if (/^v\. (?:a|n|dep|freq|inch|impers)/.test(lower)) return "verb";
  return "other";
}

/** `…, 1, v. n.`: the label right after the digit says the verb is intransitive. */
const INTRANSITIVE_LABEL = /^\s*,?\s*v\.\s*n\./;

/**
 * Principal-part clause when `main_notes` opens with the lemma and a conjugation digit.
 * `audĭo, īvi or ii, itum, 4` keeps the "or" in the perfect; that is not an alternate present.
 */
export function parseVerbHeader(notes: string | null, key: string): VerbHeader | null {
  const trimmed = notes?.trim() ?? "";
  const lemma = lemmaFromKey(key);
  if (!trimmed || !lemma) return null;

  const { loose, indexAt } = loosen(trimmed, 220);
  if (!loose.startsWith(lemma)) return null;

  const masked = maskLemmaParenthesis(loose, lemma);
  const head = masked.loose.split("(")[0] ?? loose;
  const match = /,\s*([1-4])(?=\s*(?:,|$))/.exec(head);
  let conjugation: number;
  let looseEnd: number;
  if (match && match.index !== undefined) {
    conjugation = Number(match[1]);
    looseEnd = match.index + match[0].length;
  } else {
    // The digit may follow a parenthesis further along; failing that, the principal
    // parts may end with the infinitive and no digit (`do, dedi, datum, dare`).
    const pastParentheses = parseVerbHeaderPastParentheses(trimmed, lemma);
    if (pastParentheses) return pastParentheses;
    const found = infinitiveConjugation(head, lemma);
    if (!found) return null;
    ({ conjugation, looseEnd } = found);
  }
  const origin = indexAt(looseEnd - 1);
  if (origin == null) return null;

  // Drop the parenthesis after the lemma from the clause: it holds spelling
  // variants and editors' names, not principal parts.
  const parenStart = masked.span ? indexAt(masked.span[0]) : null;
  const parenEnd = masked.span ? indexAt(masked.span[1]) : null;
  const clause =
    parenStart != null && parenEnd != null
      ? trimmed.slice(0, parenStart) + trimmed.slice(parenEnd, origin + 1)
      : trimmed.slice(0, origin + 1);

  const first = head.slice(0, head.indexOf(","));
  return {
    clause: clause.trim(),
    conjugation,
    lemma,
    presentHasAlternate: first.includes(" or "),
    intransitive: INTRANSITIVE_LABEL.test(trimmed.slice(origin + 1)),
  };
}

/**
 * Some headers end the principal parts with the infinitive and no digit:
 * `do, dĕdi, dătum, dăre`, `aucto, āre`, `albĕo, ēre`. The infinitive (a bare ending or
 * the whole word) names the conjugation. Vowel length is not trusted (a few headers
 * carry stray marks): -ere belongs to the 2nd conjugation exactly when the lemma ends in
 * -eo. `looseEnd` is one past the infinitive's last letter in `head`.
 */
function infinitiveConjugation(head: string, lemma: string): { conjugation: number; looseEnd: number } | null {
  const part = String.raw`[^,.;:()\[\]]{1,30}`;
  const match = new RegExp(
    String.raw`^${escapeRegExp(lemma)}\s*(?:,${part}){0,3}?,\s*[a-z]{0,12}?([aei])re(?=\s*(?:,|$))`,
  ).exec(head);
  if (!match) return null;

  const vowel = match[1];
  const conjugation = vowel === "a" ? 1 : vowel === "i" ? 4 : lemma.endsWith("eo") ? 2 : 3;
  return { conjugation, looseEnd: match.index + match[0].length };
}

/**
 * Fallback for headers whose digit comes after a parenthesis that is not right
 * after the lemma: `vŏco, āvi, ātum (inf. vocarier, Plaut. …), 1, v. a.` or
 * `dūco, xi, ctum (imp. duc; …), 3`. Every balanced parenthesis is skipped, and
 * the digit must follow the lemma within four short principal parts, so
 * citation numbers later in the article are never read as the conjugation.
 * The skipped parentheses are left out of the clause.
 */
function parseVerbHeaderPastParentheses(trimmed: string, lemma: string): VerbHeader | null {
  const { loose, indexAt } = loosen(trimmed, 900);
  if (!loose.startsWith(lemma)) return null;

  // Loose indices kept once balanced parentheses are removed; stop at one that never closes.
  const kept: number[] = [];
  const spans: Array<[number, number]> = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < loose.length; i += 1) {
    const ch = loose[i];
    if (ch === "(") {
      if (depth === 0) start = i;
      depth += 1;
    } else if (ch === ")" && depth > 0) {
      depth -= 1;
      if (depth === 0) spans.push([start, i + 1]);
    } else if (depth === 0) {
      kept.push(i);
    }
  }
  // Text inside a parenthesis that never closes is not kept either.
  if (!spans.length) return null;
  const compact = kept.map((i) => loose[i]).join("");

  const part = String.raw`[^,.;:()\[\]]{1,30}`;
  const match = new RegExp(String.raw`^${escapeRegExp(lemma)}\s*(?:,${part}){0,4}?,\s*([1-4])(?=\s*(?:,|$))`).exec(compact);
  if (!match) return null;

  const digitLoose = kept[match[0].length - 1];
  const origin = indexAt(digitLoose);
  if (origin == null) return null;

  let clause = "";
  let from = 0;
  for (const [a, b] of spans) {
    const spanStart = indexAt(a);
    const spanEnd = indexAt(b) ?? trimmed.length;
    if (spanStart == null || spanStart > origin) break;
    clause += trimmed.slice(from, spanStart);
    from = spanEnd;
  }
  clause += trimmed.slice(from, origin + 1);
  clause = clause.replace(/\s+,/g, ",").replace(/\s{2,}/g, " ").trim();

  const first = compact.slice(0, compact.indexOf(","));
  return {
    clause,
    conjugation: Number(match[1]),
    lemma,
    presentHasAlternate: first.includes(" or "),
    intransitive: INTRANSITIVE_LABEL.test(trimmed.slice(origin + 1)),
  };
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Principal-part clause when `main_notes` opens with the lemma and an adjective ending marker.
 * `bellus, a, um` and `fortis, e` are the common patterns.
 */
export function parseAdjectiveHeader(notes: string | null, key: string): AdjectiveHeader | null {
  const trimmed = notes?.trim() ?? "";
  const lemma = lemmaFromKey(key);
  if (!trimmed || !lemma) return null;

  const { loose, indexAt } = loosen(trimmed, 220);
  if (!loose.startsWith(lemma)) return null;

  const head = loose.split("(")[0] ?? loose;
  const masculine = masculineFromNotes(trimmed, lemma);
  if (!masculine) return null;

  const aum = /,\s*a,?\s*um(?=[\s,;:]|$)/.exec(head);
  if (aum && aum.index !== undefined) {
    const origin = indexAt(aum.index + aum[0].length - 1);
    const clause = origin == null ? trimmed : trimmed.slice(0, origin + 1).trim();
    return { clause, lemma, masculine, pattern: "aum" };
  }

  const threeE = /,\s*e(?=[\s,;:]|$)/.exec(head);
  if (threeE && threeE.index !== undefined) {
    const origin = indexAt(threeE.index + threeE[0].length - 1);
    const clause = origin == null ? trimmed : trimmed.slice(0, origin + 1).trim();
    return { clause, lemma, masculine, pattern: "three-e" };
  }

  return null;
}

export function declensionTable(entry: {
  className: WordClass;
  declension: number | null;
  gender: string | null;
  orthography: string | null;
  genitive: string | null;
  mainNotes?: string | null;
  key?: string;
}): ParadigmTable | null {
  if (entry.className === "adjective") {
    return adjectiveDeclensionTable(entry);
  }
  if (entry.className !== "noun") return null;
  if (entry.declension !== 1 && entry.declension !== 2) return null;

  const orthography = entry.orthography?.trim() ?? "";
  const genitive = foldLatin(entry.genitive?.trim() ?? "");
  if (!orthography || /[\s-]/.test(orthography)) return null;

  const word = foldLatin(orthography);
  if (!/^[a-z]+$/.test(word)) return null;

  const gender = entry.gender?.trim()[0]?.toUpperCase() ?? "";

  // First-declension -a nouns are feminine or masculine (agricola, nauta) alike.
  if (entry.declension === 1 && genitive === "ae" && gender !== "N" && word.endsWith("a")) {
    const stem = word.slice(0, -1);
    return decline(
      endings(stem, ["a", "ae", "ae", "am", "ā", "a"]),
      endings(stem, ["ae", "arum", "is", "as", "is", "ae"]),
    );
  }

  if (entry.declension === 2 && genitive === "i" && gender === "M" && word.endsWith("us")) {
    const stem = word.slice(0, -2);
    const singular = endings(stem, ["us", "i", "o", "um", "o", "e"]);
    if (vocativeInI(orthography)) singular[5] = `${word.slice(0, -3)}i`;
    return decline(singular, endings(stem, ["i", "orum", "is", "os", "is", "i"]));
  }

  if (entry.declension === 2 && gender === "M" && (word.endsWith("er") || word.endsWith("ir"))) {
    const stem = erStem(word, genitive);
    if (!stem) return null;
    return decline(
      [word, `${stem}i`, `${stem}o`, `${stem}um`, `${stem}o`, word],
      endings(stem, ["i", "orum", "is", "os", "is", "i"]),
    );
  }

  if (entry.declension === 2 && genitive === "i" && gender === "N" && word.endsWith("um")) {
    const stem = word.slice(0, -2);
    return decline(
      endings(stem, ["um", "i", "o", "um", "o", "um"]),
      endings(stem, ["a", "orum", "is", "a", "is", "a"]),
    );
  }

  return null;
}

export function adjectivePrincipalClause(
  notes: string | null,
  key: string,
  declension: number | null,
): string | null {
  const header = parseAdjectiveHeader(notes, key);
  if (header) return header.clause;
  const resolved = resolveAdjectivePattern(notes, key, declension);
  if (!resolved) return null;
  return resolved.pattern === "aum" ? `${resolved.masculine}, a, um` : `${resolved.masculine}, e`;
}

function adjectiveDeclensionTable(entry: {
  declension: number | null;
  orthography: string | null;
  mainNotes?: string | null;
  key?: string;
}): ParadigmTable | null {
  const resolved = resolveAdjectivePattern(
    entry.mainNotes ?? null,
    entry.key ?? "",
    entry.declension,
    entry.orthography,
  );
  if (!resolved) return null;

  if (resolved.pattern === "aum") {
    if (entry.declension !== null && entry.declension !== 1 && entry.declension !== 2) return null;
    return aumAdjectiveTable(resolved.masculine, entry.key);
  }
  if (entry.declension !== null && entry.declension !== 3) return null;
  return threeEAdjectiveTable(resolved.masculine);
}

export function resolveAdjectivePattern(
  notes: string | null,
  key: string,
  declension: number | null,
  orthography: string | null = null,
): { masculine: string; pattern: "aum" | "three-e" } | null {
  const header = parseAdjectiveHeader(notes, key);
  if (header) return { masculine: header.masculine, pattern: header.pattern };

  const trimmed = notes?.trim() ?? "";
  const lemma = lemmaFromKey(key);
  if (!lemma) return null;
  const masculine =
    masculineFromNotes(trimmed, lemma) ?? masculineFromOrthography(orthography, lemma);
  if (!masculine) return null;

  const word = foldLatin(masculine);
  if (word.endsWith("us") && (declension === null || declension === 1 || declension === 2)) {
    return { masculine, pattern: "aum" };
  }
  if (word.endsWith("is") && (declension === null || declension === 3)) {
    return { masculine, pattern: "three-e" };
  }
  return null;
}

function masculineFromNotes(trimmed: string, lemma: string): string | null {
  const head = trimmed.split("(")[0]?.trim() ?? "";
  const first = head.split(",")[0]?.trim() ?? "";
  if (!first) return null;
  const folded = foldLatin(first).replace(/-/g, "");
  return folded === lemma ? first : null;
}

function masculineFromOrthography(orthography: string | null, lemma: string): string | null {
  const ortho = orthography?.trim().replace(/-/g, "") ?? "";
  if (!ortho) return null;
  return foldLatin(ortho) === lemma ? ortho : null;
}

/**
 * Pronominal adjectives: genitive singular -īus and dative -ī in every gender
 * (ūnīus, ūnī; nullīus, nullī). Keyed by entry, since tōtus "whole" (totus1)
 * folds to the same spelling as the regular tŏtus "so many" (totus2).
 */
export const PRONOMINAL_ADJECTIVES = new Set(["unus", "nullus", "ullus", "solus1", "totus1"]);

function aumAdjectiveTable(masculine: string, key = ""): ParadigmTable | null {
  const word = foldLatin(masculine);
  if (!/^[a-z]+$/.test(word)) return null;

  if (word.endsWith("us")) {
    const stem = word.slice(0, -2);
    if (PRONOMINAL_ADJECTIVES.has(key)) {
      return declineAdjectiveGenders(
        endings(stem, ["us", "ius", "i", "um", "o", "e"]),
        endings(stem, ["a", "ius", "i", "am", "ā", "a"]),
        endings(stem, ["um", "ius", "i", "um", "o", "um"]),
        endings(stem, ["i", "orum", "is", "os", "is", "i"]),
        endings(stem, ["ae", "arum", "is", "as", "is", "ae"]),
        endings(stem, ["a", "orum", "is", "a", "is", "a"]),
      );
    }
    return declineAdjectiveGenders(
      endings(stem, ["us", "i", "o", "um", "o", "e"]),
      endings(stem, ["a", "ae", "ae", "am", "ā", "a"]),
      endings(stem, ["um", "i", "o", "um", "o", "um"]),
      endings(stem, ["i", "orum", "is", "os", "is", "i"]),
      endings(stem, ["ae", "arum", "is", "as", "is", "ae"]),
      endings(stem, ["a", "orum", "is", "a", "is", "a"]),
    );
  }

  if (word.endsWith("er") || word.endsWith("ir")) {
    const stem = word.slice(0, -2) + "r";
      return declineAdjectiveGenders(
      [word, `${stem}i`, `${stem}o`, `${stem}um`, `${stem}o`, word],
      endings(stem, ["a", "ae", "ae", "am", "ā", "a"]),
      endings(stem, ["um", "i", "o", "um", "o", "um"]),
      endings(stem, ["i", "orum", "is", "os", "is", "i"]),
      endings(stem, ["ae", "arum", "is", "as", "is", "ae"]),
      endings(stem, ["a", "orum", "is", "a", "is", "a"]),
    );
  }

  return null;
}

function threeEAdjectiveTable(masculine: string): ParadigmTable | null {
  const word = foldLatin(masculine);
  if (!word.endsWith("is") || !/^[a-z]+$/.test(word)) return null;

  const stem = word.slice(0, -2);
  const oblique = word.slice(0, -1);
  const neuter = `${stem}e`;
  const mfSingular = [word, word, oblique, `${oblique}em`, `${oblique}i`, word];
  const nSingular = [neuter, word, oblique, neuter, `${oblique}i`, neuter];
  const mfPlural = [`${stem}es`, `${oblique}um`, `${oblique}ibus`, `${stem}es`, `${oblique}ibus`, `${stem}es`];
  const nPlural = [`${stem}ia`, `${oblique}um`, `${oblique}ibus`, `${stem}ia`, `${oblique}ibus`, `${stem}ia`];

  return declineAdjectiveGenders(mfSingular, mfSingular, nSingular, mfPlural, mfPlural, nPlural);
}

export type AdjectiveDegrees = {
  comparative: ParadigmTable;
  superlative: ParadigmTable;
};

/** Suppletive degrees: Lewis & Short entry key -> [comparative m./f., comparative n., superlative]. */
const IRREGULAR_DEGREES: Record<string, readonly [string, string, string]> = {
  bonus: ["melior", "melius", "optimus"],
  malus1: ["peior", "peius", "pessimus"],
  malus: ["peior", "peius", "pessimus"],
  magnus: ["maior", "maius", "maximus"],
  parvus: ["minor", "minus", "minimus"],
};

/** -lis adjectives whose superlative is -limus (facillimus), not -lissimus. */
const LIMUS_ADJECTIVES = new Set(["facilis", "difficilis", "similis", "dissimilis", "gracilis", "humilis"]);

/**
 * Comparative and superlative tables for an adjective, shown beneath the positive table.
 * Regular formation only (stem + -ior/-ius, stem + -issimus; -er adjectives take -rimus;
 * the six -lis adjectives take -limus), plus a few suppletive pairs. Returns null when the
 * positive pattern cannot be resolved or the adjective takes no degrees (pronominal adjectives).
 */
export function adjectiveDegreeTables(entry: {
  declension: number | null;
  orthography: string | null;
  mainNotes?: string | null;
  key?: string;
}): AdjectiveDegrees | null {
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

  let comparativeMasc: string;
  let comparativeNeut: string;
  let superlative: string;
  const irregular = IRREGULAR_DEGREES[key];
  if (irregular) {
    [comparativeMasc, comparativeNeut, superlative] = irregular;
  } else {
    let stem: string;
    if (word.endsWith("us")) stem = word.slice(0, -2);
    else if (word.endsWith("is")) stem = word.slice(0, -2);
    else if (word.endsWith("er") || word.endsWith("ir")) stem = word.slice(0, -2) + "r";
    else return null;
    comparativeMasc = `${stem}ior`;
    comparativeNeut = `${stem}ius`;
    if (word.endsWith("er") || word.endsWith("ir")) superlative = `${word}rimus`;
    else if (LIMUS_ADJECTIVES.has(word)) superlative = `${stem}limus`;
    else superlative = `${stem}issimus`;
  }

  const superlativeTable = aumAdjectiveTable(superlative);
  if (!superlativeTable) return null;
  return {
    comparative: comparativeTable(comparativeMasc, comparativeNeut),
    superlative: superlativeTable,
  };
}

/** Comparatives decline like third-declension consonant stems: -or/-us, -oris, -ori, -orem, -ore. */
function comparativeTable(masculine: string, neuter: string): ParadigmTable {
  const oblique = masculine;
  const mfSingular = [masculine, `${oblique}is`, `${oblique}i`, `${oblique}em`, `${oblique}e`, masculine];
  const nSingular = [neuter, `${oblique}is`, `${oblique}i`, neuter, `${oblique}e`, neuter];
  const mfPlural = [`${oblique}es`, `${oblique}um`, `${oblique}ibus`, `${oblique}es`, `${oblique}ibus`, `${oblique}es`];
  const nPlural = [`${oblique}a`, `${oblique}um`, `${oblique}ibus`, `${oblique}a`, `${oblique}ibus`, `${oblique}a`];
  return declineAdjectiveGenders(mfSingular, mfSingular, nSingular, mfPlural, mfPlural, nPlural);
}

function declineAdjectiveGenders(
  mSg: string[],
  fSg: string[],
  nSg: string[],
  mPl: string[],
  fPl: string[],
  nPl: string[],
): ParadigmTable {
  return {
    kind: "declension",
    columns: ["Case", "M. sg.", "F. sg.", "N. sg.", "M. pl.", "F. pl.", "N. pl."],
    rows: CASES.map((label, index) => ({
      label,
      cells: [
        mSg[index] ?? "",
        fSg[index] ?? "",
        nSg[index] ?? "",
        mPl[index] ?? "",
        fPl[index] ?? "",
        nPl[index] ?? "",
      ],
    })),
  };
}

export function conjugationTable(header: VerbHeader | null): ParadigmTable | null {
  if (!header || header.presentHasAlternate || header.lemma.endsWith("or")) return null;
  if (IRREGULARS.has(header.lemma)) return null;

  const { lemma, conjugation } = header;
  let pattern: VerbPattern | null = null;
  let stem = "";
  if (conjugation === 1 && lemma.endsWith("o")) {
    pattern = "1";
    stem = lemma.slice(0, -1);
  } else if (conjugation === 2 && lemma.endsWith("eo")) {
    pattern = "2";
    stem = lemma.slice(0, -2);
  } else if (conjugation === 3 && lemma.endsWith("io")) {
    pattern = "3io";
    stem = lemma.slice(0, -2);
  } else if (conjugation === 3 && lemma.endsWith("o") && !lemma.endsWith("eo")) {
    pattern = "3";
    stem = lemma.slice(0, -1);
  } else if (conjugation === 4 && lemma.endsWith("io")) {
    pattern = "4";
    stem = lemma.slice(0, -2);
  }
  if (!pattern) return null;
  return conjugate(lemma, stem, pattern, principalStems(header, pattern, stem), !header.intransitive);
}

type VerbPattern = "1" | "2" | "3" | "3io" | "4";

type PresentSystem = {
  present: readonly string[];
  presentPassive: readonly string[];
  imperfect: string;
  future: readonly string[];
  futurePassive: readonly string[];
  subjunctive: string;
  /** Present infinitive ending, which is also the imperfect subjunctive stem. */
  infinitive: string;
  infinitivePassive: string;
  imperative: readonly [string, string];
  participle: string;
};

/** Present-system endings after the stem (am-, mon-, duc-, cap-, aud-). */
const PRESENT_SYSTEMS: Readonly<Record<VerbPattern, PresentSystem>> = {
  "1": {
    present: ["o", "as", "at", "amus", "atis", "ant"],
    presentPassive: ["or", "aris", "atur", "amur", "amini", "antur"],
    imperfect: "aba",
    future: ["abo", "abis", "abit", "abimus", "abitis", "abunt"],
    futurePassive: ["abor", "aberis", "abitur", "abimur", "abimini", "abuntur"],
    subjunctive: "e",
    infinitive: "are",
    infinitivePassive: "ari",
    imperative: ["a", "ate"],
    participle: "a",
  },
  "2": {
    present: ["eo", "es", "et", "emus", "etis", "ent"],
    presentPassive: ["eor", "eris", "etur", "emur", "emini", "entur"],
    imperfect: "eba",
    future: ["ebo", "ebis", "ebit", "ebimus", "ebitis", "ebunt"],
    futurePassive: ["ebor", "eberis", "ebitur", "ebimur", "ebimini", "ebuntur"],
    subjunctive: "ea",
    infinitive: "ere",
    infinitivePassive: "eri",
    imperative: ["e", "ete"],
    participle: "e",
  },
  "3": {
    present: ["o", "is", "it", "imus", "itis", "unt"],
    presentPassive: ["or", "eris", "itur", "imur", "imini", "untur"],
    imperfect: "eba",
    future: ["am", "es", "et", "emus", "etis", "ent"],
    futurePassive: ["ar", "eris", "etur", "emur", "emini", "entur"],
    subjunctive: "a",
    infinitive: "ere",
    infinitivePassive: "i",
    imperative: ["e", "ite"],
    participle: "e",
  },
  "3io": {
    present: ["io", "is", "it", "imus", "itis", "iunt"],
    presentPassive: ["ior", "eris", "itur", "imur", "imini", "iuntur"],
    imperfect: "ieba",
    future: ["iam", "ies", "iet", "iemus", "ietis", "ient"],
    futurePassive: ["iar", "ieris", "ietur", "iemur", "iemini", "ientur"],
    subjunctive: "ia",
    infinitive: "ere",
    infinitivePassive: "i",
    imperative: ["e", "ite"],
    participle: "ie",
  },
  "4": {
    present: ["io", "is", "it", "imus", "itis", "iunt"],
    presentPassive: ["ior", "iris", "itur", "imur", "imini", "iuntur"],
    imperfect: "ieba",
    future: ["iam", "ies", "iet", "iemus", "ietis", "ient"],
    futurePassive: ["iar", "ieris", "ietur", "iemur", "iemini", "ientur"],
    subjunctive: "ia",
    infinitive: "ire",
    infinitivePassive: "iri",
    imperative: ["i", "ite"],
    participle: "ie",
  },
};

/** Endings after a tense vowel or stem: amaba-m, amare-m. */
const ACTIVE_ENDINGS = ["m", "s", "t", "mus", "tis", "nt"] as const;
const PASSIVE_ENDINGS = ["r", "ris", "tur", "mur", "mini", "ntur"] as const;

const PERFECT = ["i", "isti", "it", "imus", "istis", "erunt"] as const;
const PLUPERFECT = ["eram", "eras", "erat", "eramus", "eratis", "erant"] as const;
const FUTURE_PERFECT = ["ero", "eris", "erit", "erimus", "eritis", "erint"] as const;
const PERFECT_SUBJUNCTIVE = ["erim", "eris", "erit", "erimus", "eritis", "erint"] as const;
const PLUPERFECT_SUBJUNCTIVE = ["issem", "isses", "isset", "issemus", "issetis", "issent"] as const;

const SUM_PRESENT = ["sum", "es", "est", "sumus", "estis", "sunt"] as const;
const SUM_IMPERFECT = ["eram", "eras", "erat", "eramus", "eratis", "erant"] as const;
const SUM_FUTURE = ["ero", "eris", "erit", "erimus", "eritis", "erunt"] as const;
const SUM_SUBJUNCTIVE = ["sim", "sis", "sit", "simus", "sitis", "sint"] as const;
const SUM_IMPERFECT_SUBJUNCTIVE = ["essem", "esses", "esset", "essemus", "essetis", "essent"] as const;

const INDICATIVE_TENSES = ["Present", "Imperfect", "Future", "Perfect", "Pluperfect", "Future perfect"];
const SUBJUNCTIVE_TENSES = ["Present", "Imperfect", "Perfect", "Pluperfect"];

type PrincipalStems = {
  /** amav-, dux-, cep- */
  perfect: string | null;
  /** amat-, duct-, capt-: the perfect passive participle without -us */
  supine: string | null;
  /** Only a future participle is listed (carĭtūrus): no perfect passive. */
  supineFutureOnly: boolean;
};

function conjugate(
  lemma: string,
  stem: string,
  pattern: VerbPattern,
  principal: PrincipalStems,
  passive: boolean,
): ParadigmTable {
  const system = PRESENT_SYSTEMS[pattern];
  const { perfect, supine } = principal;
  const participlePassive = supine && !principal.supineFutureOnly ? supine : null;
  const withPerfect = (suffixes: readonly string[]) => (perfect ? endings(perfect, suffixes) : null);
  const compound = (auxiliary: readonly string[]) =>
    participlePassive
      ? auxiliary.map((form, index) => `${participlePassive}${index < 3 ? "us" : "i"} ${form}`)
      : null;

  const short = lemma === "facio" || /d[iu]co$/.test(lemma) ? lemma.slice(0, -1) : null;
  const imperativeSingular = short ?? stem + system.imperative[0];

  const blocks: Array<{ group: string; tenses: string[]; columns: Array<readonly string[] | null> }> = [
    {
      group: "Indicative active",
      tenses: INDICATIVE_TENSES,
      columns: [
        endings(stem, system.present),
        endings(stem + system.imperfect, ACTIVE_ENDINGS),
        endings(stem, system.future),
        withPerfect(PERFECT),
        withPerfect(PLUPERFECT),
        withPerfect(FUTURE_PERFECT),
      ],
    },
    {
      group: "Subjunctive active",
      tenses: SUBJUNCTIVE_TENSES,
      columns: [
        endings(stem + system.subjunctive, ACTIVE_ENDINGS),
        endings(stem + system.infinitive, ACTIVE_ENDINGS),
        withPerfect(PERFECT_SUBJUNCTIVE),
        withPerfect(PLUPERFECT_SUBJUNCTIVE),
      ],
    },
  ];
  if (passive) {
    blocks.splice(1, 0, {
      group: "Indicative passive",
      tenses: INDICATIVE_TENSES,
      columns: [
        endings(stem, system.presentPassive),
        endings(stem + system.imperfect, PASSIVE_ENDINGS),
        endings(stem, system.futurePassive),
        compound(SUM_PRESENT),
        compound(SUM_IMPERFECT),
        compound(SUM_FUTURE),
      ],
    });
    blocks.push({
      group: "Subjunctive passive",
      tenses: SUBJUNCTIVE_TENSES,
      columns: [
        endings(stem + system.subjunctive, PASSIVE_ENDINGS),
        endings(stem + system.infinitive, PASSIVE_ENDINGS),
        compound(SUM_SUBJUNCTIVE),
        compound(SUM_IMPERFECT_SUBJUNCTIVE),
      ],
    });
  }

  const columns = ["Person"];
  const groups: Array<{ label: string; span: number }> = [];
  const filled: Array<readonly string[]> = [];
  for (const block of blocks) {
    let span = 0;
    block.columns.forEach((forms, index) => {
      if (!forms) return;
      columns.push(block.tenses[index] ?? "");
      filled.push(forms);
      span += 1;
    });
    if (span > 0) groups.push({ label: block.group, span });
  }

  const forms: Array<{ label: string; value: string }> = [
    { label: "Imperative", value: `${imperativeSingular}, ${stem}${system.imperative[1]}` },
    { label: "Present infinitive", value: stem + system.infinitive },
  ];
  if (passive) forms.push({ label: "Present passive infinitive", value: stem + system.infinitivePassive });
  if (perfect) forms.push({ label: "Perfect infinitive", value: `${perfect}isse` });
  if (passive && participlePassive) forms.push({ label: "Perfect passive infinitive", value: `${participlePassive}us esse` });
  if (supine) forms.push({ label: "Future infinitive", value: `${supine}urus esse` });
  forms.push({
    label: "Present participle",
    value: `${stem}${system.participle}ns, ${stem}${system.participle}ntis`,
  });
  if (participlePassive) forms.push({ label: "Perfect passive participle", value: `${participlePassive}us, -a, -um` });
  if (supine) forms.push({ label: "Future participle", value: `${supine}urus, -a, -um` });
  forms.push({ label: "Gerund", value: `${stem}${system.participle}ndi` });
  if (passive) forms.push({ label: "Gerundive", value: `${stem}${system.participle}ndus, -a, -um` });

  return {
    kind: "conjugation",
    columns,
    groups,
    rows: PERSONS.map((label, index) => ({
      label,
      cells: filled.map((forms) => forms[index] ?? ""),
    })),
    forms,
    note: passive
      ? "Intransitive verbs use the passive only impersonally, in the third person singular (e.g. ventum est, “they came”)."
      : undefined,
  };
}

/**
 * Full perfect and supine stems from an abbreviated principal-part clause.
 * `dūco, xi, ctum, 3` gives dux- and duct-; `con-sisto, stĭti, stĭtum, 3` joins the
 * parts to the simplex after the hyphen (constit-). A part that cannot be joined
 * one way only is left out, and the tenses built on it are not shown.
 */
export function principalStems(header: VerbHeader, pattern: VerbPattern, stem: string): PrincipalStems {
  const result: PrincipalStems = { perfect: null, supine: null, supineFutureOnly: false };
  const clause = foldLatin(header.clause.replace(/\([^()]*\)/g, "")).toLowerCase();
  const pieces = clause.split(",").map((piece) => piece.trim());
  const first = pieces[0]?.replace(/\s+/g, "") ?? "";
  if (first.replace(/-/g, "") !== header.lemma) return result;

  const hyphen = first.lastIndexOf("-");
  const prefix = hyphen > 0 ? first.slice(0, hyphen) : "";
  const simplex = hyphen > 0 ? first.slice(hyphen + 1) : first;
  if (!simplex || !stem.startsWith(prefix)) return result;
  const simplexStem = stem.slice(prefix.length);

  for (const raw of pieces.slice(1)) {
    if (/^[1-4]$/.test(raw)) break;
    const part = raw.split(/\s+(?:or|and)\s+/)[0]?.trim() ?? "";
    if (!/^[a-z]+$/.test(part)) continue;
    // rē-ĭcĭo, reiēci: the part already carries the prefix.
    const whole = prefix && part.startsWith(prefix) && part.length > prefix.length + 2;
    const join = (piece: string) => (whole ? piece.slice(prefix.length) : joinPrincipalPart(simplex, simplexStem, piece, pattern));
    if (!result.perfect && part.endsWith("i") && !part.endsWith("re")) {
      const joined = join(part);
      if (joined) result.perfect = prefix + joined.slice(0, -1);
    } else if (!result.supine && /(?:um|urus)$/.test(part)) {
      // con-cŭpisco, cŭpīvi, ītum: an inchoative's supine sits on the perfect stem, not on -sc-.
      const inchoative = /sc$/.test(simplexStem) && /^[aei]t/.test(part) && result.perfect?.endsWith(`${part[0]}v`);
      const joined = inchoative
        ? result.perfect!.slice(prefix.length, -2) + part
        : join(part);
      if (!joined) continue;
      result.supineFutureOnly = joined.endsWith("urus");
      result.supine = prefix + joined.slice(0, joined.endsWith("urus") ? -4 : -2);
    }
  }
  return result;
}

/** How a regular perfect or supine ending starts: ămo, āvi; mŏnĕo, ŭi; dēlĕo, ēvi; audĭo, īvi. */
const SUFFIX_VOWELS: Readonly<Record<VerbPattern, RegExp>> = {
  "1": /^(?:av|at|ui|it)/,
  "2": /^(?:ui|it|ev|et)/,
  "3": /^(?:ui|ut|iv|ii|it)/,
  "3io": /^(?:ui|iv|ii|it)/,
  "4": /^(?:iv|ii|it|ui)/,
};

/** Prefixes an unhyphenated compound may carry before a full principal part (suspĭcĭo, spexi). */
const PREFIXES = new Set(
  "a ab abs ad ante circum co col com con cor de di dis e ex in im il ir inter intro manu ob of op per prae praeter pro prod re red se su sub suc suf sup sus super trans tra".split(" "),
);

/** Consonants and an ending only, never a whole word: xi, nsi, ctum, sum. */
const BARE_FRAGMENT = /^[^aeiou]+(?:i|um|urus)$/;

function joinPrincipalPart(simplex: string, stem: string, part: string, pattern: VerbPattern): string | null {
  // jăcĭo, jēci: consonantal i (folded from j) begins a full form, not an ending;
  // īnĭcĭo, jēci keeps its prefix (inieci).
  if (/^i[aeiou]/.test(part) && part.length >= 3) {
    if (/^i[aeiou]/.test(simplex)) return part;
    for (let at = 1; at < simplex.length - 1; at += 1) {
      if (simplex[at] === "i" && PREFIXES.has(simplex.slice(0, at))) return simplex.slice(0, at) + part;
    }
  }
  if (/^[aeiou]/.test(part)) {
    // ămo, āvi; mŏnĕo, ŭi; audĭo, īvi: the regular ending after the stem (stătŭo, ŭi: one u).
    if (SUFFIX_VOWELS[pattern].test(part) && part.slice(0, 2) !== simplex.slice(0, 2)) {
      return stem.endsWith(part[0]) ? stem.slice(0, -1) + part : stem + part;
    }
    // intellĕgo, exi; ăpĕrĭo, ĕrŭi; immitto, īsi: the part replaces the stem from its last matching vowel.
    const at = stem.lastIndexOf(part[0]);
    if (at > 0) return stem.slice(0, at) + part;
    // ĕmo, ēmi; ardeo, arsi: written in full.
    if (part[0] === simplex[0]) return part;
    // dĭrĭmo, ēmi; sŭbĭgo, ēgi: an unhyphenated compound changes its last stem vowel.
    const vowel = Math.max(...[..."aeiou"].map((letter) => stem.lastIndexOf(letter)));
    if (vowel > 0) return stem.slice(0, vowel) + part;
    // ăgo, ēgi: a full form with a different vowel.
    return part.length >= 3 ? part : null;
  }
  if (!BARE_FRAGMENT.test(part)) {
    // Written in full after a prefix L&S did not hyphenate: suspĭcĭo, spexi.
    for (let at = 1; at < simplex.length - 1; at += 1) {
      if (simplex.startsWith(part.slice(0, 2), at) && PREFIXES.has(simplex.slice(0, at))) {
        return simplex.slice(0, at) + part;
      }
    }
    // Written in full: mitto, mīsi; căpĭo, cēpi; con-sisto, stĭti (but not rē-spondĕo, sum).
    if (part[0] === simplex[0]) return part;
  }
  // dē-lĕo, lēvi; jungo, nxi; mănĕo, nsi: join at the consonant the part starts with.
  const at = simplex.indexOf(part[0], 1);
  if (at > 0 && at < stem.length) return simplex.slice(0, at) + part;
  // x and ct absorb a final c, g, h, or qu (dūco, xi; flecto, xi; cŏquo, ctum);
  // other parts replace one consonant (scrībo, psi; sentĭo, si; dē-fendo, sum).
  const bare = stem.replace(/^(?:x|ct)/.test(part) ? /(?:qu|ct|[cgh])$/ : /(?:qu|[^aeiou])$/, "");
  if (bare !== stem) return bare + part;
  return /[aeiou]$/.test(stem) ? stem + part : null;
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

function endings(stem: string, suffixes: readonly string[]): string[] {
  return suffixes.map((suffix) => stem + suffix);
}

/**
 * Oblique stem of an -er/-ir noun from the Lewis & Short genitive fragment.
 * The fragment is the tail of the genitive from its last consonant cluster:
 * `puer, ĕri` keeps the e (pueri), `ager, gri` drops it (agri), and `vir, vĭri`
 * is written in full.
 */
function erStem(word: string, genitive: string): string | null {
  if (genitive === "i") return word;
  if (!/^[a-z]+i$/.test(genitive)) return null;
  const tail = genitive.slice(0, -1);
  if (word.endsWith(tail)) return word;
  const cut = word.lastIndexOf(tail[0]);
  if (cut <= 0) return null;
  return word.slice(0, cut) + tail;
}

const NOUN_CANDIDATES: ReadonlyArray<{
  lemma: (stem: string) => string | null;
  suffixes: readonly string[];
}> = [
  { lemma: (stem) => `${stem}a`, suffixes: ["arum", "ae", "am", "as", "is", "a"] },
  { lemma: (stem) => `${stem}us`, suffixes: ["orum", "os", "um", "us", "is", "o", "i", "e"] },
  { lemma: (stem) => `${stem}um`, suffixes: ["orum", "um", "is", "a", "o", "i"] },
  { lemma: (stem) => (stem.endsWith("er") || stem.endsWith("ir") ? stem : null), suffixes: ["orum", "os", "um", "is", "o", "i"] },
  // magistr-os -> magister, agr-os -> ager: the e drops out of the oblique stem.
  {
    lemma: (stem) => (stem.length > 2 && /[^ei]r$/.test(stem) ? `${stem.slice(0, -1)}er` : null),
    suffixes: ["orum", "os", "um", "is", "o", "i"],
  },
];

const VERB_CANDIDATES: ReadonlyArray<{ ending: string; suffixes: readonly string[] }> = [
  { ending: "o", suffixes: flatEndings(FIRST) },
  { ending: "eo", suffixes: flatEndings(SECOND) },
  { ending: "o", suffixes: flatEndings(THIRD) },
  { ending: "io", suffixes: flatEndings(IO) },
];

/** Dictionary headwords that could inflect to this form, before the entry is checked. */
export function lemmaCandidates(form: string): string[] {
  if (!/^[a-z]+$/.test(form)) return [];
  const found = new Set<string>();
  for (const pattern of NOUN_CANDIDATES) {
    for (const suffix of pattern.suffixes) {
      if (suffix.length >= form.length || !form.endsWith(suffix)) continue;
      const lemma = pattern.lemma(form.slice(0, -suffix.length));
      if (lemma) found.add(lemma);
    }
  }
  for (const pattern of VERB_CANDIDATES) {
    for (const suffix of pattern.suffixes) {
      if (suffix.length >= form.length || !form.endsWith(suffix)) continue;
      found.add(form.slice(0, -suffix.length) + pattern.ending);
    }
  }
  return [...found];
}

export function tableContains(table: ParadigmTable | null, form: string): boolean {
  if (!table) return false;
  const folded = foldLatin(form);
  return table.rows.some((row) => row.cells.some((cell) => foldLatin(cell) === folded));
}

function flatEndings(
  forms: readonly [readonly string[], readonly string[], readonly string[]],
): string[] {
  return [...new Set(forms.flat())];
}

/**
 * Blank out a parenthesis right after the lemma ("colligo (conl-), legi, ...",
 * "aspernor (wrongly ads-), atus, 1") so the principal parts after it are read.
 * Spaces keep every index the same for `indexAt`; `span` is the blanked range.
 */
function maskLemmaParenthesis(
  loose: string,
  lemma: string,
): { loose: string; span: [number, number] | null } {
  const paren = /^\s*\((?:[^()]|\([^()]*\))*\)/.exec(loose.slice(lemma.length));
  if (!paren) return { loose, span: null };
  const end = lemma.length + paren[0].length;
  return {
    loose: loose.slice(0, lemma.length) + " ".repeat(paren[0].length) + loose.slice(end),
    span: [lemma.length, end],
  };
}

function loosen(input: string, maxLoose: number): {
  loose: string;
  indexAt: (looseIndex: number) => number | null;
} {
  let loose = "";
  const origins: number[] = [];
  for (let index = 0; index < input.length && loose.length < maxLoose; ) {
    const character = String.fromCodePoint(input.codePointAt(index)!);
    const base = foldLatin(character).replace(/-/g, "");
    for (const unit of base) {
      origins.push(index);
      loose += unit;
    }
    index += character.length;
  }
  return {
    loose,
    indexAt(looseIndex: number) {
      return origins[looseIndex] ?? null;
    },
  };
}
