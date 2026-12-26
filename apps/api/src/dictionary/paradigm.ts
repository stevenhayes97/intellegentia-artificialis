import { expandGenitive } from "./daily.ts";
import { dictionaryDb } from "./db.ts";
import { foldLatin, lemmaFromKey } from "./latin.ts";
import { vocativeInI } from "./noun-stems.ts";

export type WordClass = "noun" | "verb" | "adjective" | "other";

export type ParadigmTable = {
  kind: "declension" | "conjugation";
  columns: string[];
  rows: Array<{ label: string; cells: string[] }>;
  /** Header cells spanning the columns after the first, e.g. "Indicative active" over six tenses. */
  groups?: Array<{ label: string; span: number }>;
  /**
   * Commands, outside the person grid: one row per tense ("Present") with the second person
   * singular and plural (amā, amāte). Absent when the verb has no imperative (possum, volo).
   */
  imperative?: ImperativeTable;
  /** Forms outside the person grid: infinitives, participles. */
  forms?: Array<{ label: string; value: string }>;
  note?: string;
};

export type ImperativeTable = {
  columns: string[];
  rows: Array<{ label: string; cells: string[] }>;
};

export const IMPERATIVE_COLUMNS = ["Tense", "you (sg.)", "you (pl.)"];

/** Present imperative, second person singular and plural: imperativeTable("amā", "amāte"). */
export function imperativeTable(singular: string, plural: string): ImperativeTable {
  return { columns: [...IMPERATIVE_COLUMNS], rows: [{ label: "Present", cells: [singular, plural] }] };
}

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
  /** -er adjectives: true when the e survives in the oblique stem (miser, misera), false when it drops (pulcher, pulchra). */
  keepsE?: boolean;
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
 * Class used to build tables. A participial adjective (`doctus, a, um`; "P. a.") is an
 * adjective for declension even though its label does not say so. Only entries whose
 * header reads as adjective endings, or that decline in the third (sapiens, entis), qualify, so
 * a bare participle stays "other".
 */
export function tableClass(
  partOfSpeech: string | null,
  mainNotes: string | null,
  key: string,
  declension: number | null = null,
): WordClass {
  const listed = classifyPart(partOfSpeech);
  if (listed !== "other") return listed;
  const label = partOfSpeech?.trim() ?? "";
  // The converter put the label of a derived word first ("P. a.v. dep.": nascor); a verb label
  // further on plus a header that reads as principal parts means the headword is the verb.
  if (VERB_LABEL.test(label) && parseVerbHeader(mainNotes, key)) return "verb";
  // praeditus ("prae-dĭtus, a, um, Part.") is labelled "participle" rather than "P. a.".
  if (/^(?:p\.\s*a\.|participle$)/i.test(label) && parseAdjectiveHeader(mainNotes, key)) return "adjective";
  if (/^p\.\s*a\./i.test(label) && declension === 3) return "adjective";
  return listed;
}

const VERB_LABEL = /\bv\.\s*(?:a|n|dep|freq|inch|impers)\b/i;

/**
 * Principal parts for verbs whose notes the dictionary file garbled, as Lewis & Short print them.
 * Entries move into the data as db-fixes repair the rows (db-fixes/0035 took utor, appello1,
 * apprehendo, averto) or, where the printed header stays unreadable, into the `verb_headers`
 * table (db-fixes/0037 took loquor, abicio, anclo, annuntio, boo, calo1; db-fixes/0039 took
 * insuo, dinosco, infelicito, trado, retundo, offoco, perpluo, polleo, renideo, suboleo;
 * db-fixes/0040 took canesco, circumicio, comparco, conitor, decurro, defraudo, deliquo,
 * deprehendo, designo, deverto; db-fixes/0076 took dirigo, dispando, dissipo, elicio, eneco,
 * evello, exdorsuo, exsilio, exsorbeo, illucesco).
 */
const HEADER_OVERRIDES: Readonly<Record<string, string>> = {
  // Curated verbs whose header the converter cut inside a parenthesis or wrote with
  // alternates the parser cannot follow ("surgo and surrĭgo (subr-): surrexi and …").
  dido1: "dī-do, dĭdi, dĭtum, 3",
  erodo: "ē-rōdo, si, sum, 3",
  inalbo: "ĭn-albo, āre, 1",
  incurro: "in-curro, curri, cursum, 3",
  interjacio: "inter-jăcĭo, jēci, jectum, 3",
  ligurio: "lĭgūrĭo, īvi, ītum, 4",
  lucesco: "lūcesco, luxi, 3",
  maledico: "mălĕ-dīco, xi, ctum, 3",
  nubilo: "nūbĭlo, āre, 1",
  oboedio: "ŏb-oedĭo, īvi, ītum, 4",
  ostendo: "ostendo, di, sum, 3",
  pando2: "pando, pandi, passum, 3",
  parco: "parco, pĕperci, parsum, 3",
  pejero: "pējĕro, āvi, ātum, 1",
  petesso: "pĕtesso, ĕre, 3",
  praesento: "praesento, āre, 1",
  prehendo: "prĕhendo, di, sum, 3",
  punio: "pūnĭo, īvi, ītum, 4",
  reverto: "rĕ-verto, ti, sum, 3",
  semustulo: "sēmustŭlo, āre, 1",
  surgo: "surgo, surrexi, surrectum, 3",
  tergeo: "tergĕo, si, sum, 2",
  traicio: "trā-ĭcĭo, jēci, jectum, 3",
  transilio: "trans-ĭlĭo, ŭi, 4",
  venumdo: "vēnum-do, dĕdi, dătum, 1",
  vestigo: "vestīgo, āvi, ātum, 1",
  vilico1: "vīlĭco, āre, 1",
};

let verbHeaders: ReadonlyMap<string, string> | null = null;

/**
 * Curated principal-part clause from `verb_headers` (db-fixes/0037), for a verb whose
 * `main_notes` is a header the parser cannot read the way Lewis & Short mean it. It is
 * read in place of `main_notes`, which keeps the dictionary text.
 */
