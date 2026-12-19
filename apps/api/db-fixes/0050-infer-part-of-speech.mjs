// Label more of the rows that still have part_of_speech = NULL, using only evidence
// the database already holds.
//
// 0007 labelled every NULL row whose own header names a word class. What it left
// (3,535 rows) is the residue its rules could not read: cross-reference stubs
// ("mentha, v. menta."), glossary quotations from Festus, false readings, proper
// names with no genitive in the header, and so on. This fix settles the part of that
// residue where another row of the database or the entry's own sense text decides
// the class, and leaves everything else NULL.
//
// Rules, each applied only to rows that are still NULL:
//
//   variant-stub   "<lemma>, v. <target>." where the lemma is a one-word spelling
//                  variant of the target (same last three letters after folding
//                  accents, at most 3 letters of difference) and the target is a
//                  labelled noun, adjective, adverb, pronoun, numeral, conjunction,
//                  preposition, or interjection (an exact canonical label; a
//                  compound label such as "adv.adv." is only trusted for adjectives,
//                  where the parsed endings confirm it). The stub takes the
//                  target's class.
//                  A noun or adjective stub also takes the target's genitive (or
//                  endings), declension and, for a noun, a clean gender, but only
//                  when the target's genitive or endings fit the stub's own ending
//                  (-a with "ae", -us/-um with "i"/"ii", -is with "is", -ae with
//                  "arum", -i with "orum"; adjectives -us "a, um", -is "e", -er
//                  "(e)ra, (e)rum"). Otherwise the row stays NULL. The header is
//                  moved into title_orthography and main_notes is cut to what
//                  follows it, as 0007 does for labelled nouns and adjectives.
//                  Verbs and participles are not taken: a verb without a readable
//                  conjugation digit would add to the audit's "no readable
//                  conjugation digit" count, and a stub has no principal parts.
//   adverb-sense   first sense is "Adv." or "Advv." (adverb). Label only.
//   roman-name     a one-word capitalised headword in -ius, -us, -um, or -a whose
//                  first sense says it is a Roman family or personal name ("The name
//                  of a Roman gens", "A Roman surname", "A Roman cognomen"). Noun;
//                  the genitive follows from the ending (-ius "ii", -us/-um "i",
//                  -a "ae"), the gender is M for -ius/-us, and the header's stray
//                  "a" (a leftover of "a Roman gens") is dropped from main_notes.
//
// Everything else stays NULL on purpose (see the report this script prints and
// apps/api/db-audit/REPORT.md). Only canonical labels are written. A second run
// changes nothing, because only NULL rows are read.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0050-infer-part-of-speech.mjs             # report only
//   node apps/api/db-fixes/0050-infer-part-of-speech.mjs --verbose   # list every row
//   node apps/api/db-fixes/0050-infer-part-of-speech.mjs --apply     # write
//   ... --db /tmp/copy.db                                             # target a copy

import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const verbose = args.includes("--verbose");
const dbArg = args.indexOf("--db");
const databaseFile =
  dbArg >= 0 ? resolve(args[dbArg + 1] ?? "") : fileURLToPath(new URL("../lewis_short.db", import.meta.url));
if (!existsSync(databaseFile)) {
  console.error(`database not found: ${databaseFile}`);
  process.exit(1);
}
const db = new DatabaseSync(databaseFile, { readOnly: !apply });

// ---------------------------------------------------------------------------
// Helpers

