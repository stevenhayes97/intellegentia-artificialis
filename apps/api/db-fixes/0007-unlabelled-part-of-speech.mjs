// Give a part_of_speech to the rows the Lewis & Short converter left NULL.
//
// 9,382 entries have part_of_speech = NULL (916 of them have curated learner
// definitions, so learners see them). The converter labelled an entry only when
// it found a label such as "adj." or "v. a." somewhere in the article; for these
// rows it found none, so it also never parsed the header. The raw header is
// still the start of main_notes: "ab-dūco, xi, ctum, 3" (verb), "abdĭtus, a, um,
// Part. of abdo" (participle), "abagio, ōnis, the supposed ..." (noun).
//
// The label is worked out from that header, using canonical labels only: noun,
// verb, adjective, participle, adverb, preposition, conjunction, interjection,
// pronoun, numeral. In order:
//
//   0. false readings ("a false read. for ...") and any row listed in the
//      companion file 0007-unlabelled-part-of-speech.tsv (hand decisions for the
//      residue the rules cannot settle) come first;
//   1. participle   "<lemma>, a, um, Part. of X", "P. a.", "entis, Part. [verb]";
//   2. verb         principal parts and a conjugation digit ("āvi, ātum, 1",
//                   deponent "ātus, 1", "ere, 3"), or just an infinitive
//                   ("accessĭto, āre", "corruspor, āri");
//   3. adjective    "a, um", "ĕra, ĕrum", "is, e" / "e" headers, and one-ending
//                   participial adjectives in -ns;
//   4. numeral      distributives "deni, ae, a";
//   5. noun         "<lemma>, <genitive>, m./f./n." and genitive-only headers
//                   ("Achilla, ae", "cornus, ūs");
//   6. adverb / preposition / conjunction / interjection / pronoun from an
//      explicit "adv." / "prep." / ... marker right after the lemma.
//
// A header followed by "v. X" ("pessus, i, v. 2. pessum", "Cartheius, a, um, v.
// Carthago") still states what kind of word it is, so it is labelled; a row that
// is only "<lemma>, v. X" ("foetor, v. fetor") says nothing and stays NULL.
// Pass --strict-xref to leave every "v. X" row NULL instead.
//
// What is written, per label:
//   noun        part_of_speech, title_orthography, title_genitive, gender
//               (M/F/N/Comm, left NULL when the header gives none), declension
//               (only where the genitive makes it unambiguous, as in 0002), and
//               main_notes reduced to what follows the header. Fix 0008 later
//               fills declensions from the genitive.
//   adjective   part_of_speech, title_orthography, title_genitive (the endings),
//               declension (1 first/second, 3 third), main_notes trimmed, using
//               the parsing of 0004. Gender stays NULL.
//   everything else   the label only (parseVerbHeader reads verbs straight from
//               main_notes).
//
// Stays NULL, with the reason reported: cross-reference only, false reading,
// bare glossary quotation, foreign word, no header (lemma alone), and headers
// that are undeterminable. raw_json is left as the import record. Only rows whose
// part_of_speech is still NULL are touched, so a second run changes nothing.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0007-unlabelled-part-of-speech.mjs            # report only
//   node apps/api/db-fixes/0007-unlabelled-part-of-speech.mjs --verbose  # list every row
//   node apps/api/db-fixes/0007-unlabelled-part-of-speech.mjs --apply    # write to lewis_short.db
//   ... --db /tmp/copy.db                                                # target a copy
//   ... --strict-xref                                                    # no label for "v. X" rows

import { DatabaseSync } from "node:sqlite";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const verbose = args.includes("--verbose");
const strictXref = args.includes("--strict-xref");
const dbArg = args.indexOf("--db");
const databaseFile =
  dbArg >= 0 ? resolve(args[dbArg + 1] ?? "") : fileURLToPath(new URL("../lewis_short.db", import.meta.url));
const tsvFile = fileURLToPath(new URL("./0007-unlabelled-part-of-speech.tsv", import.meta.url));
if (!existsSync(databaseFile)) {
  console.error(`database not found: ${databaseFile}`);
  process.exit(1);
}
const db = new DatabaseSync(databaseFile, { readOnly: !apply });

