// Re-run every numbered fix in apps/api/db-fixes/ against lewis_short.db, in order.
//
// Every fix is idempotent (it only touches rows that still have its problem),
// so on a database that already has all fixes this changes nothing. When a
// pull request brings in a new or re-imported lewis_short.db, this re-applies
// the repairs that the new file is missing.
//
// .sql files run through apply-sql.mjs; .mjs files run with --apply. Each
// script is run with --db, so it can target a copy. Whether a script changed
// anything is measured by hashing the table contents before and after it, not
// by trusting its output.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/run-all.mjs              # apply every fix to lewis_short.db
//   node apps/api/db-fixes/run-all.mjs --check      # dry run on a temp copy; exit 1 if any fix would change data
//   node apps/api/db-fixes/run-all.mjs --db <path>  # apply to another file
//
// Without --db, the committed parts of the database (../db-parts.mjs) are updated
// at the end, so the result is ready to commit.
//
// Used by .githooks/pre-commit and the db-audit GitHub workflow.

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { ensureDatabase, splitDatabase } from "../db-parts.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const args = process.argv.slice(2);
const check = args.includes("--check");
const dbArg = args.indexOf("--db");
const target = dbArg >= 0 ? args[dbArg + 1] : ensureDatabase();

const fixes = readdirSync(here)
  .filter((name) => /^\d{4}-.+\.(?:sql|mjs)$/.test(name))
  .sort();

for (const name of fixes.filter((n) => n.endsWith(".mjs"))) {
  if (!/["']--db["']/.test(readFileSync(join(here, name), "utf8"))) {
    console.error(`run-all: ${name} has no --db option; every fix must accept --db <path>.`);
    process.exit(2);
  }
}

let tempDir = null;
let database = target;
if (check) {
  tempDir = mkdtempSync(join(tmpdir(), "db-fixes-"));
  database = join(tempDir, "lewis_short.db");
  copyFileSync(target, database);
}

// A fix whose first line is "// db-fix: derived" builds data from other tables
// (e.g. 0014-pronunciations from headwords). It runs again after every other
// fix, so a later fix that changes its inputs does not leave it stale.
const derived = fixes.filter(
  (n) => n.endsWith(".mjs") && /^\/\/ db-fix: derived\b/.test(readFileSync(join(here, n), "utf8")),
);

// A later fix can add rows that an earlier one repairs (0062 restores entries
// that 0015, 0022 and 0051 then clean up), so repeat the whole sequence until a
// pass changes nothing. One run of this script then leaves nothing for the next.
const MAX_PASSES = 5;
const changed = [];
let lastDigest = null; // { bytes, tables } of the latest digest()
try {
  for (let pass = 1; ; pass++) {
    const before = changed.length;
    if (pass > 1) console.log(`run-all: pass ${pass}`);
    for (const name of fixes) runFix(name, name);
    for (const name of derived) runFix(name, `${name} (derived, re-run)`);
    if (changed.length === before || check) break;
    if (pass === MAX_PASSES) {
      console.error(`run-all: fixes still changing data after ${MAX_PASSES} passes; two fixes may undo each other.`);
      process.exit(1);
    }
  }
} finally {
  if (tempDir) rmSync(tempDir, { recursive: true, force: true });
}

// Also when nothing changed: a fix run on its own leaves the parts behind.
if (!check && dbArg < 0 && splitDatabase()) console.log("run-all: lewis_short.db parts updated; commit them.");

if (!changed.length) {
  console.log(`run-all: all ${fixes.length} fixes already applied; nothing changed.`);
  process.exit(0);
}

if (check) {
  console.error(
    `run-all: ${names().length} fix(es) would change ${target}: ${names().join(", ")}.\n` +
      "Run `npm run db:fix` and commit the result.",
  );
  process.exit(1);
}
console.log(`run-all: ${names().length} fix(es) changed ${target}: ${names().join(", ")}.`);

function names() {
  return [...new Set(changed.map((c) => c.name))];
}

function runFix(name, label) {
  const before = digest(database);
  const script = name.endsWith(".sql")
    ? [join(here, "apply-sql.mjs"), join(here, name)]
    : [join(here, name), "--apply"];
  const result = spawnSync(process.execPath, ["--no-warnings", ...script, "--db", database], { encoding: "utf8" });
  if (result.status !== 0) {
    console.error(`run-all: ${name} failed (exit ${result.status})\n${result.stdout}${result.stderr}`);
    process.exit(1);
  }
  const after = digest(database);
  const tables = Object.keys(after).filter((t) => after[t] !== before[t]);
  if (tables.length) changed.push({ name: label, tables });
  console.log(`${tables.length ? "CHANGED" : "ok     "}  ${label}${tables.length ? `  (${tables.join(", ")})` : ""}`);
}

/**
 * sha256 of every row of every table, keyed by table name. Most fixes find nothing to do and leave
 * the file as it was, byte for byte; the last answer still holds then, and reading every row again
 * is what makes a run slow.
 */
function digest(file) {
  const hash = createHash("sha256");
  for (const part of [file, `${file}-wal`]) if (existsSync(part)) hash.update(readFileSync(part));
  const bytes = hash.digest("hex");
  if (lastDigest?.bytes !== bytes) lastDigest = { bytes, tables: digestTables(file) };
  return lastDigest.tables;
}

function digestTables(file) {
  const db = new DatabaseSync(file, { readOnly: true });
  const out = {};
  const tables = db
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`)
    .all();
  for (const { name } of tables) {
    const hash = createHash("sha256");
    const rows = db.prepare(`SELECT * FROM "${name}" ORDER BY rowid`).iterate();
    for (const row of rows) hash.update(JSON.stringify(row, (_, v) => (typeof v === "bigint" ? v.toString() : v)));
    out[name] = hash.digest("hex");
  }
  db.close();
  return out;
}
