import { foldLatin, lemmaFromKey } from "./latin.ts";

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
  if (lower.startsWith("v. a") || lower.startsWith("v. n") || lower.startsWith("v. dep")) return "verb";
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

  const head = loose.split("(")[0] ?? loose;
  const match = /,\s*([1-4])(?=\s*(?:,|$))/.exec(head);
  if (!match || match.index === undefined) return null;

  const looseEnd = match.index + match[0].length;
  const origin = indexAt(looseEnd - 1);
  if (origin == null) return null;

  const first = head.slice(0, head.indexOf(","));
  return {
    clause: trimmed.slice(0, origin + 1).trim(),
    conjugation: Number(match[1]),
    lemma,
    presentHasAlternate: first.includes(" or "),
  };
}

export function declensionTable(entry: {
  className: WordClass;
  declension: number | null;
  gender: string | null;
  orthography: string | null;
  genitive: string | null;
}): ParadigmTable | null {
  if (entry.className !== "noun") return null;
  if (entry.declension !== 1 && entry.declension !== 2) return null;

  const orthography = entry.orthography?.trim() ?? "";
  const genitive = foldLatin(entry.genitive?.trim() ?? "");
  if (!orthography || /[\s-]/.test(orthography)) return null;

  const word = foldLatin(orthography);
  if (!/^[a-z]+$/.test(word)) return null;

  const gender = entry.gender?.trim()[0]?.toUpperCase() ?? "";

  if (entry.declension === 1 && genitive === "ae" && gender === "F" && word.endsWith("a")) {
    const stem = word.slice(0, -1);
    return decline(
      endings(stem, ["a", "ae", "ae", "am", "a", "a"]),
      endings(stem, ["ae", "arum", "is", "as", "is", "ae"]),
    );
  }

  if (entry.declension === 2 && genitive === "i" && gender === "M" && word.endsWith("us")) {
    const stem = word.slice(0, -2);
    return decline(
      endings(stem, ["us", "i", "o", "um", "o", "e"]),
      endings(stem, ["i", "orum", "is", "os", "is", "i"]),
    );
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
  return table.rows.some((row) => row.cells.includes(form));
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
