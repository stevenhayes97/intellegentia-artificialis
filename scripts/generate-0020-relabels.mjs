// One-off: read open GitHub issues and emit apps/api/db-fixes/0020-curated-pos-relabels.tsv
// Run from repo root: node scripts/generate-0020-relabels.mjs

import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { ensureDatabase } from "../apps/api/db-parts.mjs";

const repo = fileURLToPath(new URL("..", import.meta.url));
const dbPath = ensureDatabase();

const gh = spawnSync("gh", ["issue", "list", "--state", "open", "--limit", "200", "--json", "title,body"], {
  encoding: "utf8",
  cwd: repo,
});
if (gh.status !== 0) throw new Error(gh.stderr);
const issues = JSON.parse(gh.stdout);

function parseKey(body) {
  return body.match(/\*\*Entry:\*\* `([^`]+)`/)?.[1];
}
function parseTarget(title) {
  const m = title.match(/but should be (?:an? )?(.+)$/);
  const t = m ? m[1] : "";
  if (t.startsWith("adjective")) return "adjective";
  if (t.startsWith("noun")) return "noun";
  if (t === "numeral") return "numeral";
  if (t === "participle") return "participle";
  throw new Error(`unknown target: ${title}`);
}

// --- noun header repair (from 0002, without skipping rows that look like adjectives) ---
const WORD = String.raw`[\p{L}\p{M}][\p{L}\p{M}\-‡_]*`;
const PAREN = String.raw`(?:\s*\((?:[^()]|\([^()]*\))*\))*`;
const LEMMA = String.raw`(${WORD})${PAREN}(?:,?\s+(?:or|and)\s+-?${WORD}${PAREN})*`;
const NOT_GENITIVE = String.raw`(?!(?:and|or|also|v|sc|cf|id|abl|acc|gen|dat|nom|voc|plur|sing|adv|adj|prep|conj|interj|pron|num|subst)(?:[.,\s]|$))`;
// Greek personal names often print a capitalized genitive (Trōis, Martis).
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
  if (folded === "indecl.") return null;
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

function repairNoun(row) {
  const notes = (row.main_notes ?? "").trim();
  const whole = HEADER.exec(notes);
  if (whole) {
    const genitive = stripParens(whole[2]);
    return {
      orthography: whole[1],
      genitive,
      gender: genderCode(whole[3]),
      declension: declensionFor(whole[1], genitive),
      mainNotes: trailing(notes.slice(whole[0].length)),
    };
  }
  const split = SPLIT_HEADER.exec(notes);
  const sense = split && row.first_sense ? SPLIT_SENSE.exec(row.first_sense.trim()) : null;
  if (split && sense && unclosed(notes)) {
    const genitive = stripParens(split[2]);
    return {
      orthography: split[1],
      genitive,
      gender: genderCode(sense[2]),
      declension: declensionFor(split[1], genitive),
      mainNotes: notes.slice(split[0].length - 1).trim(),
    };
  }
  return null;
}

const db = new DatabaseSync(dbPath, { readOnly: true });
const sel = db.prepare(`
  SELECT e.entry_key, e.part_of_speech, e.main_notes,
         (SELECT s.sense_text FROM senses s WHERE s.entry_key = e.entry_key ORDER BY s.sort_key LIMIT 1) AS first_sense
  FROM entries e WHERE e.entry_key = ?`);

const lines = ["entry_key\ttarget"];
const manual = [];

for (const iss of issues) {
  const key = parseKey(iss.body);
  if (!key) continue;
  const target = parseTarget(iss.title);
  lines.push(`${key}\t${target}`);
  if (target === "noun" && !repairNoun(sel.get(key))) manual.push(key);
}

const out = fileURLToPath(new URL("../apps/api/db-fixes/0020-curated-pos-relabels.tsv", import.meta.url));
writeFileSync(out, `${lines.join("\n")}\n`);
console.log(`wrote ${lines.length - 1} rows to ${out}`);
if (manual.length) {
  console.warn(`noun header not parsed for ${manual.length} (see 0020-manual-noun-fields.tsv): ${manual.join(", ")}`);
}
