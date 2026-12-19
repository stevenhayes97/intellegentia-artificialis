// Repair typing slips in adjective headers so 0004 can read them.
//
// 0004-adjective-headers.mjs fills the headword, endings and declension of
// adjectives from the header at the start of main_notes. Several hundred
// headers have small slips from the conversion that stop it:
//
//   missing comma        "hŏnestus, a um, adj."           → "hŏnestus, a, um, adj."
//   ending glued on      "certus, a, umorig. P. a. …"     → "certus, a, um orig. P. a. …"
//                        "ălĭēnus, a, um2. alius."        → "ălĭēnus, a, um 2. alius."
//   lemma glued to "a"   "gĕnĕrōsusa, um, adj."           → "gĕnĕrōsus, a, um, adj."
//   spaced hyphen        "in -cĭtus, a, um"               → "in-cĭtus, a, um"
//                        "per - bĕnĕ -mĕrĭtus, a, um"      → "per-bĕnĕ-mĕrĭtus, a, um"
//   full stop for comma  "mūsĭcus. a, um, adj."           → "mūsĭcus, a, um, adj."
//   stray slash          "augu/rĭus, a, um"               → "augurĭus, a, um"
//
// Only adjective rows that 0004 has not filled yet (no headword, no
// declension) are touched, and only the first 80 characters, where the header
// is. A row is changed only when the repaired text opens with an adjective
// header, so text further on is never rewritten. Rows whose key was made
// from a prefix alone (in3 for "ĭn -actŭōsus", per2, umi) are left alone:
// joining their headword would stop it spelling the key, which pronunciations
// (0014) rely on; those keys need renaming first. The script then re-runs 0004
// on the same database; run-all.mjs runs 0004 earlier, so without that step
// these rows would only be filled on the next run.
//
// Repairing an already repaired header gives the same text, so a second run
// changes nothing. raw_json is left as the import record.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0023-adjective-header-typos.mjs            # report only
//   node apps/api/db-fixes/0023-adjective-header-typos.mjs --verbose  # list every row
//   node apps/api/db-fixes/0023-adjective-header-typos.mjs --apply    # write to lewis_short.db
//   ... --db <path>                                                   # target a copy

import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const apply = process.argv.includes("--apply");
const verbose = process.argv.includes("--verbose");
// --db <path> targets a copy instead (run-all.mjs uses it).
const dbArg = process.argv.indexOf("--db");
const databaseFile = dbArg > 0 ? process.argv[dbArg + 1] : fileURLToPath(new URL("../lewis_short.db", import.meta.url));
const db = new DatabaseSync(databaseFile, { readOnly: !apply });

const L = String.raw`[\p{L}\p{M}]`;
// What 0004 accepts: lemma, optional parentheses, then "a, um" or "e".
const ADJECTIVE_HEADER = new RegExp(
  String.raw`^${L}[\p{L}\p{M}\-]*(?:\s*\((?:[^()]|\([^()]*\))*\))*,\s*(?:a,\s*um|e)(?=[\s,;:.(\[]|$)`,
  "u",
);

