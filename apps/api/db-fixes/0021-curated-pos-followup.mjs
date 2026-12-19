// Headword follow-up after fix 0020 relabels (GitHub issues #116–#264).
//
// 0020 clears noun metadata when relabelling to adjectives/numerals, which
// dropped macronized title_orthography and left some rows without a parseable
// main_notes header for 0004/0014. This script restores those spellings and
// corrects a few noun headwords the automatic parser misread. Idempotent.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0021-curated-pos-followup.mjs            # report only
//   node apps/api/db-fixes/0021-curated-pos-followup.mjs --apply    # write

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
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

/** Lewis & Short header prefix to prepend when main_notes has no adjective header. */
const ADJECTIVE_HEADER = {
  seminalis: "sēmĭnālis, e, ",
  nonnullus: "non-nullus, a, um, ",
  nequam: "nēquam, ",
  necopinans: "nĕc-ŏpīnans, antis, ",
  Morrenas: "Morrenas, ātis, ",
  mina2: "mĭna, ",
  Madaurensis: "Madaurensis, e, ",
  Liberalis2: "Lībĕrālis, e, ",
  decemjugis: "dĕcem-jŭgis, is, ",
  cuppes: "cuppes, ĕdis, ",
  concorporalis: "con-corpŏrālis, e, ",
  chrysitis: "chrȳsītis, ĭdis, ",
  Ionis: "Iōnis, ĭdis, ",
  Atthis: "Atthis, ĭdis, ",
  Astur2: "Astur, ŭris, ",
  intestatus2: "in-testātus, a, um, ",
};

const NUMERAL_ORTHOGRAPHY = {
  decem: "dĕcem",
  duo: "dŭŏ",
  nongenti: "nongenti",
  sescenti: "sescenti",
};

/** entry_key → full noun headword fields to set when still wrong after 0020. */
const NOUN_HEADWORD = [
  { key: "Telmessus", orthography: "Telmessus", genitive: "i", gender: "F", declension: 2 },
  { key: "Aeetes", orthography: "Aeētes", genitive: "ae", gender: "M", declension: 1 },
  { key: "Tinge", orthography: "Tingē", genitive: "is", gender: "F", declension: 3 },
  { key: "Burgundiones", orthography: "Burgundĭōnes", genitive: "um", gender: "M", declension: 3 },
  { key: "Tomis", orthography: "Tŏmis", genitive: "is", gender: "F", declension: 3 },
];

const db = new DatabaseSync(databaseFile, { readOnly: !apply });
const sel = db.prepare(
  "SELECT entry_key, part_of_speech, title_orthography, title_genitive, declension, gender, main_notes FROM entries WHERE entry_key = ?",
);

const pending = [];

for (const [key, orthography] of Object.entries(NUMERAL_ORTHOGRAPHY)) {
  const row = sel.get(key);
  if (!row || row.part_of_speech !== "numeral") continue;
  if (row.title_orthography === orthography) continue;
  pending.push({ kind: "numeral", key, orthography });
}

for (const [key, prefix] of Object.entries(ADJECTIVE_HEADER)) {
  const row = sel.get(key);
  if (!row || row.part_of_speech !== "adjective") continue;
  const notes = row.main_notes ?? "";
  if (notes.trimStart().startsWith(prefix.split(",")[0])) continue;
  if (/^[\p{L}\p{M}][\p{L}\p{M}\-‡_]*,\s*(?:a,?\s*um|e\b|-?[\p{Ll}])/u.test(notes.trimStart())) continue;
  pending.push({ kind: "adjective", key, mainNotes: prefix + notes });
}

for (const fix of NOUN_HEADWORD) {
  const row = sel.get(fix.key);
  if (!row || row.part_of_speech !== "noun") continue;
  const same =
    row.title_orthography === fix.orthography &&
    (row.title_genitive ?? "") === (fix.genitive ?? "") &&
    (row.gender ?? "") === (fix.gender ?? "") &&
    (row.declension ?? null) === (fix.declension ?? null);
  if (same) continue;
  pending.push({ kind: "noun", ...fix });
}

for (const p of pending) console.log(`  ${p.kind}  ${p.key}`);
console.log(`rows to repair: ${pending.length}`);

if (!apply) {
  console.log("dry run; pass --apply to write");
  process.exit(0);
}

const setNumeralOrtho = db.prepare(`
  UPDATE entries SET title_orthography = ? WHERE entry_key = ? AND part_of_speech = 'numeral' AND ifnull(title_orthography,'') IS NOT ?
`);
const setMainNotes = db.prepare(`
  UPDATE entries SET main_notes = ? WHERE entry_key = ? AND part_of_speech = 'adjective' AND main_notes IS NOT ?
`);
const setNounHead = db.prepare(`
  UPDATE entries
  SET title_orthography = ?, title_genitive = ?, gender = ?, declension = ?
  WHERE entry_key = ? AND part_of_speech = 'noun'
    AND (
      ifnull(title_orthography,'') IS NOT ifnull(?,'')
      OR ifnull(title_genitive,'') IS NOT ifnull(?,'')
      OR ifnull(gender,'') IS NOT ifnull(?,'')
      OR ifnull(declension,-1) IS NOT ifnull(?,-1)
    )
`);

db.exec("BEGIN");
let changed = 0;
let adjectives = 0;
for (const p of pending) {
  if (p.kind === "numeral") changed += Number(setNumeralOrtho.run(p.orthography, p.key, p.orthography).changes);
  else if (p.kind === "adjective") {
    changed += Number(setMainNotes.run(p.mainNotes, p.key, p.mainNotes).changes);
    adjectives += 1;
  } else if (p.kind === "noun") {
    changed += Number(
      setNounHead.run(
        p.orthography,
        p.genitive,
        p.gender,
        p.declension,
        p.key,
        p.orthography,
        p.genitive,
        p.gender,
        p.declension,
      ).changes,
    );
  }
}
db.exec("COMMIT");
db.close();
console.log(`updated ${changed} rows in ${databaseFile}`);

if (adjectives > 0 || pending.some((p) => p.kind === "numeral" || p.kind === "noun")) {
  const fix0004 = fileURLToPath(new URL("./0004-adjective-headers.mjs", import.meta.url));
  const r4 = spawnSync(process.execPath, ["--no-warnings", fix0004, "--apply", "--db", databaseFile], {
    stdio: "inherit",
  });
  if (r4.status !== 0) process.exit(r4.status ?? 1);
  const fix0014 = fileURLToPath(new URL("./0014-pronunciations.mjs", import.meta.url));
  const r14 = spawnSync(process.execPath, ["--no-warnings", fix0014, "--apply", "--db", databaseFile], {
    stdio: "inherit",
  });
  if (r14.status !== 0) process.exit(r14.status ?? 1);
}