function curatedVerbHeader(key: string): string | undefined {
  verbHeaders ??= new Map(
    (
      dictionaryDb.prepare("SELECT entry_key, principal_parts FROM verb_headers").all() as Array<{
        entry_key: string;
        principal_parts: string;
      }>
    ).map((row) => [row.entry_key, row.principal_parts]),
  );
  return verbHeaders.get(key);
}

/** `…, 1, v. n.`: the label right after the digit says the verb is intransitive. */
const INTRANSITIVE_LABEL = /^\s*,?\s*v\.\s*n\./;

/**
 * Principal-part clause when `main_notes` opens with the lemma and a conjugation digit.
 * `audĭo, īvi or ii, itum, 4` keeps the "or" in the perfect; that is not an alternate present.
 */
export function parseVerbHeader(notes: string | null, key: string): VerbHeader | null {
  const trimmed = curatedVerbHeader(key) ?? HEADER_OVERRIDES[key] ?? notes?.trim() ?? "";
  const lemma = lemmaFromKey(key);
  if (!trimmed || !lemma) return null;

  const { loose, indexAt } = loosen(trimmed, 220);
  if (!loose.startsWith(lemma)) return null;

  const masked = maskLemmaParenthesis(loose, lemma);
  const head = masked.loose.split("(")[0] ?? loose;
  const found = /,\s*([1-4])(?=\s*(?:[,;]|$))/.exec(head);
  // A digit that cannot belong to this lemma (caveo "3") is a citation number, not the conjugation.
  const match = found && conjugationFitsLemma(lemma, Number(found[1])) ? found : null;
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
    const found =
      infinitiveConjugation(head, lemma) ?? deponentInfinitive(head, lemma) ?? inferredConjugation(head, lemma);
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
  // "esurio, no perf., itum, ire": "no perf." / "no sup." may stand among the parts.
  const part = String.raw`(?:\s*no\s+(?:perf|sup)\.(?:\s+n?or\s+sup\.)?|[^,.;:()\[\]]{1,30})`;
  const match = new RegExp(
    String.raw`^${escapeRegExp(lemma)}\s*(?:,${part}){0,3}?,\s*[a-z]{0,12}?([aei])re(?=\s*(?:,|$))`,
  ).exec(head);
  if (!match) return null;

  const vowel = match[1];
  const conjugation = vowel === "a" ? 1 : vowel === "i" ? 4 : lemma.endsWith("eo") ? 2 : 3;
  return { conjugation, looseEnd: match.index + match[0].length };
}

/**
 * Deponents end their principal parts with a passive infinitive and no digit:
 * `ad-murmŭror, ātus, āri`, `con-vescor, vesci`, `compartĭor, īri`. -āri is the first
 * conjugation, -ēri the second (lemma in -eor), -īri the fourth (-ior); a bare -i
 * after a consonant is the third (loqui, ūti, frui; grĕdi for the -ior verbs).
 */
function deponentInfinitive(head: string, lemma: string): { conjugation: number; looseEnd: number } | null {
  if (!lemma.endsWith("or")) return null;
  const part = String.raw`[^,.;:()\[\]]{1,30}`;
  const match = new RegExp(
    String.raw`^${escapeRegExp(lemma)}\s*(?:,${part}){0,3}?,\s*([a-z]{1,12}i)(?=\s*(?:[,.]|$))`,
  ).exec(head);
  if (!match) return null;

  const infinitive = match[1];
  let conjugation: number;
  if (/arei?$/.test(infinitive) || infinitive.endsWith("ari")) conjugation = 1;
  else if (infinitive.endsWith("eri")) conjugation = lemma.endsWith("eor") ? 2 : 0;
  else if (infinitive.endsWith("iri")) conjugation = lemma.endsWith("ior") ? 4 : 0;
  else conjugation = 3;
  if (!conjugation) return null;
  return { conjugation, looseEnd: match.index + match[0].length };
}

/**
 * Headers with principal parts but no digit and no infinitive: `ăb-ŏlesco, ēvi, no`,
 * `ad-hospĭto, āvi`, `ăd-hortor, ātus`. The conjugation is read only where the lemma and
 * a principal part leave no doubt: -sco is third, -eo second, -āvi first, -ātus first,
 * -īvi / -ii on -io fourth, and a deponent's -ior with -ītus fourth. `no` (no supine) is
 * not part of the clause.
 */
/** Abbreviations that can follow the lemma where a principal part would: "no" for no supine, "id." for "the same". */
const NOT_PRINCIPAL_PART = new Set(["no", "id", "ib", "cf", "qs", "sc", "al", "ap", "v", "q"]);