const LABELS = new Set([
  "noun",
  "verb",
  "adjective",
  "participle",
  "adverb",
  "preposition",
  "conjunction",
  "interjection",
  "pronoun",
  "numeral",
]);

// ---------------------------------------------------------------------------
// Shared pieces (copied from 0002 and 0004; nothing is imported from them).

const WORD = String.raw`[\p{L}\p{M}][\p{L}\p{M}\-‡_]*`;
const PAREN = String.raw`(?:\s*\((?:[^()]|\([^()]*\))*\))*`;
const LEMMA_SRC = String.raw`(${WORD})${PAREN}(?:,?\s+(?:or|and)\s+-?${WORD}${PAREN})*`;
const LEMMA = new RegExp(String.raw`^${LEMMA_SRC}`, "u");
const NOT_GENITIVE = String.raw`(?!(?:and|or|also|v|sc|cf|id|abl|acc|gen|dat|nom|voc|plur|sing|adv|adj|prep|conj|interj|pron|num|subst|part|etc)(?:[.,\s]|$))`;
const GENITIVE = String.raw`(?:indecl\.|${NOT_GENITIVE}\p{Ll}[\p{L}\p{M}\-]*)${PAREN}(?:\s+(?:or|and)\s+(?:indecl\.|${WORD}))?`;
const ALTERNATE = String.raw`(?:,\s*(?:and|or)\s+-?${WORD}${PAREN},\s*${GENITIVE}${PAREN})*`;
const GENDER = String.raw`((?:m|f|n|comm|c)\.(?:\s*(?:\((?:m|f|n)\.\)|(?:and|or)\s+(?:m|f|n)\.))?)`;
const NOUN_HEADER = new RegExp(
  String.raw`^${LEMMA_SRC}[,.]\s*(${GENITIVE})${PAREN}${ALTERNATE}(?:[,.]\s*|\s+)${GENDER}`,
  "u",
);
// "Achilla, ae, v. Achilles", "abagio, ōnis, the supposed ...": genitive, no gender.
const NOUN_GENITIVE_ONLY = new RegExp(
  String.raw`^${LEMMA_SRC}[,.]\s*(${GENITIVE})${PAREN}${ALTERNATE}(?=[,;.]|\s+v\.|\s+\(|\s*$)`,
  "u",
);
// What a genitive looks like once accents are gone; anything else after the
// lemma ("persona comica", "dicebant pro") is running text, not a header.
const GENITIVE_SHAPE =
  /^(?:indecl\.|(?:[a-z]{0,9}(?:is|os|ys|ae|ei|us|um|on|es)|i|ii|ius)(?:\s+(?:or|and)\s+[a-z]{1,9})?)$/;

