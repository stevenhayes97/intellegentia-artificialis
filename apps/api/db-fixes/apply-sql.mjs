// Apply a .sql fix to lewis_short.db without the sqlite3 CLI.
//
// Runs the whole file in one transaction and prints how many rows changed.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0005-fourth-fifth-declension.sql
//   node apps/api/db-fixes/apply-sql.mjs <file.sql> --db /tmp/copy.db   # try it on a copy

import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const file = process.argv[2];
if (!file) {
  console.error("Usage: node apps/api/db-fixes/apply-sql.mjs <file.sql> [--db <path>]");
  process.exit(2);
}
const dbArg = process.argv.indexOf("--db");
const databaseFile =
  dbArg > 0 ? process.argv[dbArg + 1] : fileURLToPath(new URL("../lewis_short.db", import.meta.url));

const db = new DatabaseSync(databaseFile);
const before = db.prepare("SELECT total_changes() AS n").get().n;
db.exec("BEGIN");
try {
  db.exec(readFileSync(file, "utf8"));
  db.exec("COMMIT");
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
}
const after = db.prepare("SELECT total_changes() AS n").get().n;
console.log(`${file}: ${after - before} rows changed in ${databaseFile}`);
