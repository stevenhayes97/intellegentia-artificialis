// Repair curated learner nouns whose header the converter misread, and move the
// verbs, pronouns, adjectives and prefix it filed as nouns to their own label.
//
// 1. Nouns (0025-curated-noun-fields.tsv). 116 curated nouns had no gender, no
//    declension or no genitive, or text from the article in title_genitive
//    ("like honos, labos, colos" on amor, "Haubold" on honor, "em, ē" on the
//    fifth-declension nouns), so their word pages had no table or a wrong one.
//    The TSV gives the hand-read headword fields; only rows still labelled noun
//    whose stored fields differ are touched.
//
// 2. Relabels. These rows were labelled noun and their header split into
//    title_orthography / title_genitive with a made-up gender. part_of_speech
//    gets the right label, the noun fields are cleared, and main_notes gets the
//    header back ("<lemma>, <parts>" then the old text, as fix 0008 does for
//    verbs), so parseVerbHeader() and fix 0004 read them like any other row.
//    fulguro, phthisisco and supergredior had the conjugation digit missing or
//    cut off; it is restored from the infinitive.
//
// Then 0004 (adjective headers) and 0014 (pronunciations) are re-run, as in 0021.
// Only rows that still need the fix are touched, so a second run changes nothing.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0025-curated-noun-fields.mjs            # report only
//   node apps/api/db-fixes/0025-curated-noun-fields.mjs --apply    # write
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
const nouns = [];
for (const line of readFileSync(resolve(here, "0025-curated-noun-fields.tsv"), "utf8").split("\n")) {
  if (!line.trim() || line.startsWith("#") || line.startsWith("entry_key")) continue;
  const [key, orthography, genitive, gender, declension] = line.split("\t").map((s) => s?.trim() ?? "");
  nouns.push({
    key,
    orthography: orthography || null,
    genitive: genitive || null,
    gender: gender || null,
    declension: declension ? Number(declension) : null,
  });
}

/**
 * entry_key → target label and the header to put back at the start of
 * main_notes. `header` is joined to the old main_notes with ", " (or " " before
 * an old "(" note); `notes` replaces main_notes outright. `orthography` is
 * kept as title_orthography for labels no later fix parses (pronoun, prefix),
 * so search shows the macronized lemma instead of the entry key.
 */
const RELABEL = [
  { key: "contundo", target: "verb", header: "con-tundo, tŭdi, tūsum" },
  { key: "defungor", target: "verb", header: "dē-fungor, functus" },
  { key: "fulguro", target: "verb", header: "fulgŭro, āre, 1, v. impers." },
  { key: "obsto", target: "verb", header: "ob-sto, stĭti, ātum" },
  { key: "phthisisco", target: "verb", header: "phthĭsisco, ĕre, 3, v. inch. n." },
  { key: "praeloquor", target: "verb", header: "prae-lŏquor, cūtus" },
  { key: "suesco", target: "verb", header: "sŭesco, sŭēvi, sŭētum" },
  {
    key: "supergredior",
    target: "verb",
    notes: "sŭper-grĕdĭor, gressus, 3 (act. collat. form supergrĕdĕre, Plin. 27, 12, 68, § 110), v. dep. a. and n.",
  },
  { key: "is", target: "pronoun", header: "is, ĕa, id", orthography: "is" },
  {
    key: "quivis",
    target: "pronoun",
    orthography: "quī-vīs",
    notes: "quī-vīs, quaevis, quodvis (abl. quīvis, Ter. Ad. 2, 3, 1), and",
  },
  { key: "niger1", target: "adjective", header: "nĭger, gra, grum" },
  { key: "decolor", target: "adjective", header: "dē-cŏlor, ōris" },
  { key: "discolor", target: "adjective", header: "dis-cŏlor, ōris" },
  { key: "dis3", target: "prefix", header: "dĭs, an inseparable particle", orthography: "dĭs" },
];

function joinHeader(header, old) {
  const rest = (old ?? "").trim();
  if (!rest) return header;
  return rest.startsWith("(") ? `${header} ${rest}` : `${header}, ${rest}`;
}

const db = new DatabaseSync(databaseFile, { readOnly: !apply });
const sel = db.prepare(
  "SELECT entry_key, part_of_speech, title_orthography, title_genitive, gender, declension, main_notes FROM entries WHERE entry_key = ?",
);

const pending = [];
for (const n of nouns) {
  const row = sel.get(n.key);
  if (!row) {
    console.log(`  missing   ${n.key}`);
    continue;
  }
  if (row.part_of_speech !== "noun") continue;
  const same =
    (row.title_orthography ?? null) === n.orthography &&
    (row.title_genitive ?? null) === n.genitive &&
    (row.gender ?? null) === n.gender &&
    (row.declension == null ? null : Number(row.declension)) === n.declension;
  if (same) continue;
  console.log(
    `  noun      ${n.key}: ${row.title_genitive ?? "∅"}, ${row.gender ?? "∅"}, ${row.declension ?? "∅"} → ` +
      `${n.genitive ?? "∅"}, ${n.gender ?? "∅"}, ${n.declension ?? "∅"}`,
  );
  pending.push({ kind: "noun", ...n });
}
for (const r of RELABEL) {
  const row = sel.get(r.key);
  if (!row) {
    console.log(`  missing   ${r.key}`);
    continue;
  }
  if (row.part_of_speech !== "noun") continue;
  const mainNotes = r.notes ?? joinHeader(r.header, row.main_notes);
  console.log(`  relabel   ${r.key}: noun → ${r.target} | ${mainNotes.slice(0, 70)}`);
  pending.push({ kind: "relabel", key: r.key, target: r.target, mainNotes, orthography: r.orthography ?? null });
}
console.log(`rows to repair: ${pending.length}`);

if (!apply) {
  console.log("dry run; pass --apply to write");
  process.exit(0);
}

const setNoun = db.prepare(`
  UPDATE entries SET title_orthography = ?, title_genitive = ?, gender = ?, declension = ?
  WHERE entry_key = ? AND part_of_speech = 'noun'`);
const relabel = db.prepare(`
  UPDATE entries
  SET part_of_speech = ?, title_orthography = ?, title_genitive = NULL, gender = NULL, declension = NULL,
      main_notes = ?
  WHERE entry_key = ? AND part_of_speech = 'noun'`);

db.exec("BEGIN");
let changed = 0;
for (const p of pending) {
  if (p.kind === "noun") {
    changed += Number(setNoun.run(p.orthography, p.genitive, p.gender, p.declension, p.key).changes);
  } else {
    changed += Number(relabel.run(p.target, p.orthography, p.mainNotes, p.key).changes);
  }
}
db.exec("COMMIT");
db.close();
console.log(`updated ${changed} rows in ${databaseFile}`);

if (changed > 0) {
  for (const fix of ["0004-adjective-headers.mjs", "0014-pronunciations.mjs"]) {
    const script = fileURLToPath(new URL(`./${fix}`, import.meta.url));
    const result = spawnSync(process.execPath, ["--no-warnings", script, "--apply", "--db", databaseFile], {
      stdio: "inherit",
    });
    if (result.status !== 0) process.exit(result.status ?? 1);
  }
}