const RULES = [
  [
    "spaced hyphen",
    (h) => h.replace(new RegExp(String.raw`^((?:${L}+\s*-\s*)+)(?=${L})`, "u"), (m) => m.replace(/\s+/g, "")),
  ],
  ["stray slash", (h) => h.replace(new RegExp(String.raw`^(${L}+)/(${L}+)`, "u"), "$1$2")],
  [
    "full stop for comma",
    (h) => h.replace(new RegExp(String.raw`^(${L}[\p{L}\p{M}\-]*)\.\s+a,\s*um\b`, "u"), "$1, a, um"),
  ],
  [
    "lemma glued to a",
    (h) => h.replace(new RegExp(String.raw`^(${L}[\p{L}\p{M}\-]*[uŭū]s)a,\s*um\b`, "u"), "$1, a, um"),
  ],
  ["missing comma", (h) => h.replace(/,\s*a\s+um(?=[\s,;:.(\[]|$)/u, ", a, um")],
  ["ending glued on", (h) => h.replace(new RegExp(String.raw`,\s*a,\s*um(?=[\p{L}\d])`, "u"), ", a, um ")],
];

const rows = db
  .prepare(
    `
    SELECT entry_key, part_of_speech, main_notes
    FROM entries
    WHERE (title_orthography IS NULL OR trim(title_orthography) = '')
      AND declension IS NULL
      AND part_of_speech IS NOT NULL
      AND lower(part_of_speech) LIKE '%adj%'
    ORDER BY entry_key
  `,
  )
  .all();

const fold = (text) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Whether the first word of the header, without hyphens, is the entry key without its homograph number. */
function spellsKey(notes, key) {
  const word = new RegExp(String.raw`^${L}[\p{L}\p{M}\-]*`, "u").exec(notes)?.[0] ?? "";
  return fold(word).replace(/-/g, "") === fold(key.replace(/\d+$/, ""));
}

const repairs = [];
const keyMismatch = [];
const byRule = {};
for (const row of rows) {
  const notes = (row.main_notes ?? "").trim();
  if (ADJECTIVE_HEADER.test(notes)) continue;
  let head = notes.slice(0, 80);
  const tail = notes.slice(80);
  const applied = [];
  for (const [name, rule] of RULES) {
    const next = rule(head);
    if (next !== head) {
      applied.push(name);
      head = next;
    }
  }
  const repaired = head + tail;
  if (!applied.length || !ADJECTIVE_HEADER.test(repaired)) continue;
  // Keys such as in3 (ĭn -actŭōsus) and per2 (pĕr -astūtŭlus) were made from the
  // prefix alone. Joining the headword would stop it spelling the key, and the
  // pronunciation and lookups built from it would be lost; those keys need a
  // rename of their own, so leave such rows as they are.
  if (spellsKey(notes, row.entry_key) && !spellsKey(repaired, row.entry_key)) {
    keyMismatch.push(row.entry_key);
    continue;
  }
  for (const name of applied) byRule[name] = (byRule[name] ?? 0) + 1;
  repairs.push({ key: row.entry_key, before: row.main_notes, after: repaired, applied });
}

console.log(`adjective rows 0004 has not filled:  ${rows.length}`);
console.log(`  headers repaired:                  ${repairs.length}`);
for (const [name, n] of Object.entries(byRule).sort((a, b) => b[1] - a[1])) console.log(`    ${name.padEnd(30)} ${n}`);
console.log(
  `  left alone (key made from the prefix only): ${keyMismatch.length}${keyMismatch.length ? ` (${keyMismatch.join(", ")})` : ""}`,
);
for (const key of ["certus", "honestus", "generosus", "alienus", "medicus1", "incitus1", "musicus", "augu/rius"]) {
  const r = repairs.find((x) => x.key === key);
  console.log(`  ${key.padEnd(10)} ${r ? `${r.after.slice(0, 40)}  (${r.applied.join(", ")})` : "not changed"}`);
}
if (verbose) {
  console.log("\n--- repairs");
  for (const r of repairs)
    console.log(`${r.key} | ${r.applied.join(", ")} | ${r.before.slice(0, 50)} → ${r.after.slice(0, 50)}`);
}

if (!apply) {
  console.log("\nDry run. Pass --apply to write these rows.");
  process.exit(0);
}

const update = db.prepare(`UPDATE entries SET main_notes = ? WHERE entry_key = ? AND main_notes = ?`);
db.exec("BEGIN");
let changed = 0;
for (const r of repairs) changed += Number(update.run(r.after, r.key, r.before).changes);
db.exec("COMMIT");
db.close();
console.log(`\nUpdated ${changed} headers.`);

const result = spawnSync(
  process.execPath,
  [
    "--no-warnings",
    fileURLToPath(new URL("./0004-adjective-headers.mjs", import.meta.url)),
    "--apply",
    "--db",
    databaseFile,
  ],
  { encoding: "utf8" },
);
if (result.status !== 0) {
  console.error(`0004-adjective-headers.mjs failed:\n${result.stdout}${result.stderr}`);
  process.exit(1);
}
console.log(`re-ran 0004-adjective-headers.mjs: ${result.stdout.trim().split("\n").pop()}`);
