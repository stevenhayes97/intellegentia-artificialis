// Part-of-speech relabels for curated learner entries filed from GitHub issues (#116–#264).
//
// Each open issue documents one headword whose converter label came from a derived
// form (*Troius* under Trōs) or the wrong part of the article (numerals stored as
// nouns). This script applies those hand-verified relabels. Noun targets get
// headword metadata from the Lewis & Short header (same rules as 0002, but rows
// that look like adjectives with a genitive in "-is" are still repaired). Headers
// the parser cannot read are listed in 0020-manual-noun-fields.tsv.
//
// Only rows that still need the fix are touched. After relabelling adjectives,
// fix 0004 is run so headword fields are filled.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0020-curated-pos-relabels.mjs            # report only
//   node apps/api/db-fixes/0020-curated-pos-relabels.mjs --apply    # write to lewis_short.db
//   ... --db /tmp/copy.db

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const dbArg = args.indexOf("--db");
const databaseFile =
  dbArg >= 0 ? resolve(args[dbArg + 1] ?? "") : fileURLToPath(new URL("../lewis_short.db", import.meta.url));
if (!existsSync(databaseFile)) {
  console.error(`database not found: ${databaseFile}`);
  process.exit(1);
}

const here = fileURLToPath(new URL(".", import.meta.url));
const targets = readTsv(resolve(here, "0020-curated-pos-relabels.tsv"), ["entry_key", "target"]);
const manualNouns = readTsv(resolve(here, "0020-manual-noun-fields.tsv"), [
  "entry_key",
  "title_orthography",
  "title_genitive",
  "gender",
  "declension",
]);

function readTsv(path, columns) {
  const rows = [];
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith("entry_key")) continue;
    const parts = trimmed.split("\t");
    const row = {};
    for (let i = 0; i < columns.length; i += 1) row[columns[i]] = parts[i] ?? "";
    rows.push(row);
  }
  return rows;
}

// --- noun header repair (from 0002, without skipping pseudo-adjective "-is" headers) ---
const WORD = String.raw`[\p{L}\p{M}][\p{L}\p{M}\-‡_]*`;
const PAREN = String.raw`(?:\s*\((?:[^()]|\([^()]*\))*\))*`;
const LEMMA = String.raw`(${WORD})${PAREN}(?:,?\s+(?:or|and)\s+-?${WORD}${PAREN})*`;
const NOT_GENITIVE = String.raw`(?!(?:and|or|also|v|sc|cf|id|abl|acc|gen|dat|nom|voc|plur|sing|adv|adj|prep|conj|interj|pron|num|subst)(?:[.,\s]|$))`;
const GENITIVE = String.raw`(?:indecl\.|${NOT_GENITIVE}[\p{Ll}\p{Lu}][\p{L}\p{M}\-]*)${PAREN}(?:\s+(?:or|and)\s+(?:indecl\.|${WORD}))?`;
const ALTERNATE = String.raw`(?:,\s*(?:and|or)\s+-?${WORD}${PAREN},\s*${GENITIVE}${PAREN})*`;
const GENDER = String.raw`((?:m|f|n|comm|c)\.(?:\s*(?:\((?:m|f|n)\.\)|(?:and|or)\s+(?:m|f|n)\.))?)`;
const AFTER = String.raw`(?=[\s,;:.\[(=]|$|\p{Ll})`;
const HEADER = new RegExp(
  String.raw`^${LEMMA}[,.]\s*(${GENITIVE})${PAREN}${ALTERNATE}(?:[,.]\s*|\s+)${GENDER}${AFTER}`,
  "u",
);
const SPLIT_HEADER = new RegExp(String.raw`^${LEMMA},\s*(${GENITIVE})\s*\(`, "u");
const SPLIT_SENSE = new RegExp(String.raw`^((?:[^()]|\([^()]*\))*\))[,.]?\s*${GENDER}`, "u");

