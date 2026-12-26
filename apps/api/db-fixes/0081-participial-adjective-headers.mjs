// Participial adjectives in -ns (sapiens, potens, diligens) had no declension or genitive.
//
// Lewis & Short prints them as "săpĭens, entis, Part. and P. a., from sapio." The converter
// parsed that header only for rows it labelled noun or adjective, so these pages had no table.
// This fills title_orthography from the header, title_genitive (antis or entis, which the
// headword decides) and declension 3. The label "P. a." stays, so the page still says
// "participial adjective".
//
// diligens and providens were labelled "participle" although their text says "P. a."; they are
// relabelled "adjective". Bare participles (abiens) and the ones used as nouns (mercans, "Subst.")
// are left alone.
//
// Only rows that differ are touched, so a second run changes nothing.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0081-participial-adjective-headers.mjs            # report only
//   node apps/api/db-fixes/0081-participial-adjective-headers.mjs --apply    # write
//   ... --db /tmp/copy.db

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

const MISLABELLED = new Set(["diligens", "providens"]);
const fold = (text) => text.normalize("NFD").replace(/\p{M}/gu, "").replace(/-/g, "").toLowerCase();

const db = new DatabaseSync(databaseFile, { readOnly: !apply });
const changes = [];
for (const row of db
  .prepare(
    `SELECT entry_key, part_of_speech, title_orthography, title_genitive, declension, main_notes
     FROM entries WHERE part_of_speech LIKE 'P. a.%' OR part_of_speech = 'participle'`,
  )
  .all()) {
  const lemma = row.entry_key.replace(/\d+$/, "");
  if (!/[ae]ns$/.test(lemma)) continue;
  if (row.part_of_speech === "participle" && !MISLABELLED.has(lemma)) continue;
  const printed = (row.main_notes ?? "").trim().split(/[\s,]/)[0] ?? "";
  const next = {
    // "indulgenstis" and the like lost their comma; the entry key is the headword then.
    orthography: fold(printed) === fold(lemma) ? printed : lemma,
    genitive: lemma.endsWith("ans") ? "antis" : "entis",
    label: MISLABELLED.has(lemma) ? "adjective" : row.part_of_speech,
  };
  if (
    row.title_orthography === next.orthography &&
    row.title_genitive === next.genitive &&
    row.declension === 3 &&
    row.part_of_speech === next.label
  ) {
    continue;
  }
  changes.push({ key: row.entry_key, ...next });
}

for (const { key, orthography, genitive } of changes) console.log(`  ${key}: ${orthography}, ${genitive}, decl 3`);
console.log(`participial adjective headers to fill: ${changes.length}`);

if (!apply) {
  console.log("dry run; pass --apply to write");
  process.exit(0);
}
if (changes.length > 0) {
  const update = db.prepare(
    `UPDATE entries SET title_orthography = ?, title_genitive = ?, declension = 3, part_of_speech = ? WHERE entry_key = ?`,
  );
  db.exec("BEGIN");
  for (const { key, orthography, genitive, label } of changes) update.run(orthography, genitive, label, key);
  db.exec("COMMIT");
  console.log(`wrote ${databaseFile}`);
}
db.close();