function inferredConjugation(head: string, lemma: string): { conjugation: number; looseEnd: number } | null {
  const part = String.raw`[a-z]{1,15}(?:\s+(?:or|and)\s+[a-z]{1,15}|\s+sum)?`;
  const match = new RegExp(String.raw`^${escapeRegExp(lemma)}\s*((?:,\s*${part}){1,3})(?=\s*(?:[,.;]|$))`).exec(head);
  if (!match) return null;

  // Walk the pieces; "no" (no supine), "id." and the like end the principal parts.
  let offset = match.index + match[0].length - match[1].length;
  let looseEnd = -1;
  const pieces: string[] = [];
  for (const raw of match[1].split(",").slice(1)) {
    offset += 1;
    const piece = raw.trim();
    if (!piece || NOT_PRINCIPAL_PART.has(piece)) break;
    pieces.push(piece);
    looseEnd = offset + raw.trimEnd().length;
    offset += raw.length;
  }
  if (pieces.length === 0) return null;
  const has = (pattern: RegExp) =>
    pieces.some((piece) =>
      piece
        .replace(/\s+sum$/, "")
        .split(/\s+(?:or|and)\s+/)
        .some((alt) => pattern.test(alt)),
    );

  let conjugation = 0;
  if (lemma.endsWith("or")) {
    if (has(/atus$/)) conjugation = 1;
    else if (lemma.endsWith("eor")) conjugation = has(/(?:itus|sus)$/) ? 2 : 0;
    else if (lemma.endsWith("ior")) conjugation = has(/itus$/) ? 4 : has(/(?:sus|tus)$/) ? 3 : 0;
    else if (has(/(?:sus|tus)$/)) conjugation = 3;
  } else if (lemma.endsWith("sco")) {
    conjugation = 3;
  } else if (lemma.endsWith("eo")) {
    // ex-eo, ĭi / ab-eo, īvi: the perfect of eo and its compounds, which are irregular, not second.
    // rĕ-crĕo, āvi, ātum: a first-conjugation verb whose stem ends in e.
    conjugation = has(/^(?:ii|ivi)$/) ? 0 : has(/^(?:avi|atum)$/) ? 1 : 2;
  } else if (lemma.endsWith("io")) {
    conjugation = has(/^(?:ivi|ii)$/) || has(/^itum$/) ? 4 : 0;
  } else if (lemma.endsWith("o") && !lemma.endsWith("eo")) {
    conjugation = has(/^avi$/) || has(/^atum$/) ? 1 : 0;
  }
  return conjugation ? { conjugation, looseEnd } : null;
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
  const match = new RegExp(String.raw`^${escapeRegExp(lemma)}\s*(?:,${part}){0,4}?,\s*([1-4])(?=\s*(?:[,;]|$))`).exec(
    compact,
  );
  if (!match || !conjugationFitsLemma(lemma, Number(match[1]))) return null;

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
  clause = clause
    .replace(/\s+,/g, ",")
    .replace(/\s{2,}/g, " ")
    .trim();

  const first = compact.slice(0, compact.indexOf(","));
  return {
    clause,
    conjugation: Number(match[1]),
    lemma,
    presentHasAlternate: first.includes(" or "),
    intransitive: INTRANSITIVE_LABEL.test(trimmed.slice(origin + 1)),
  };
}

/**
 * Whether a conjugation number can go with a lemma. -eo is never third (caveo "3" is a
 * citation number) and a deponent -eor is second; -io is never second; other -o is first or
 * third; any other deponent -or goes.
 * Digits that pass are not proof (a citation can still read 1 or 4), only the impossible are refused.
 */