const ENDING = String.raw`-?[\p{Ll}\p{M}_]+`;
const AFTER = String.raw`(?=[\s,;:.\[(=]|$)`;
const AFTER_RE = new RegExp(AFTER, "u");
const ADJ_HEAD = new RegExp(String.raw`^${LEMMA_SRC},\s*`, "u");
const ADJ_ONE = new RegExp(String.raw`^(${ENDING})${PAREN}`, "u");
const ADJ_NEXT = new RegExp(String.raw`^,\s*(${ENDING})${PAREN}${AFTER}`, "u");
const GENDER_NEXT = /^[,.]?\s*(?:m|f|n|comm|c)\.(?=[\s,;:.(\[]|$|\p{L})/u;

function fold(text) {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}
function foldKeepCase(text) {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "");
}
function stripParens(text) {
  return text
    .replace(/\s*\((?:[^()]|\([^()]*\))*\)/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
function trailing(rest) {
  return rest
    .replace(/^[\s,;:.]+/, "")
    .replace(/^=\s*/, "")
    .replace(/[\[\]]/g, "")
    .trim();
}
function genderCode(marker) {
  const lower = marker.toLowerCase().replace(/\s+/g, " ");
  if (lower.startsWith("comm") || lower.startsWith("c.")) return "Comm";
  if (/^(m\.\s*(?:and|or)\s+f\.|f\.\s*(?:and|or)\s+m\.|m\.\s*\(f\.\)|f\.\s*\(m\.\))/.test(lower)) return "Comm";
  return lower[0].toUpperCase();
}
// Only the unambiguous textbook endings (0002).
function nounDeclension(orthography, genitive) {
  const lemma = fold(orthography);
  const folded = fold(genitive.split(/\s+(?:or|and)\s+/)[0] ?? "");
  if (folded === "indecl.") return null;
  if (folded === "ae") return 1;
  if (folded === "i" || folded === "ii") return 2;
  if (/^[a-z]*[^e]i$/.test(folded) && /[ei]r$/.test(lemma)) return 2;
  if (folded.endsWith("is") && folded.length > 2) return 3;
  if (folded === "us" && /us?$/.test(lemma)) return 4;
  if (folded.endsWith("ei") && lemma.endsWith("es")) return 5;
  return null;
}
// 1 = first/second, 3 = third, null = leave alone (0004).
function adjectiveDeclension(orthography, endings) {
  const lemma = fold(orthography);
  const parts = endings.map((p) => fold(p).replace(/^-/, ""));
  if (parts.length === 2) {
    const [f, n] = parts;
    if (f.endsWith("a") && n.endsWith("um")) return 1;
    if (f.endsWith("ae") && n.endsWith("a") && lemma.endsWith("i")) return 1;
    if (f.endsWith("is") && n.endsWith("e") && lemma.endsWith("er")) return 3;
    return null;
  }
  const [only] = parts;
  if (only === "e" && /is$/.test(lemma)) return 3;
  if (only.length >= 3 && only.endsWith("is") && !/is$/.test(lemma)) return 3;
  return null;
}
const clean = (e) => e.replace(/_/g, "").trim();

/** Adjective header: lemma, endings, declension, characters used; or a reason. */
function parseAdjectiveHeader(notes) {
  const head = ADJ_HEAD.exec(notes);
  if (!head) return { reason: "no header" };
  let used = head[0].length;
  const first = ADJ_ONE.exec(notes.slice(used));
  if (!first) return { reason: "no ending after the lemma" };
  used += first[0].length;
  const e1 = clean(first[1]);
  if (!AFTER_RE.test(notes.slice(used))) return { reason: `ending "${e1}" runs on` };
  const second = ADJ_NEXT.exec(notes.slice(used));
  if (second) {
    const e2 = clean(second[1]);
    const declension = adjectiveDeclension(head[1], [e1, e2]);
    if (declension != null)
      return { orthography: head[1], endings: `${e1}, ${e2}`, declension, used: used + second[0].length };
  }
  if (GENDER_NEXT.test(notes.slice(used))) return { reason: "noun header" };
  const declension = adjectiveDeclension(head[1], [e1]);
  if (declension == null) return { reason: `endings "${e1}"` };
  return { orthography: head[1], endings: e1, declension, used, single: true };
}

// ---------------------------------------------------------------------------
// Rules.

// Text that follows the lemma, accents removed, case kept ("Part." vs "part.").
function afterLemma(notes) {
  const m = LEMMA.exec(notes);
  return m ? { lemma: m[1], rest: notes.slice(m[0].length) } : { lemma: null, rest: notes };
}

const FALSE_READING =
  /\bfalse(?:ly)?\s+(?:read|assumed|form)|\bMSS?\.\s+read|\b(?:erroneous|wrong|incorrect)\s+reading/i;
const PARTICIPLE = /^,\s*(?:[a-z\- ]+(?:,\s*[a-z\- ]+){0,2},\s*)?(?:Part|P\. a)\./;
// "āvi, ātum, 1", "ātus, 1", "ere, 3", "pĕrītus and pertus, 4", "1"
const VERB_DIGIT = /^,\s*(?:(?:[a-z\- ]{1,40}|irr\.|anom\.|def\.),\s*){0,4}[1-4](?![\p{L}\d])/u;
const VERB_INFINITIVE = /^,\s*(?:are|ere|ire|ari|eri|iri)(?=[,.;\s)]|$)/;
// Irregular verbs: "sŭb-infĕro, tŭli, ferre", "ob-sum, fŭi, esse".
const VERB_IRREGULAR =
  /^,\s*(?:[a-z\- ]{1,30},\s*){0,3}(?:ferre|esse|velle|nolle|malle|posse|ire|fieri|dare|stare)(?=[,.;\s)]|$)/;
// Roman gentile names: "Aebūtĭus, a" (first sense "Name of a Roman gens").
const GENS_HEADER = /^,\s*a\s*$/;
const ADVERB = /^[,\s]*(?:[a-z\- ]{0,20},\s*)?adv\./i;
const MARKERS = [
  [/^[,.\s]*(?:v\.\s+)?prep\./i, "preposition"],
  [/^[,.\s]*conj\./i, "conjunction"],
  [/^[,.\s]*interj\./i, "interjection"],
  [/^[,.\s]*pron\./i, "pronoun"],
  [/^[,.\s]*num\./i, "numeral"],
];
const XREF = /^[,;.\s]*(?:Part\.,?\s*)?v\.?\s/;

/**
 * Decide the label for one row. Returns { label, fill?, reason? }:
 *   label  canonical label, or null (stay NULL) with `reason`;
 *   fill   what to write besides the label (noun / adjective only).
 */
function classify(row) {
  const notes = (row.main_notes ?? "").trim().replace(GLUED_ADJECTIVE, "$1 ");
  const folded = foldKeepCase(notes);
  const { lemma, rest } = afterLemma(folded);
  const noHeader = !lemma || /^[\s.]*$/.test(rest);

  if (!notes) return { label: null, reason: "no header (empty main_notes)" };
  if (FALSE_READING.test(notes.slice(0, 160))) return { label: null, reason: "false reading" };

  const result = classifyHeader(row, notes, folded, rest);
  if (result.label) {
    if (result.xref && strictXref) return { label: null, reason: "cross-reference (strict)" };
    return result;
  }

  // The first sense often opens with the article's own label ("Adj., ...",
  // "V. dep. a., ..."); glossary and foreign rows are not trusted that way.
  if (row.entry_type !== "gloss" && row.entry_type !== "foreign") {
    const bySense = labelFromSense(row.first_sense);
    if (bySense && !strictXref)
      return { label: bySense, source: "sense", fill: senseFill(bySense, notes), xref: false };
  }
  if (result.reason) return result;

  if (row.entry_type === "gloss") return { label: null, reason: "bare glossary quotation" };
  if (row.entry_type === "foreign") return { label: null, reason: "foreign word" };
  if (noHeader) return { label: null, reason: "no header (lemma alone)" };
  if (/^[,;.\s]*(?:Part\.,?\s*)?v\.?\s/.test(rest)) return { label: null, reason: "cross-reference only" };
  return { label: null, reason: "undeterminable header" };
}

// "accūsātīvus, a, umid., prop. ..." : the converter dropped the bracket that
// separated the ending from the etymology.
const GLUED_ADJECTIVE = new RegExp(String.raw`^(${LEMMA_SRC},\s*a,\s*um)(?=\p{L})`, "u");

// The first sense often opens with the article's own label: "Adj., ...",
// "Temp. adv.", "Praep. c. abl.", "V. dep. [gradior], ...", "Card. num.".
const SENSE_LABELS = [
  [/^(?:Adj\b|adj\b)/, "adjective"],
  [
    /^(?:V\.?\s*(?:a|n|dep|freq|inch|incho|impers|defect|def|pass|desid|intens)\b|v\.\s*(?:a|n|dep)\b|Perf\.|Impers\.|Part\. perf)/,
    "verb",
  ],
  [/^(?:(?:Temp|Loc|Interrog|Demonstr|Relat|Correl|Comp|Sup|Affirm|Negat)\.\s*)?[Aa]dv\b/, "adverb"],
  [/^Prae?p\b/, "preposition"],
  [/^(?:Interrog\.\s*)?(?:Conj|Cong)\b/, "conjunction"],
  [/^Interj\b/, "interjection"],
  [/^(?:(?:Indef|Interrog|Relat|Demonstr|Reflex|Poss|Pers)\.\s*)?[Pp]ron\b/, "pronoun"],
  [/^(?:Card\.\s*num|Indef\.\s*indecl\.\s*num|Num\b|Ordinal)/, "numeral"],
];
function labelFromSense(sense) {
  const text = (sense ?? "").trim();
  for (const [re, label] of SENSE_LABELS) if (re.test(text)) return label;
  return null;
}
/** A label taken from the first sense still lets us fill an adjective header. */
function senseFill(label, notes) {
  if (label !== "adjective") return null;
  const adj = parseAdjectiveHeader(notes);
  if (!adj.orthography) return null;
  return {
    kind: "adjective",
    orthography: adj.orthography,
    genitive: adj.endings,
    declension: adj.declension,
    mainNotes: adjectiveTrailing(notes.slice(adj.used)),
  };
}

/**
 * Parentheses removed ("tutor, ātus (Plaut. Ps. 1, 5), 1" -> "tutor, ātus, 1"),
 * including one the importer left open: it split sentences inside a long
 * parenthesis, so the rest of it sits in the first sense.
 */
function cleanRest(text) {
  let out = text;
  for (let i = 0; i < 4; i += 1) out = out.replace(/\([^()]*\)/g, "");
  return out.replace(/\(.*$/s, "").replace(/\s+([,;.])/g, "$1");
}
function unclosed(text) {
  let depth = 0;
  for (const ch of text) {
    if (ch === "(") depth += 1;
    else if (ch === ")") depth -= 1;
  }
  return depth > 0;
}

/** Participle / verb from the text after the lemma, or null. */
function verbOrParticiple(rest) {
  if (PARTICIPLE.test(rest)) {
    const xref = /Part\.,?\s*(?:\[[^\]]*\]\s*)?(?:from\s+\S+\s*)?[,;]?\s*v\.\s/.test(rest.slice(0, 80));
    return { label: "participle", xref };
  }
  const f = fold(rest);
  if (VERB_DIGIT.test(f) || VERB_INFINITIVE.test(f) || VERB_IRREGULAR.test(f)) {
    return { label: "verb", xref: /^,\s*(?:are|ere|ire|ari|eri|iri)\s*,\s*v\.\s/.test(f) };
  }
  return null;
}

function classifyHeader(row, notes, folded, rest) {
  const lower = rest;

  // 1-2. participle, verb
  const direct = verbOrParticiple(cleanRest(rest));
  if (direct) return direct;
  if (unclosed(notes) && row.lead_senses) {
    const joined = afterLemma(foldKeepCase(`${notes} ${row.lead_senses}`)).rest;
    const viaSenses = verbOrParticiple(cleanRest(joined));
    if (viaSenses) return { ...viaSenses, xref: false };
  }

  // 3. adjective (before nouns: parseAdjectiveHeader refuses headers with a gender)
  const adj = parseAdjectiveHeader(notes);
  if (adj.orthography) {
    const lemmaFold = fold(adj.orthography);
    const single = adj.single === true;
    const oneEndingAdjective =
      single && adj.declension === 3 && /ns$/.test(lemmaFold) && /ntis$/.test(fold(adj.endings));
    const twoEnding = !single;
    const eEnding = single && fold(adj.endings) === "e";
    if (twoEnding || eEnding || oneEndingAdjective) {
      const after = notes.slice(adj.used);
      // numeral distributives: deni, ae, a
      if (twoEnding && /^ae,\s*a$/.test(fold(adj.endings)) && NUMERAL_LEMMA.test(lemmaFold)) {
        return { label: "numeral", xref: XREF.test(after), fill: null };
      }
      return {
        label: "adjective",
        xref: XREF.test(after),
        fill: {
          kind: "adjective",
          orthography: adj.orthography,
          genitive: adj.endings,
          declension: adj.declension,
          mainNotes: adjectiveTrailing(after),
        },
      };
    }
    // single 3rd-declension genitive (felix, icis / abagio, onis): noun or adjective, see below
  }

  // 4. noun with a gender marker
  const whole = NOUN_HEADER.exec(notes);
  if (whole && !/\bv\.\s*(?:n|a|dep|freq|inch|impers)\./u.test(notes.slice(0, 80))) {
    const genitive = stripParens(whole[2]);
    return {
      label: "noun",
      xref: XREF.test(notes.slice(whole[0].length)),
      fill: {
        kind: "noun",
        orthography: whole[1],
        genitive,
        gender: genderCode(whole[3]),
        declension: nounDeclension(whole[1], genitive),
        mainNotes: trailing(notes.slice(whole[0].length)),
      },
    };
  }

  // 5. noun, genitive only
  const g = NOUN_GENITIVE_ONLY.exec(notes);
  if (g && GENITIVE_SHAPE.test(fold(stripParens(g[2])))) {
    const genitive = stripParens(g[2]);
    const lemmaFold = fold(g[1]);
    const genFold = fold(genitive.split(/\s+(?:or|and)\s+/)[0] ?? "");
    const after = notes.slice(g[0].length);
    // "Aegeria, i. q. Egeria", "mecum, i. e. cum me": an abbreviation, not a genitive.
    if (/^\s*\.?\s*(?:q|e)\./.test(after) && /^(?:i|ii)$/.test(genFold)) {
      return { label: null, reason: "cross-reference only" };
    }
    // "bacca, baccalis, etc.": a related word, not a genitive.
    const stem = lemmaFold.replace(/[^a-z]/g, "").slice(0, 3);
    if (genFold.length > 4 && stem.length === 3 && genFold.startsWith(stem)) return {};
    const bySense = row.entry_type === "gloss" ? null : labelFromSense(row.first_sense);
    if (bySense) return { label: bySense, xref: false, fill: senseFill(bySense, notes) };
    // "capso, is, it", "compĕrĕo, ĭi, īre", "illīquor, i": a verb form, not a genitive.
    if (/(?:o|eo|io|or|im)$/.test(lemmaFold) && /^(?:i|ii|is)$/.test(genFold)) return {};
    let label = genitiveKind(lemmaFold, genFold);
    if (label === "ambiguous") {
      if (/\badj\./.test((row.first_sense ?? "").slice(0, 150))) label = "adjective";
      else if (/^[A-Z]/.test(g[1]) && /(?:is|os|on|ys)$/.test(genFold)) label = "noun";
      else label = null;
    }
    if (label === "noun") {
      return {
        label,
        xref: XREF.test(after),
        fill: {
          kind: "noun",
          orthography: g[1],
          genitive,
          gender: null,
          declension: nounDeclension(g[1], genitive),
          mainNotes: trailing(after),
        },
      };
    }
    if (label === "adjective") return { label, xref: XREF.test(after), fill: senseFill(label, notes) };
    return { label: null, reason: "genitive-only header, noun or adjective unclear" };
  }

  // 5b. gentile name, "Aebūtĭus, a": a noun; -ius nouns are second declension.
  if (GENS_HEADER.test(cleanRest(lower)) && /^Name of\b/.test((row.first_sense ?? "").trim())) {
    const m = LEMMA.exec(notes);
    const declension = /ius$/.test(fold(m[1])) ? 2 : null;
    return {
      label: "noun",
      xref: false,
      fill: { kind: "noun", orthography: m[1], genitive: null, gender: null, declension, mainNotes: "" },
    };
  }

  // 6. explicit marker right after the lemma
  if (ADVERB.test(lower)) return { label: "adverb", xref: false };
  for (const [re, label] of MARKERS) if (re.test(lower)) return { label, xref: false };

  return {};
}

const NUMERAL_LEMMA = /(?:^|[^a-z])(?:[a-z]*[ec]?eni|bini|trini|quaterni|quini|seni|septeni|octoni|noveni|deni)$/;

function adjectiveTrailing(rest) {
  return trailing(rest).replace(/^adj\.\s*/, "");
}

/** Genitive-only header: "noun", or "ambiguous" when an adjective is possible. */
function genitiveKind(lemma, gen) {
  if (gen === "indecl.") return "noun";
  if (/^(?:ae|arum|orum|um|ium|ei|ii|i|is|es|ys|os)$/.test(gen)) return "noun";
  if (gen === "us") return /us$/.test(lemma) ? "noun" : "ambiguous";
  // third declension genitive (onis, inis, oris, atis, ...): a noun unless the
  // lemma looks like an adjective (-x, -ns, -ps, -rs, -ls)
  if (/is$/.test(gen) && gen.length > 2) return /(?:x|ns|ps|rs|ls)$/.test(lemma) ? "ambiguous" : "noun";
  return "ambiguous";
}

// ---------------------------------------------------------------------------
// Hand decisions.

const manual = new Map();
if (existsSync(tsvFile)) {
  for (const line of readFileSync(tsvFile, "utf8").split("\n")) {
    if (!line.trim() || line.startsWith("#")) continue;
    const [key, label, ...note] = line.split("\t");
    if (key === "entry_key") continue;
    if (!LABELS.has(label)) {
      console.error(`${tsvFile}: unknown label "${label}" for ${key}`);
      process.exit(1);
    }
    manual.set(key, { label, note: note.join("\t").trim() });
  }
}

// ---------------------------------------------------------------------------

const rows = db
  .prepare(
    `
    SELECT e.entry_key, e.entry_type, e.main_notes,
           (SELECT s.sense_text FROM senses s WHERE s.entry_key = e.entry_key ORDER BY s.sort_key LIMIT 1) AS first_sense,
           (SELECT group_concat(t, ' ') FROM (SELECT s.sense_text AS t FROM senses s WHERE s.entry_key = e.entry_key ORDER BY s.sort_key LIMIT 3)) AS lead_senses
    FROM entries e
    WHERE e.part_of_speech IS NULL
    ORDER BY e.entry_key
  `,
  )
  .all();
const curated = new Set(
  db
    .prepare(`SELECT DISTINCT entry_key FROM curated_definitions`)
    .all()
    .map((r) => r.entry_key),
);

const decisions = [];
for (const row of rows) {
  const notes = (row.main_notes ?? "").trim();
  const hand = manual.get(row.entry_key);
  let d;
  if (hand) {
    d = { label: hand.label, source: "tsv", note: hand.note, fill: handFill(row, hand.label, notes) };
  } else {
    d = { ...classify(row), source: "rules" };
  }
  decisions.push({ row, ...d });
}

/** For hand-labelled nouns and adjectives, fill what the header allows. */
function handFill(row, label, notes) {
  const folded = foldKeepCase(notes);
  if (label === "noun") {
    const whole = NOUN_HEADER.exec(notes);
    if (whole) {
      const genitive = stripParens(whole[2]);
      return {
        kind: "noun",
        orthography: whole[1],
        genitive,
        gender: genderCode(whole[3]),
        declension: nounDeclension(whole[1], genitive),
        mainNotes: trailing(notes.slice(whole[0].length)),
      };
    }
    const g = NOUN_GENITIVE_ONLY.exec(notes);
    if (g) {
      const genitive = stripParens(g[2]);
      return {
        kind: "noun",
        orthography: g[1],
        genitive,
        gender: null,
        declension: nounDeclension(g[1], genitive),
        mainNotes: trailing(notes.slice(g[0].length)),
      };
    }
  }
  if (label === "adjective") {
    const adj = parseAdjectiveHeader(notes);
    if (adj.orthography) {
      return {
        kind: "adjective",
        orthography: adj.orthography,
        genitive: adj.endings,
        declension: adj.declension,
        mainNotes: adjectiveTrailing(notes.slice(adj.used)),
      };
    }
  }
  void folded;
  return null;
}

// ---------------------------------------------------------------------------
// Report.

const count = (items, key) => {
  const out = {};
  for (const i of items) out[key(i)] = (out[key(i)] ?? 0) + 1;
  return Object.fromEntries(Object.entries(out).sort((a, b) => b[1] - a[1]));
};
const labelled = decisions.filter((d) => d.label);
const left = decisions.filter((d) => !d.label);
const examples = (list, n = 4) =>
  list
    .slice(0, n)
    .map((d) => `${d.row.entry_key} (${clip(d.row.main_notes, 34)})`)
    .join(" · ");
function clip(text, n) {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
}

console.log(
  `part_of_speech = NULL rows:          ${rows.length} (${rows.filter((r) => curated.has(r.entry_key)).length} curated)`,
);
console.log(
  `  labelled:                          ${labelled.length} (${labelled.filter((d) => curated.has(d.row.entry_key)).length} curated; ${labelled.filter((d) => d.source === "tsv").length} from the .tsv)`,
);
const byLabel = count(labelled, (d) => d.label);
for (const [label, n] of Object.entries(byLabel)) {
  const list = labelled.filter((d) => d.label === label);
  console.log(`    ${label.padEnd(12)} ${String(n).padStart(5)}   e.g. ${examples(list)}`);
}
const viaXref = labelled.filter((d) => d.xref).length;
console.log(`    of which header + "v. X" cross-reference: ${viaXref}`);
console.log(
  `  left NULL:                         ${left.length} (${left.filter((d) => curated.has(d.row.entry_key)).length} curated)`,
);
for (const [reason, n] of Object.entries(count(left, (d) => d.reason))) {
  const list = left.filter((d) => d.reason === reason);
  console.log(`    ${reason.padEnd(52)} ${String(n).padStart(5)}   e.g. ${examples(list, 3)}`);
}
const nouns = labelled.filter((d) => d.fill?.kind === "noun");
const adjs = labelled.filter((d) => d.fill?.kind === "adjective");
console.log(
  `  nouns with header parsed:          ${nouns.length} of ${byLabel.noun ?? 0} (gender ${JSON.stringify(count(nouns, (d) => d.fill.gender ?? "none"))}; declension ${JSON.stringify(count(nouns, (d) => d.fill.declension ?? "null"))})`,
);
console.log(
  `  adjectives with header parsed:     ${adjs.length} of ${byLabel.adjective ?? 0} (declension ${JSON.stringify(count(adjs, (d) => d.fill.declension))})`,
);

if (verbose) {
  console.log("\n--- labelled");
  for (const d of labelled) {
    const f = d.fill;
    console.log(
      `${d.row.entry_key} | ${d.label} | ${d.source}${d.xref ? " xref" : ""} | ${f ? `${f.orthography} / ${f.genitive} / ${f.gender ?? "-"} / ${f.declension ?? "-"}` : "label only"} | ${clip(d.row.main_notes, 70)}`,
    );
  }
  console.log("\n--- left NULL");
  for (const d of left)
    console.log(`${d.row.entry_key} | ${d.reason} | ${d.row.entry_type} | ${clip(d.row.main_notes, 80)}`);
}

if (!apply) {
  console.log("\nDry run. Pass --apply to write these rows.");
  process.exit(0);
}

const setLabel = db.prepare(`UPDATE entries SET part_of_speech = ? WHERE entry_key = ? AND part_of_speech IS NULL`);
const setNoun = db.prepare(`
  UPDATE entries
  SET part_of_speech = 'noun', title_orthography = ?, title_genitive = ?, gender = ?, declension = ?, main_notes = ?
  WHERE entry_key = ? AND part_of_speech IS NULL
`);
const setAdjective = db.prepare(`
  UPDATE entries
  SET part_of_speech = 'adjective', title_orthography = ?, title_genitive = ?, declension = ?, main_notes = ?
  WHERE entry_key = ? AND part_of_speech IS NULL
`);

db.exec("BEGIN");
let changed = 0;
for (const d of labelled) {
  const f = d.fill;
  const key = d.row.entry_key;
  if (f?.kind === "noun")
    changed += Number(setNoun.run(f.orthography, f.genitive, f.gender, f.declension, f.mainNotes, key).changes);
  else if (f?.kind === "adjective")
    changed += Number(setAdjective.run(f.orthography, f.genitive, f.declension, f.mainNotes, key).changes);
  else changed += Number(setLabel.run(d.label, key).changes);
}
db.exec("COMMIT");
console.log(`\nUpdated ${changed} entries.`);
