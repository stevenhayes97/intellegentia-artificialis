// db-fix: derived
// Compact lewis_short.db when the fixes have left it noticeably larger than needed.
//
// Fixes that rewrite many rows (0022 moved text between main_notes and senses
// in 1,817 entries) leave half-empty and free pages behind, so the committed
// file grows although the data barely changes. VACUUM rebuilds the file, but
// it is not byte-stable: running it on an already compact file still changes
// the header, and the pre-commit hook would then stage the database on every
// commit. So this first compacts into a temporary copy (VACUUM INTO) and
// vacuums the real file only when that copy is at least 0.5% smaller. On a
// compact file it writes nothing.
//
// Table contents never change, so run-all.mjs reports this fix as "ok". The
// "derived" marker on the first line makes run-all run it again after every
// other fix, so it compacts the final state.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0024-compact-database.mjs          # report only
//   node apps/api/db-fixes/0024-compact-database.mjs --apply  # vacuum lewis_short.db if worth it
//   ... --db <path>                                           # target a copy

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const THRESHOLD = 0.005;

const apply = process.argv.includes("--apply");
// --db <path> targets a copy instead (run-all.mjs uses it).
const dbArg = process.argv.indexOf("--db");
const databaseFile =
  dbArg > 0 ? process.argv[dbArg + 1] : fileURLToPath(new URL("../lewis_short.db", import.meta.url));

const pages = (db) => Number(Object.values(db.prepare("PRAGMA page_count").get())[0]);

const dir = mkdtempSync(join(tmpdir(), "db-compact-"));
let current;
let compact;
try {
  const db = new DatabaseSync(databaseFile, { readOnly: true });
  current = pages(db);
  const trial = join(dir, "trial.db");
  db.exec(`VACUUM INTO '${trial.replace(/'/g, "''")}'`);
  db.close();
  const copy = new DatabaseSync(trial, { readOnly: true });
  compact = pages(copy);
  copy.close();
} finally {
  rmSync(dir, { recursive: true, force: true });
}

const saving = current ? (current - compact) / current : 0;
console.log(`pages now: ${current}; after VACUUM: ${compact} (${(saving * 100).toFixed(2)}% smaller)`);

if (saving < THRESHOLD) {
  console.log(`Below the ${THRESHOLD * 100}% threshold; nothing to do.`);
  process.exit(0);
}
if (!apply) {
  console.log("\nDry run. Pass --apply to vacuum the database.");
  process.exit(0);
}
const db = new DatabaseSync(databaseFile);
db.exec("VACUUM");
console.log(`Vacuumed: ${pages(db)} pages.`);
db.close();