function conjugationFitsLemma(lemma: string, conjugation: number): boolean {
  if (lemma.endsWith("eor")) return conjugation === 2;
  if (lemma.endsWith("or")) return true;
  if (lemma.endsWith("eo")) return conjugation !== 3;
  if (lemma.endsWith("io")) return conjugation !== 2;
  if (lemma.endsWith("o")) return conjugation === 1 || conjugation === 3;
  return true;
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

  if (/(?:er|ir)$/.test(lemma)) {
    // `pulcher, chra, chrum` / `mĭser, ĕra, ĕrum`: the feminine fragment says whether the e stays.
    const er = new RegExp(`^${escapeRegExp(lemma)}\\s*,\\s*([a-z]*r)a\\s*,\\s*[a-z]*rum(?=[\\s,;:]|$)`).exec(head);
    if (er && er.index !== undefined) {
      const origin = indexAt(er.index + er[0].length - 1);
      const clause = origin == null ? trimmed : trimmed.slice(0, origin + 1).trim();
      // The fragment is the tail of the feminine from its last consonant cluster: mĭser, ĕra (miser-a,
      // so the e stays), alter, tĕra (alter-a), pulcher, chra (pulchra, so it drops).
      return { clause, lemma, masculine, pattern: "aum", keepsE: foldLatin(masculine).endsWith(er[1]) };
    }
  }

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

export function adjectivePrincipalClause(notes: string | null, key: string, declension: number | null): string | null {
  const header = parseAdjectiveHeader(notes, key);
  if (header) return header.clause;
  const resolved = resolveAdjectivePattern(notes, key, declension);
  if (!resolved) return null;
  return resolved.pattern === "aum" ? `${resolved.masculine}, a, um` : `${resolved.masculine}, e`;
}

function adjectiveDeclensionTable(entry: {
  declension: number | null;
  orthography: string | null;
  genitive?: string | null;
  mainNotes?: string | null;
  key?: string;
}): ParadigmTable | null {
  const resolved = resolveAdjectivePattern(
    entry.mainNotes ?? null,
    entry.key ?? "",
    entry.declension,
    entry.orthography,
  );
  if (resolved) {
    if (resolved.pattern === "aum") {
      if (entry.declension === null || entry.declension === 1 || entry.declension === 2) {
        return aumAdjectiveTable(resolved.masculine, entry.key, resolved.keepsE);
      }
    } else if (entry.declension === null || entry.declension === 3) {
      return threeEAdjectiveTable(resolved.masculine);
    }
  }
  // felix, ingens, vetus, melior, acer: third-declension adjectives named by their genitive.
  if (entry.declension === 3) return thirdDeclensionAdjectiveTable(entry);
  return null;
}

/** Genitive from the headword and the tail Lewis & Short prints: biceps, cĭpĭtis; amens, mentis; fēlix, īcis. */
export function expandAdjectiveGenitive(nominative: string, fragment: string): string | null {
  const nom = nominative.trim().replace(/-/g, "");
  const tail = fragment.trim();
  const nomFold = foldLatin(nom);
  const tailFold = foldLatin(tail);
  if (!/^[a-z]+$/.test(nomFold) || !/^[a-z]+$/.test(tailFold)) return null;
  // A tail that begins with a consonant of the nominative restarts the word there: bi + cipitis.
  if (!/^[aeiou]/.test(tailFold)) {
    const bases = [...nom.normalize("NFD")].reduce<number[]>((found, character, index) => {
      if (!/\p{M}/u.test(character)) found.push(index);
      return found;
    }, []);
    // The last letter is the ending, never the restart: exsors, sortis is exsortis, not exsorsortis.
    for (let at = bases.length - 2; at >= 1; at -= 1) {
      if (foldLatin(nom.normalize("NFD")[bases[at]] ?? "") !== tailFold[0]) continue;
      const candidate = nom.normalize("NFD").slice(0, bases[at]).normalize("NFC") + tail;
      if (foldLatin(candidate).endsWith("is")) return candidate;
    }
  }
  return expandGenitive(nom, tail);
}

/** One-ending adjectives that decline as consonant stems (abl. -e, gen. pl. -um) despite ending in -x or -ns. */
const CONSONANT_STEM_ADJECTIVES = new Set(["supplex"]);
/**
 * One-ending adjectives that are i-stems without ending in -ns or -x: concors, concordia, concordium
 * (Allen & Greenough 117-121). Listed word by word, because the ending does not tell: vetus, dives,
 * particeps and princeps are consonant stems. A word belongs here only if a grammar or a text shows
 * its -ia or -ium.
 */
const I_STEM_ADJECTIVES = new Set([
  "par",
  "dispar",
  "impar",
  "compar",
  "teres",
  "anceps",
  "bicors",
  "concors",
  "discors",
  "excors",
  "expers",
  "exsors",
  "hebes",
  "immisericors",
  "iners",
  "locuples",
  "misericors",
  "nostras",
  "praeceps",
  "socors",
  "sollers",
  "tardicors",
  "vecors",
]);

function thirdDeclensionAdjectiveTable(entry: {
  orthography: string | null;
  genitive?: string | null;
}): ParadigmTable | null {
  const orthography = entry.orthography?.trim() ?? "";
  const pieces = (entry.genitive ?? "").split(",").map((piece) => piece.trim());
  const fragment = pieces[0] ?? "";
  if (!orthography || !fragment) return null;

  const nominative = foldLatin(orthography.replace(/-/g, ""));
  const genitive = foldLatin(expandAdjectiveGenitive(orthography, fragment) ?? "");
  if (!/^[a-z]+$/.test(nominative) || !/^[a-z]+is$/.test(genitive) || genitive.length < 4) return null;
  const stem = genitive.slice(0, -2);

  const iStemPlural = (neuterNominative: string) => ({
    masculine: [`${stem}es`, `${stem}ium`, `${stem}ibus`, `${stem}es`, `${stem}ibus`, `${stem}es`],
    neuter: [
      `${neuterNominative}`,
      `${stem}ium`,
      `${stem}ibus`,
      `${neuterNominative}`,
      `${stem}ibus`,
      `${neuterNominative}`,
    ],
  });

  // acer, acris, acre / celer, celeris, celere: three endings, the feminine is the genitive's nominative.
  if (
    pieces.length > 1 &&
    pieces[1] &&
    /^[a-z]*e$/.test(foldLatin(pieces[1])) &&
    /(?:er|ris)$/.test(nominative + genitive)
  ) {
    const feminine = genitive;
    const neuter = `${stem}e`;
    const singular = (nom: string, acc: string) => [nom, genitive, `${stem}i`, acc, `${stem}i`, nom];
    const plural = iStemPlural(`${stem}ia`);
    return declineAdjectiveGenders(
      singular(nominative, `${stem}em`),
      singular(feminine, `${stem}em`),
      [neuter, genitive, `${stem}i`, neuter, `${stem}i`, neuter],
      plural.masculine,
      plural.masculine,
      plural.neuter,
    );
  }

  // melior, melius: comparatives are consonant stems with a separate neuter.
  if (nominative.endsWith("ior") && genitive.endsWith("oris")) {
    const neuter = `${nominative.slice(0, -2)}us`;
    return declineAdjectiveGenders(
      [nominative, genitive, `${stem}i`, `${stem}em`, `${stem}e`, nominative],
      [nominative, genitive, `${stem}i`, `${stem}em`, `${stem}e`, nominative],
      [neuter, genitive, `${stem}i`, neuter, `${stem}e`, neuter],
      [`${stem}es`, `${stem}um`, `${stem}ibus`, `${stem}es`, `${stem}ibus`, `${stem}es`],
      [`${stem}es`, `${stem}um`, `${stem}ibus`, `${stem}es`, `${stem}ibus`, `${stem}es`],
      [`${stem}a`, `${stem}um`, `${stem}ibus`, `${stem}a`, `${stem}ibus`, `${stem}a`],
    );
  }

  const iStem =
    I_STEM_ADJECTIVES.has(nominative) || (!CONSONANT_STEM_ADJECTIVES.has(nominative) && /(?:ns|x)$/.test(nominative));
  if (iStem) {
    const plural = iStemPlural(`${stem}ia`);
    const masculine = [nominative, genitive, `${stem}i`, `${stem}em`, `${stem}i`, nominative];
    return declineAdjectiveGenders(
      masculine,
      masculine,
      [nominative, genitive, `${stem}i`, nominative, `${stem}i`, nominative],
      plural.masculine,
      plural.masculine,
      plural.neuter,
    );
  }

  // vetus, veteris; pauper, pauperis; memor, memoris; aenipes, aenipedis.
  const masculine = [nominative, genitive, `${stem}i`, `${stem}em`, `${stem}e`, nominative];
  const plural = [`${stem}es`, `${stem}um`, `${stem}ibus`, `${stem}es`, `${stem}ibus`, `${stem}es`];
  return declineAdjectiveGenders(
    masculine,
    masculine,
    [nominative, genitive, `${stem}i`, nominative, `${stem}e`, nominative],
    plural,
    plural,
    [`${stem}a`, `${stem}um`, `${stem}ibus`, `${stem}a`, `${stem}ibus`, `${stem}a`],
  );
}

export function resolveAdjectivePattern(
  notes: string | null,
  key: string,
  declension: number | null,
  orthography: string | null = null,
): { masculine: string; pattern: "aum" | "three-e"; keepsE?: boolean } | null {
  const header = parseAdjectiveHeader(notes, key);
  if (header) {
    return { masculine: header.masculine, pattern: header.pattern, keepsE: header.keepsE };
  }

  const trimmed = notes?.trim() ?? "";
  const lemma = lemmaFromKey(key);
  if (!lemma) return null;
  const masculine = masculineFromNotes(trimmed, lemma) ?? masculineFromOrthography(orthography, lemma);
  if (!masculine) return null;

  const word = foldLatin(masculine);
  if (word.endsWith("us") && (declension === null || declension === 1 || declension === 2)) {
    return { masculine, pattern: "aum" };
  }
  if (word.endsWith("er") && (declension === null || declension === 1 || declension === 2)) {
    return { masculine, pattern: "aum", keepsE: keepsE(word) };
  }
  if (word.endsWith("ur") && (declension === null || declension === 1 || declension === 2)) {
    return { masculine, pattern: "aum", keepsE: true };
  }
  if (word.endsWith("is") && (declension === null || declension === 3)) {
    return { masculine, pattern: "three-e" };
  }
  return null;
}

/** -er adjectives whose e stays in the oblique stem when the header gives no feminine to read. */
const KEEPS_E = new Set(["alter", "asper", "miser", "tener", "liber", "lacer", "prosper", "exter", "dexter"]);

export function keepsE(word: string): boolean {
  // Compounds in -fer / -ger keep it (mortifer, armiger); aeger and its kin drop it.
  return KEEPS_E.has(word) || word.endsWith("fer") || /iger$/.test(word);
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
export const PRONOMINAL_ADJECTIVES = new Set([
  "unus",
  "nullus",
  "nonnullus",
  "ullus",
  "solus1",
  "totus1",
  "alter",
  "neuter",
]);

function aumAdjectiveTable(masculine: string, key = "", keepE?: boolean): ParadigmTable | null {
  // Compound-division hyphens (prae-dĭtus, non-nullus) are not part of the forms.
  const word = foldLatin(masculine.replace(/-/g, ""));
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

  // satur, sătŭra, sătŭrum keeps the u like miser keeps the e.
  if (word.endsWith("er") || word.endsWith("ir") || word.endsWith("ur")) {
    const stem = !word.endsWith("er") || (keepE ?? keepsE(word)) ? word : `${word.slice(0, -2)}r`;
    // alter, neuter: pronominal genitive -īus and dative -ī in every gender.
    if (PRONOMINAL_ADJECTIVES.has(key)) {
      return declineAdjectiveGenders(
        [word, `${stem}ius`, `${stem}i`, `${stem}um`, `${stem}o`, word],
        endings(stem, ["a", "ius", "i", "am", "ā", "a"]),
        endings(stem, ["um", "ius", "i", "um", "o", "um"]),
        endings(stem, ["i", "orum", "is", "os", "is", "i"]),
        endings(stem, ["ae", "arum", "is", "as", "is", "ae"]),
        endings(stem, ["a", "orum", "is", "a", "is", "a"]),
      );
    }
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
  const word = foldLatin(masculine.replace(/-/g, ""));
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
  // "tento or tempto": the table is built for the first spelling, which is the entry's lemma.
  if (!header) return null;
  const { lemma, conjugation } = header;
  // sum, eo, fero, … are built by irregular-verbs.ts; volo "to fly" (1) is regular.
  if (IRREGULARS.has(lemma) && conjugation !== 1) return null;

  const deponent = lemma.endsWith("or");
  let pattern: VerbPattern | null = null;
  let stem = "";
  if (deponent) {
    // hortor (1), vereor (2), sequor (3), patior (3, -io), largior (4): the stem is the lemma without -or / -ior.
    if (conjugation === 1) {
      pattern = "1";
      stem = lemma.slice(0, -2);
    } else if (conjugation === 2 && lemma.endsWith("eor")) {
      pattern = "2";
      stem = lemma.slice(0, -3);
    } else if (conjugation === 3 && lemma.endsWith("ior")) {
      pattern = "3io";
      stem = lemma.slice(0, -3);
    } else if (conjugation === 3 && !lemma.endsWith("eor")) {
      pattern = "3";
      stem = lemma.slice(0, -2);
    } else if (conjugation === 4 && lemma.endsWith("ior")) {
      pattern = "4";
      stem = lemma.slice(0, -3);
    }
  } else if (conjugation === 1 && lemma.endsWith("o")) {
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

  if (deponent) {
    const parts = principalStems(header, pattern, stem, true);
    // First-conjugation deponents always form the participle in -ātus, listed or not (adosculor, āri).
    if (conjugation === 1 && !parts.supine) parts.supine = `${stem}at`;
    return conjugate(lemma, stem, pattern, parts, "deponent");
  }
  const principal = principalStems(header, pattern, stem);
  if (!principal.perfect && !principal.supine) {
    // audeo, ausus; gaudeo, gāvīsus: only a participle is listed, so the perfect is deponent in form.
    const participial = principalStems(header, pattern, stem, true);
    if (participial.supine && !participial.supineFutureOnly)
      return conjugate(lemma, stem, pattern, participial, "semi");
  }
  return conjugate(lemma, stem, pattern, principal, header.intransitive ? "intransitive" : "transitive");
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
  /** Present imperative endings, marked: amā, amāte; rege, regite. */
  imperative: readonly [string, string];
  /** A deponent's present imperative, passive in form: hortāre, hortāminī. */
  deponentImperative: readonly [string, string];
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
    imperative: ["ā", "āte"],
    deponentImperative: ["āre", "āminī"],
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
    imperative: ["ē", "ēte"],
    deponentImperative: ["ēre", "ēminī"],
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
    deponentImperative: ["ere", "iminī"],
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
    deponentImperative: ["ere", "iminī"],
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
    imperative: ["ī", "īte"],
    deponentImperative: ["īre", "īminī"],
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

/**
 * How a verb takes its endings:
 * - transitive: active and passive throughout;
 * - intransitive: active, and the passive only impersonally;
 * - deponent: passive in form (hortor), active in meaning, with active participles;
 * - semi: active in the present system, deponent in the perfect (audeo, ausus sum).
 */
type Voice = "transitive" | "intransitive" | "deponent" | "semi";

/**
 * dīc, dūc, fac drop the -e of the present imperative singular (fer is in irregular-verbs.ts).
 * Compounds of dīco and dūco do too (ēdūc, addīc), and so do the compounds that keep -facio
 * (calefac, patefac); those in -ficio keep it (cōnfice). indĭco, āre and ēdŭco, āre are first
 * conjugation and regular (indicā, ēducā).
 */
function shortImperative(lemma: string, pattern: VerbPattern): string | null {
  if (pattern === "3" && /d[iu]co$/.test(lemma)) return lemma.slice(0, -1);
  if (pattern === "3io" && lemma.endsWith("facio")) return lemma.slice(0, -2);
  return null;
}

/** do and the compounds that stay in the first conjugation (circumdo, vēnumdo); addo, reddo are third. */
const DO_VERBS = /^(?:circum|pessum|pessun|venum|venun|satis)?do$/;

/** Semi-deponents with no imperative in use: soleo and its compounds, fido. */
const NO_IMPERATIVE = /^(?:fido|\w*soleo)$/;

const DEPONENT_NOTE = "Deponent verbs are passive in form but active in meaning: hortor means “I encourage”.";
const SEMI_DEPONENT_NOTE =
  "Semi-deponent: the present system is active, but the perfect system is formed like a deponent (participle + sum) with an active meaning.";

/** Verbs (and their compounds) whose future participle stands on the present stem. */
const PRESENT_STEM_FUTURE = /(?:orior|nascor|fruor|^ruo)$/;

function conjugate(
  lemma: string,
  stem: string,
  pattern: VerbPattern,
  principal: PrincipalStems,
  voice: Voice,
): ParadigmTable {
  const system = PRESENT_SYSTEMS[pattern];
  const { perfect, supine } = principal;
  const participlePassive = supine && !principal.supineFutureOnly ? supine : null;
  const withPerfect = (suffixes: readonly string[]) => (perfect ? endings(perfect, suffixes) : null);
  const compound = (auxiliary: readonly string[]) =>
    participlePassive ? auxiliary.map((form, index) => `${participlePassive}${index < 3 ? "us" : "i"} ${form}`) : null;

  const deponent = voice === "deponent";
  const semi = voice === "semi";
  const imperative = deponent
    ? imperativeTable(stem + system.deponentImperative[0], stem + system.deponentImperative[1])
    : semi && NO_IMPERATIVE.test(lemma)
      ? undefined
      : imperativeTable(
          shortImperative(lemma, pattern) ?? stem + system.imperative[0],
          // do keeps its short a outside dās and dā: dā, date.
          DO_VERBS.test(lemma) ? `${stem}ate` : stem + system.imperative[1],
        );
  const passive = voice === "transitive" || voice === "intransitive" ? voice === "transitive" : false;

  let blocks: Array<{ group: string; tenses: string[]; columns: Array<readonly string[] | null> }>;
  if (deponent) {
    blocks = [
      {
        group: "Indicative",
        tenses: INDICATIVE_TENSES,
        columns: [
          endings(stem, system.presentPassive),
          endings(stem + system.imperfect, PASSIVE_ENDINGS),
          endings(stem, system.futurePassive),
          compound(SUM_PRESENT),
          compound(SUM_IMPERFECT),
          compound(SUM_FUTURE),
        ],
      },
      {
        group: "Subjunctive",
        tenses: SUBJUNCTIVE_TENSES,
        columns: [
          endings(stem + system.subjunctive, PASSIVE_ENDINGS),
          endings(stem + system.infinitive, PASSIVE_ENDINGS),
          compound(SUM_SUBJUNCTIVE),
          compound(SUM_IMPERFECT_SUBJUNCTIVE),
        ],
      },
    ];
  } else if (semi) {
    blocks = [
      {
        group: "Indicative",
        tenses: INDICATIVE_TENSES,
        columns: [
          endings(stem, system.present),
          endings(stem + system.imperfect, ACTIVE_ENDINGS),
          endings(stem, system.future),
          compound(SUM_PRESENT),
          compound(SUM_IMPERFECT),
          compound(SUM_FUTURE),
        ],
      },
      {
        group: "Subjunctive",
        tenses: SUBJUNCTIVE_TENSES,
        columns: [
          endings(stem + system.subjunctive, ACTIVE_ENDINGS),
          endings(stem + system.infinitive, ACTIVE_ENDINGS),
          compound(SUM_SUBJUNCTIVE),
          compound(SUM_IMPERFECT_SUBJUNCTIVE),
        ],
      },
    ];
  } else {
    blocks = [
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
  }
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

  // A future participle on mortu-: morior, moriturus, not mortuurus. A few verbs build it on the
  // present stem instead: ŏrĭor, ortus, ŏrĭtūrus (not orturus); nascor, nascĭtūrus; fruor, fruĭtūrus;
  // ruo, ruĭtūrus. A header that spells the participle out (pario, partum, pariturus) wins.
  const future = supine
    ? pattern !== "1" && PRESENT_STEM_FUTURE.test(foldLatin(lemma).replace(/-/g, "")) && !principal.supineFutureOnly
      ? `${stem}itur`
      : supine.endsWith("u")
        ? `${supine.slice(0, -2)}itur`
        : `${supine}ur`
    : null;

  const forms: Array<{ label: string; value: string }> = [];
  if (deponent) {
    forms.push({ label: "Present infinitive", value: stem + system.infinitivePassive });
  } else {
    forms.push({ label: "Present infinitive", value: stem + system.infinitive });
    if (passive) forms.push({ label: "Present passive infinitive", value: stem + system.infinitivePassive });
    if (perfect) forms.push({ label: "Perfect infinitive", value: `${perfect}isse` });
  }
  if ((passive || deponent || semi) && participlePassive) {
    forms.push({
      label: "Perfect " + (passive ? "passive " : "") + "infinitive",
      value: `${participlePassive}us esse`,
    });
  }
  if (future) forms.push({ label: "Future infinitive", value: `${future}us esse` });
  forms.push({
    label: "Present participle",
    value: `${stem}${system.participle}ns, ${stem}${system.participle}ntis`,
  });
  if (participlePassive) {
    forms.push({
      label: passive ? "Perfect passive participle" : "Perfect participle",
      value: `${participlePassive}us, -a, -um`,
    });
  }
  if (future) forms.push({ label: "Future participle", value: `${future}us, -a, -um` });
  forms.push({ label: "Gerund", value: `${stem}${system.participle}ndi` });
  if (passive || deponent) forms.push({ label: "Gerundive", value: `${stem}${system.participle}ndus, -a, -um` });

  return {
    kind: "conjugation",
    columns,
    groups,
    rows: PERSONS.map((label, index) => ({
      label,
      cells: filled.map((forms) => forms[index] ?? ""),
    })),
    ...(imperative ? { imperative } : {}),
    forms,
    note: deponent
      ? DEPONENT_NOTE
      : semi
        ? SEMI_DEPONENT_NOTE
        : voice === "intransitive"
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
export function principalStems(
  header: VerbHeader,
  pattern: VerbPattern,
  stem: string,
  /** Read a participle in -us (hortātus, ausus) as the supine; infinitives and perfects are skipped. */
  participial = false,
): PrincipalStems {
  const result: PrincipalStems = { perfect: null, supine: null, supineFutureOnly: false };
  const clause = foldLatin(header.clause.replace(/\([^()]*\)/g, "")).toLowerCase();
  const pieces = clause.split(",").map((piece) => piece.trim());
  // "ex-istĭmo or existŭmo": the stems follow the first spelling, the entry's own lemma.
  const first = pieces[0]?.split(/\s+(?:or|and)\s+/)[0]?.replace(/\s+/g, "") ?? "";
  if (first.replace(/-/g, "") !== header.lemma) return result;

  const hyphen = first.lastIndexOf("-");
  const prefix = hyphen > 0 ? first.slice(0, hyphen) : "";
  const simplex = hyphen > 0 ? first.slice(hyphen + 1) : first;
  if (!simplex || !stem.startsWith(prefix)) return result;
  const simplexStem = stem.slice(prefix.length);

  for (const raw of pieces.slice(1)) {
    if (/^[1-4]$/.test(raw)) break;
    const listed =
      raw
        .replace(/\s+sum$/, "")
        .split(/\s+(?:or|and)\s+/)[0]
        ?.trim() ?? "";
    if (!/^[a-z]+$/.test(listed)) continue;
    if (participial && /i$/.test(listed)) continue;
    const part = participial && listed.endsWith("us") ? `${listed.slice(0, -2)}um` : listed;
    // rē-ĭcĭo, reiēci: the part already carries the prefix.
    // A one-letter prefix must be followed by the simplex's own first letter: ā-vŏco, ātum and
    // ē-rĭpĭo, eptum only happen to start like the prefix. So does a part with no stem left after it:
    // dī-vendo, dĭtum (divenditum); rĕ-corrĭgo, rectum (recorrectum).
    const whole =
      prefix &&
      part.startsWith(prefix) &&
      part.length > prefix.length + 2 &&
      (prefix.length > 1 || part[1] === simplex[0]) &&
      !BARE_FRAGMENT.test(part.slice(prefix.length));
    const join = (piece: string) =>
      whole ? piece.slice(prefix.length) : joinPrincipalPart(simplex, simplexStem, piece, pattern);
    if (!result.perfect && part.endsWith("i") && !part.endsWith("re")) {
      const joined = join(part);
      if (joined) result.perfect = prefix + joined.slice(0, -1);
    } else if (!result.supine && /(?:um|urus)$/.test(part)) {
      // con-cŭpisco, cŭpīvi, ītum: an inchoative's supine sits on the perfect stem, not on -sc-.
      const inchoative = /sc$/.test(simplexStem) && /^[aei]t/.test(part) && result.perfect?.endsWith(`${part[0]}v`);
      // di-stringo, nxi, ctum: a perfect given with its n and a supine without it (districtum).
      const dropsN = listed === "ctum" && pieces.includes("nxi") && /ng$/.test(simplexStem);
      const joined = dropsN
        ? simplexStem.slice(0, -2) + part
        : inchoative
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
  "a ab abs ac ad af ag al an ante ap ar as at circum co col com con cor de di dis e ex in im il ir inter intro manu ob oc of op per prae praeter pro prod re red se su sub suc suf sup sus super trans tra".split(
    " ",
  ),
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
    // psallo, i: the ending alone.
    if (part === "i") return stem + part;
    // candesco, ui: the perfect of the verb under the inchoative (candui); a-scisco, īvi, ītum: ascivi.
    if (part === "ui" && /[aei]sc$/.test(stem)) return stem.slice(0, -3) + part;
    if (/^i[vit]/.test(part) && /isc$/.test(stem)) return stem.slice(0, -3) + part;
    // in-volvo, ūtum: the v of -lv- becomes the u (involutum).
    if (part.startsWith("ut") && stem.endsWith("lv")) return stem.slice(0, -1) + part;
    // ămo, āvi; mŏnĕo, ŭi; audĭo, īvi: the regular ending after the stem (stătŭo, ŭi: one u).
    if (SUFFIX_VOWELS[pattern].test(part) && part.slice(0, 2) !== simplex.slice(0, 2)) {
      return stem.endsWith(part[0]) ? stem.slice(0, -1) + part : stem + part;
    }
    // sŭper-illĭno, illĭtum: written in full.
    if (part.length >= 5 && part.startsWith(simplex.slice(0, 3))) return part;
    // ăd-ĭpiscor, eptus and ĭn-unguo, unxi: neither -isc- nor the u of gu belongs to the root.
    const root = stem.replace(/isc$/, "").replace(/([gq])u$/, "$1");
    const vowel = Math.max(...[..."aeiou"].map((letter) => root.lastIndexOf(letter)));
    // intellĕgo, exi; ăpĕrĭo, ĕrŭi; immitto, īsi: the part replaces the stem from its last matching
    // vowel; a part of one syllable replaces only the last one (pĕrĭmo, ēmi: peremi).
    let at = root.lastIndexOf(part[0]);
    if (at > 0 && /^[aeiou][^aeiou]+(?:i|um|urus)$/.test(part)) at = vowel;
    if (at > 0) return root.slice(0, at) + part;
    // ĕmo, ēmi; ardeo, arsi: written in full (but not trans-ădĭgo, actum or sub-ērĭgo, ectum).
    if (part[0] === simplex[0] && (part[1] === simplex[1] || vowel <= 0)) return part;
    // dĭrĭmo, ēmi; sŭbĭgo, ēgi: an unhyphenated compound changes its last stem vowel.
    if (vowel > 0) return root.slice(0, vowel) + part;
    // ăgo, ēgi: a full form with a different vowel.
    return part.length >= 3 ? part : null;
  }
  // succensĕo, sŭi: the stem's own last consonant, repeated before the ending.
  if (/^[^aeiou]ui$/.test(part) && stem.endsWith(part[0]) && !stem.endsWith("sc")) return stem + part.slice(1);
  // sĕro, tum: r stays before t (sertum).
  if (part === "tum" && stem.endsWith("r")) return stem + part;
  // in-surgo, rectum: surgo is sub + rego, so its r is doubled (insurrectum).
  if (part.startsWith("re") && stem.endsWith("surg")) return stem.slice(0, -1) + part;
  if (!BARE_FRAGMENT.test(part)) {
    // Written in full after a prefix L&S did not hyphenate: suspĭcĭo, spexi.
    for (let at = 1; at < simplex.length - 1; at += 1) {
      if (simplex.startsWith(part.slice(0, 2), at) && PREFIXES.has(simplex.slice(0, at))) {
        return simplex.slice(0, at) + part;
      }
    }
    // Written in full: mitto, mīsi; căpĭo, cēpi; con-sisto, stĭti (but not rē-spondĕo, sum).
    if (part[0] === simplex[0]) return part;
    // tollo, sustŭli, sublātum: a word of its own, on another stem.
    if (!simplex.includes(part[0]) && /^[^aeiou]+[aeiou]+[^aeiou]+[aeiou]+[^aeiou]+(?:i|um|urus)$/.test(part))
      return part;
  }
  // dē-lĕo, lēvi; jungo, nxi; mănĕo, nsi: join at the consonant the part starts with.
  const first = part[0];
  if (BARE_FRAGMENT.test(part)) {
    // An ending alone joins at the end of the stem, never across a vowel (suspendo, sum is not
    // sus- + sum); the u of gu and qu is no vowel (di-stinguo, nxi; dis-torquĕo, rsi). An ending
    // that opens with two consonants replaces a doubled one (inter-curro, rsum).
    let at = stem.lastIndexOf(first);
    if (at > 0 && /^[^aeiou]{2}/.test(part) && stem[at - 1] === first) at -= 1;
    if (at > 0 && !/[aeiou]/.test(stem.slice(at).replace(/([gq])u$/, "$1"))) return stem.slice(0, at) + part;
  } else {
    // A doubled consonant stays doubled: ex-pallesco, lui.
    const found = simplex.indexOf(first, 1);
    const at = simplex[found + 1] === first ? found + 1 : found;
    if (at > 0 && at < stem.length) return simplex.slice(0, at) + part;
  }
  // x and ct absorb a final c, g, h, gu, or qu (dūco, xi; flecto, xi; cŏquo, ctum);
  // other parts replace one consonant (scrībo, psi; sentĭo, si; dē-fendo, sum).
  // misc- loses its whole ending before xt (ad-miscĕo, xtum: admixtum).
  if (part.startsWith("xt") && stem.endsWith("sc")) return stem.slice(0, -2) + part;
  const bare = stem.replace(/^(?:x|ct)/.test(part) ? /(?:[gq]u|ct|[cgh])$/ : /(?:qu|[^aeiou])$/, "");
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
  {
    lemma: (stem) => (stem.endsWith("er") || stem.endsWith("ir") ? stem : null),
    suffixes: ["orum", "os", "um", "is", "o", "i"],
  },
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
  return [...table.rows, ...(table.imperative?.rows ?? [])].some((row) =>
    row.cells.some((cell) => foldLatin(cell) === folded),
  );
}

function flatEndings(forms: readonly [readonly string[], readonly string[], readonly string[]]): string[] {
  return [...new Set(forms.flat())];
}

/**
 * Blank out a parenthesis right after the lemma ("colligo (conl-), legi, ...",
 * "aspernor (wrongly ads-), atus, 1") so the principal parts after it are read.
 * Spaces keep every index the same for `indexAt`; `span` is the blanked range.
 */
function maskLemmaParenthesis(loose: string, lemma: string): { loose: string; span: [number, number] | null } {
  const paren = /^\s*\((?:[^()]|\([^()]*\))*\)/.exec(loose.slice(lemma.length));
  if (!paren) return { loose, span: null };
  const end = lemma.length + paren[0].length;
  return {
    loose: loose.slice(0, lemma.length) + " ".repeat(paren[0].length) + loose.slice(end),
    span: [lemma.length, end],
  };
}

function loosen(
  input: string,
  maxLoose: number,
): {
  loose: string;
  indexAt: (looseIndex: number) => number | null;
} {
  let loose = "";
  const origins: number[] = [];
  for (let index = 0; index < input.length && loose.length < maxLoose;) {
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