/** Letters only, no accents, no case: the form two spellings are compared in. */
function fold(text) {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[‡†*_\-\s'’]/g, "");
}

function levenshtein(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const above = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return row[b.length];
}

const WORD = String.raw`[\p{L}\p{M}][\p{L}\p{M}\-‡]*`;

/** Word class of an existing label, by its first part; null when we do not copy it. */
function targetClass(label) {
  const raw = (label ?? "").trim();
  if (!raw) return null;
  if (raw === "noun") return "noun";
  if (raw === "adjective" || /^adj\./i.test(raw)) return "adjective";
  if (raw === "adverb") return "adverb";
  if (raw === "pronoun") return "pronoun";
  if (raw === "numeral") return "numeral";
  if (raw === "conjunction") return "conjunction";
  if (raw === "preposition") return "preposition";
  if (raw === "interjection") return "interjection";
  return null;
}

/** Declension a genitive implies for a noun ending as given, or null when unclear (as in 0002/0007). */
function nounDeclension(lemma, genitive) {
  const g = fold(genitive.split(/\s+(?:or|and)\s+/)[0] ?? "");
  const l = fold(lemma);
  if (g === "ae") return 1;
  if (g === "i" || g === "ii") return 2;
  if (g === "arum") return 1;
  if (g === "orum") return 2;
  if (g.endsWith("is") && g.length > 2) return 3;
  if (g === "us" && l.endsWith("us")) return 4;
  return null;
}

/** Does this genitive suit a noun that ends as the lemma does? Guards against copying a wrong target. */
function genitiveFits(lemma, genitive) {
  const l = fold(lemma);
  const g = fold(genitive.split(/\s+(?:or|and)\s+/)[0] ?? "");
  if (l.endsWith("a")) return g === "ae";
  if (l.endsWith("ius") || l.endsWith("ium")) return g === "i" || g === "ii";
  if (l.endsWith("us") || l.endsWith("um")) return g === "i";
  if (l.endsWith("ae")) return g === "arum";
  if (l.endsWith("i")) return g === "orum";
  if (l.endsWith("is")) return g === "is";
  return false;
}

function endingsFit(lemma, endings) {
  const l = fold(lemma);
  const e = fold(endings);
  if (l.endsWith("us")) return e === "a, um";
  if (l.endsWith("is")) return e === "e";
  if (/[ei]r$/.test(l)) return /^[a-z]*ra, [a-z]*rum$/.test(e);
  return false;
}

function cleanGender(gender) {
  return ["M", "F", "N", "Comm"].includes(gender ?? "") ? gender : null;
}

/** The headword with accents kept and division hyphens removed ("con-fābŭlātus" -> "confābŭlātus"). */
function printedHeadword(word) {
  return word.replace(/[‡†]/g, "").replace(/(?<=[\p{L}\p{M}])-(?=[\p{L}\p{M}])/gu, "");
}

function restOfHeader(notes, headMatchLength) {
  return notes
    .slice(headMatchLength)
    .replace(/^[\s,;:.]+/, "")
    .trim();
}

// ---------------------------------------------------------------------------
// Load

const rows = db
  .prepare(
    `SELECT entry_key, entry_type, part_of_speech, title_orthography, title_genitive, declension, gender, main_notes
       FROM entries`,
  )
  .all();
const state = new Map(rows.map((r) => [r.entry_key, { ...r }]));
const firstSense = new Map();
for (const r of db
  .prepare(
    `SELECT entry_key, sense_text FROM senses s
      WHERE sense_id = (SELECT sense_id FROM senses WHERE entry_key = s.entry_key ORDER BY sort_key LIMIT 1)`,
  )
  .all()) {
  firstSense.set(r.entry_key, r.sense_text ?? "");
}

/** folded lemma (homograph number removed) -> entries */
const byLemma = new Map();
for (const e of state.values()) {
  const lemma = fold(e.entry_key.replace(/\d+$/, ""));
  if (!byLemma.has(lemma)) byLemma.set(lemma, []);
  byLemma.get(lemma).push(e);
}

const unlabelled = rows.filter((r) => r.part_of_speech == null).map((r) => r.entry_key);

/** key -> { rule, fields } for every row that gets a label. */
const decisions = new Map();
const ruleOf = new Map();

function decide(key, rule, fields) {
  decisions.set(key, { rule, fields });
  const e = state.get(key);
  Object.assign(e, fields); // later passes (stub -> stub) see the new label
  ruleOf.set(key, rule);
}

// ---------------------------------------------------------------------------
// Rule: variant-stub (run until nothing new, so a stub of a stub resolves)

const STUB = new RegExp(
  String.raw`^(${WORD})(?:\s*\([^()]*\))?\s*,\s*v\.\s*(\d+\.?\s*)?(${WORD})\s*(?:[,.]?\s*(?:[IVX]+\.?|[A-Z]\.?|fin\.?|init\.?))?[\s,.\d]*$`,
  "u",
);

// Stubs whose target is itself mislabelled, so copying would spread the error.
const TARGET_WRONG = new Set([
  "dispargo", // v. dispergo, which is labelled "adverb" but is the verb dispergo (di-spergo, 3)
]);

function variantStub(key) {
  const e = state.get(key);
  if (e.part_of_speech != null || TARGET_WRONG.has(key)) return false;
  const notes = (e.main_notes ?? "").trim();
  const m = notes.match(STUB);
  if (!m) return false;
  const head = m[1];
  if (head.startsWith("-") || head.endsWith("-") || m[3].startsWith("-") || m[3].endsWith("-")) return false;
  const stubFold = fold(head);
  const targetFold = fold(m[3]);
  const tail = Math.min(3, stubFold.length - 1, targetFold.length - 1);
  if (tail < 2 || stubFold.slice(-tail) !== targetFold.slice(-tail)) return false;
  if (levenshtein(stubFold, targetFold) > 3) return false;

  let candidates = (byLemma.get(targetFold) ?? []).filter((c) => c.entry_key !== key && c.part_of_speech != null);
  if (m[2]) {
    const numbered = candidates.filter((c) => c.entry_key === m[3] + m[2].replace(/[.\s]/g, ""));
    if (numbered.length) candidates = numbered;
  }
  if (!candidates.length) return false;
  const classes = new Set(candidates.map((c) => targetClass(c.part_of_speech)));
  if (classes.size !== 1 || classes.has(null)) return false;
  const cls = [...classes][0];

  if (cls === "noun") {
    if (candidates.length !== 1) return false;
    const t = candidates[0];
    if (!t.title_genitive || t.declension == null || !genitiveFits(head, t.title_genitive)) return false;
    decide(key, "variant-stub", {
      part_of_speech: "noun",
      title_orthography: printedHeadword(head),
      title_genitive: t.title_genitive,
      declension: t.declension,
      gender: cleanGender(t.gender),
      main_notes: restOfHeader(notes, notes.indexOf(",", head.length)) || notes,
    });
    return true;
  }
  if (cls === "adjective") {
    if (candidates.length !== 1) return false;
    const t = candidates[0];
    if (!t.title_genitive || t.declension == null || !endingsFit(head, t.title_genitive)) return false;
    decide(key, "variant-stub", {
      part_of_speech: "adjective",
      title_orthography: printedHeadword(head),
      title_genitive: t.title_genitive,
      declension: t.declension,
      main_notes: restOfHeader(notes, notes.indexOf(",", head.length)) || notes,
    });
    return true;
  }
  decide(key, "variant-stub", { part_of_speech: cls });
  return true;
}

for (let pass = 0; pass < 3; pass += 1) {
  let changed = 0;
  for (const key of unlabelled) if (variantStub(key)) changed += 1;
  if (!changed) break;
}

// ---------------------------------------------------------------------------
// Rule: adverb-sense

for (const key of unlabelled) {
  const e = state.get(key);
  if (e.part_of_speech != null) continue;
  if (/^Advv?\.(?=[\s,;:])/.test(firstSense.get(key) ?? "")) decide(key, "adverb-sense", { part_of_speech: "adverb" });
}

// ---------------------------------------------------------------------------
// Rule: roman-name

const NAME_SENSE =
  /^(?:The name of an? (?:[A-Za-z]+ ){0,2}(?:Roman|Italic|Latin|Campanian)?\s*(?:gens|family|plebeian family|plebeian gens|gentile name)|An? (?:Roman|Italic|Latin)[a-z ]{0,20}(?:gens|family name|gentile name|cognomen|surname|praenomen|proper name)|Name of an? (?:[A-Za-z]+ ){0,3}(?:gens|family)|The name of an? (?:Roman|Italic)[a-z ]{0,20}(?:gens|family|cognomen|surname))/;
const NAME_HEADER = new RegExp(String.raw`^(${WORD})(?:,\s*a\.?)?\s*(?:\([^()]*\)\s*)?,?\s*$`, "u");

for (const key of unlabelled) {
  const e = state.get(key);
  if (e.part_of_speech != null || e.entry_type !== "main") continue;
  if (!/^[A-ZĀĒĪŌŪ]/u.test(key)) continue;
  const notes = (e.main_notes ?? "").trim();
  const m = notes.match(NAME_HEADER);
  if (!m) continue;
  if (!NAME_SENSE.test(firstSense.get(key) ?? "")) continue;
  const head = m[1];
  const f = fold(head);
  let genitive;
  let gender = null;
  if (f.endsWith("ius")) {
    genitive = "ii";
    gender = "M";
  } else if (f.endsWith("us")) {
    genitive = "i";
    gender = "M";
  } else if (f.endsWith("um")) genitive = "i";
  else if (f.endsWith("a")) genitive = "ae";
  else continue;
  decide(key, "roman-name", {
    part_of_speech: "noun",
    title_orthography: printedHeadword(head),
    title_genitive: genitive,
    declension: nounDeclension(head, genitive),
    gender,
    main_notes: "",
  });
}

// ---------------------------------------------------------------------------
// Report

const byRule = new Map();
for (const [key, d] of decisions) {
  if (!byRule.has(d.rule)) byRule.set(d.rule, []);
  byRule.get(d.rule).push(key);
}
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
console.log(`part_of_speech = NULL rows: ${unlabelled.length}`);
console.log(`labelled by this fix:       ${decisions.size}`);
console.log(`left NULL:                  ${unlabelled.length - decisions.size}`);
for (const [rule, keys] of byRule) {
  const labels = {};
  for (const k of keys)
    labels[decisions.get(k).fields.part_of_speech] = (labels[decisions.get(k).fields.part_of_speech] ?? 0) + 1;
  console.log(`\n${rule}: ${keys.length}  ${JSON.stringify(labels)}`);
  const shown = verbose
    ? keys
    : keys.filter((_, i) => i % Math.max(1, Math.floor(keys.length / 12)) === 0).slice(0, 12);
  for (const k of shown) {
    const row = rows.find((r) => r.entry_key === k);
    const f = decisions.get(k).fields;
    const extra = [f.title_genitive, f.declension != null ? `d${f.declension}` : null, f.gender]
      .filter(Boolean)
      .join(" ");
    console.log(`  ${k} | ${clip(row.main_notes ?? "", 50)} -> ${f.part_of_speech}${extra ? ` (${extra})` : ""}`);
  }
}

if (!apply) {
  console.log("\nDry run. Pass --apply to write these rows.");
  process.exit(0);
}

const update = db.prepare(`
  UPDATE entries SET
    part_of_speech = ?,
    title_orthography = COALESCE(?, title_orthography),
    title_genitive = COALESCE(?, title_genitive),
    declension = COALESCE(?, declension),
    gender = COALESCE(?, gender),
    main_notes = COALESCE(?, main_notes)
  WHERE entry_key = ? AND part_of_speech IS NULL`);
db.exec("BEGIN");
let written = 0;
for (const [key, d] of decisions) {
  const f = d.fields;
  written += Number(
    update.run(
      f.part_of_speech,
      f.title_orthography ?? null,
      f.title_genitive ?? null,
      f.declension ?? null,
      f.gender ?? null,
      f.main_notes ?? null,
      key,
    ).changes,
  );
}
db.exec("COMMIT");
console.log(`\nWrote ${written} rows.`);