function stripParens(text) {
  return text
    .replace(/\s*\((?:[^()]|\([^()]*\))*\)/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
function genderCode(marker) {
  const lower = marker.toLowerCase().replace(/\s+/g, " ");
  if (lower.startsWith("comm") || lower.startsWith("c.")) return "Comm";
  if (/^(m\.\s*(?:and|or)\s*f\.|f\.\s*(?:and|or)\s*m\.|m\.\s*\(f\.\)|f\.\s*\(m\.\))/.test(lower)) return "Comm";
  return lower[0].toUpperCase();
}
function fold(text) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}
function declensionFor(orthography, genitive) {
  const lemma = fold(orthography);
  const folded = fold(genitive.split(/\s+(?:or|and)\s+/)[0] ?? "");
  if (folded === "indecl." || folded === "indecl") return null;
  if (folded === "ae") return 1;
  if (folded === "i" || folded === "ii") return 2;
  if (/^[a-z]*[^e]i$/.test(folded) && /[ei]r$/.test(lemma)) return 2;
  if (folded.endsWith("is") && folded.length > 2) return 3;
  if (folded === "us" && /us?$/.test(lemma)) return 4;
  if (folded.endsWith("ei") && lemma.endsWith("es")) return 5;
  return null;
}
function trailing(rest) {
  return rest
    .replace(/^[\s,;:]+/, "")
    .replace(/^=\s*/, "")
    .replace(/[\[\]]/g, "")
    .trim();
}
function unclosed(text) {
  let depth = 0;
  for (const ch of text) {
    if (ch === "(") depth += 1;
    else if (ch === ")") depth -= 1;
  }
  return depth > 0;
}

function repairNounFromNotes(notes, firstSense) {
  for (const start of [notes, notes.replace(/^(?:and|or)\s+/u, "")]) {
    const whole = HEADER.exec(start);
    if (whole) {
      const genitive = stripParens(whole[2]);
      return {
        orthography: whole[1],
        genitive,
        gender: genderCode(whole[3]),
        declension: declensionFor(whole[1], genitive),
        mainNotes: trailing(start.slice(whole[0].length)),
      };
    }
    const split = SPLIT_HEADER.exec(start);
    const sense = split && firstSense ? SPLIT_SENSE.exec(firstSense.trim()) : null;
    if (split && sense && unclosed(start)) {
      const genitive = stripParens(split[2]);
      return {
        orthography: split[1],
        genitive,
        gender: genderCode(sense[2]),
        declension: declensionFor(split[1], genitive),
        mainNotes: start.slice(split[0].length - 1).trim(),
      };
    }
  }
  return null;
}

const manualByKey = new Map(manualNouns.map((r) => [r.entry_key, r]));
const db = new DatabaseSync(databaseFile, { readOnly: !apply });
const select = db.prepare(`
  SELECT e.entry_key, e.part_of_speech, e.title_orthography, e.title_genitive, e.declension, e.gender, e.main_notes,
         (SELECT s.sense_text FROM senses s WHERE s.entry_key = e.entry_key ORDER BY s.sort_key LIMIT 1) AS first_sense
  FROM entries e WHERE e.entry_key = ?`);

const pending = [];
for (const { entry_key: key, target } of targets) {
  const row = select.get(key);
  if (!row) {
    console.log(`  missing   ${key}`);
    continue;
  }
  if (target === "noun") {
    const manual = manualByKey.get(key);
    const parsed = manual
      ? {
          orthography: manual.title_orthography,
          genitive: manual.title_genitive || null,
          gender: manual.gender || null,
          declension: manual.declension === "" ? null : Number(manual.declension) || null,
          mainNotes: row.main_notes,
        }
      : repairNounFromNotes((row.main_notes ?? "").trim(), row.first_sense);
    if (!parsed) {
      console.log(`  no parse  ${key}`);
      continue;
    }
    // Once labelled noun, later fixes (0008 declension, etc.) may adjust metadata.
    if (row.part_of_speech === "noun") continue;
    pending.push({ key, target, noun: parsed });
  } else {
    if (row.part_of_speech === target) continue;
    pending.push({ key, target, clearHeadword: true });
  }
}

for (const p of pending) {
  if (p.noun) {
    console.log(
      `  ${p.key}: ${rowLabel(select.get(p.key))} → noun | ${p.noun.orthography}, ${p.noun.genitive ?? "∅"}, ${p.noun.gender ?? "∅"}, decl ${p.noun.declension ?? "∅"}`,
    );
  } else {
    console.log(`  ${p.key}: ${rowLabel(select.get(p.key))} → ${p.target}`);
  }
}
console.log(`rows to relabel: ${pending.length}`);

function rowLabel(row) {
  return row?.part_of_speech ?? "∅";
}

if (!apply) {
  console.log("dry run; pass --apply to write");
  process.exit(0);
}

const clearHeadword = db.prepare(`
  UPDATE entries
  SET part_of_speech = ?,
      title_orthography = NULL,
      title_genitive = NULL,
      declension = NULL,
      gender = NULL
  WHERE entry_key = ?
    AND part_of_speech IS NOT ?
`);
const setNoun = db.prepare(`
  UPDATE entries
  SET part_of_speech = 'noun',
      title_orthography = ?,
      title_genitive = ?,
      gender = ?,
      declension = ?,
      main_notes = ?
  WHERE entry_key = ?
    AND part_of_speech IS NOT 'noun'
`);

db.exec("BEGIN");
let changed = 0;
let adjectiveRelabels = 0;
for (const p of pending) {
  if (p.noun) {
    const n = p.noun;
    changed += Number(setNoun.run(n.orthography, n.genitive, n.gender, n.declension, n.mainNotes, p.key).changes);
  } else {
    changed += Number(clearHeadword.run(p.target, p.key, p.target).changes);
    if (p.target === "adjective") adjectiveRelabels += 1;
  }
}
db.exec("COMMIT");
db.close();
console.log(`relabelled ${changed} rows in ${databaseFile}`);

if (adjectiveRelabels > 0) {
  const fix0004 = fileURLToPath(new URL("./0004-adjective-headers.mjs", import.meta.url));
  const result = spawnSync(process.execPath, ["--no-warnings", fix0004, "--apply", "--db", databaseFile], {
    stdio: "inherit",
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
