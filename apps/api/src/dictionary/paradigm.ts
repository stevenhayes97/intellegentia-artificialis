import { foldLatin, lemmaFromKey } from "./latin.ts";
import { vocativeInI } from "./noun-stems.ts";

export type WordClass = "noun" | "verb" | "adjective" | "other";

export type ParadigmTable = {
  kind: "declension" | "conjugation";
  columns: string[];
  rows: Array<{ label: string; cells: string[] }>;
};

export type VerbHeader = {
  clause: string;
  conjugation: number;
  lemma: string;
  presentHasAlternate: boolean;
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
  if (!match || match.index === undefined) return parseVerbHeaderPastParentheses(trimmed, lemma);

  const looseEnd = match.index + match[0].length;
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
    conjugation: Number(match[1]),
    lemma,
    presentHasAlternate: first.includes(" or "),
  };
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
  if (conjugation === 1 && lemma.endsWith("o")) {
    return conjugate(lemma.slice(0, -1), FIRST);
  }
  if (conjugation === 2 && lemma.endsWith("eo")) {
    return conjugate(lemma.slice(0, -2), SECOND);
  }
  if (conjugation === 3 && lemma.endsWith("io")) {
    return conjugate(lemma.slice(0, -2), IO);
  }
  if (conjugation === 3 && lemma.endsWith("o") && !lemma.endsWith("eo")) {
    return conjugate(lemma.slice(0, -1), THIRD);
  }
  if (conjugation === 4 && lemma.endsWith("io")) {
    return conjugate(lemma.slice(0, -2), IO);
  }
  return null;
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

function conjugate(
  stem: string,
  forms: readonly [readonly string[], readonly string[], readonly string[]],
): ParadigmTable {
  const [present, imperfect, future] = forms;
  return {
    kind: "conjugation",
    columns: ["Person", "Present", "Imperfect", "Future"],
    rows: PERSONS.map((label, index) => ({
      label,
      cells: [stem + present[index], stem + imperfect[index], stem + future[index]],
    })),
  };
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
