import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { type DatabasePaths, databasePaths, ensureDatabase, splitDatabase } from "../db-parts.mjs";

const partSize = 10_000;

/** A temporary apps/ folder with a small database in it, already split. */
function setup(t: TestContext): DatabasePaths {
  const apps = mkdtempSync(join(tmpdir(), "db-parts-"));
  t.after(() => rmSync(apps, { recursive: true, force: true }));
  mkdirSync(join(apps, "api"));
  mkdirSync(join(apps, "api-rs"));
  const paths = databasePaths(apps);
  write(paths, "CREATE TABLE words (word TEXT)", "INSERT INTO words VALUES ('amo')", FILL);
  assert.equal(splitDatabase(paths, { partSize }), true);
  return paths;
}

const FILL = "CREATE TABLE filler AS SELECT randomblob(30000) AS bytes";

function write(paths: DatabasePaths, ...statements: string[]) {
  const db = new DatabaseSync(paths.database);
  for (const sql of statements) db.exec(sql);
  db.close();
}

function words(paths: DatabasePaths) {
  const db = new DatabaseSync(paths.database, { readOnly: true });
  const rows = db.prepare("SELECT word FROM words ORDER BY rowid").all();
  db.close();
  return rows.map((row) => row.word);
}

const parts = (paths: DatabasePaths) =>
  readdirSync(paths.folder)
    .filter((name) => name.includes(".part"))
    .sort();

/** The committed files, as a checkout of that version would write them. */
function snapshot(paths: DatabasePaths) {
  const files = [...parts(paths).map((name) => join(paths.folder, name)), paths.checksum];
  const saved = files.map((file) => [file, readFileSync(file)] as const);
  return () => {
    for (const name of parts(paths)) rmSync(join(paths.folder, name));
    for (const [file, bytes] of saved) writeFileSync(file, bytes);
  };
}

test("the parts join into the same bytes, and an unchanged database rewrites nothing", (t) => {
  const paths = setup(t);
  const original = readFileSync(paths.database);
  assert.ok(parts(paths).length > 1);
  assert.equal(splitDatabase(paths, { partSize }), false);
  rmSync(paths.database);
  rmSync(paths.stamp);
  assert.equal(ensureDatabase(paths), paths.database);
  assert.deepEqual(readFileSync(paths.database), original);
  assert.deepEqual(
    readdirSync(paths.folder).filter((name) => name.endsWith(".tmp")),
    [],
  );
});

test("a pull that changes the parts refreshes an untouched database", (t) => {
  const paths = setup(t);
  const restoreOld = snapshot(paths);
  write(paths, "INSERT INTO words VALUES ('moneo')");
  splitDatabase(paths, { partSize });
  restoreOld();
  ensureDatabase(paths);
  assert.deepEqual(words(paths), ["amo"]);
});

test("changes to the database are kept while the parts stay the same", (t) => {
  const paths = setup(t);
  write(paths, "INSERT INTO words VALUES ('moneo')");
  ensureDatabase(paths);
  assert.deepEqual(words(paths), ["amo", "moneo"]);
  // A checkout that rewrites the same parts gives them new times, not new content.
  for (const name of parts(paths)) utimesSync(join(paths.folder, name), 1, 1);
  ensureDatabase(paths);
  assert.deepEqual(words(paths), ["amo", "moneo"]);
});

test("changes on both sides are refused, not overwritten", (t) => {
  const paths = setup(t);
  const restoreOld = snapshot(paths);
  write(paths, "INSERT INTO words VALUES ('moneo')");
  splitDatabase(paths, { partSize });
  write(paths, "INSERT INTO words VALUES ('rego')");
  restoreOld();
  assert.throws(() => ensureDatabase(paths), /changes of its own/);
  assert.throws(() => splitDatabase(paths, { partSize }), /changes of its own/);
  assert.deepEqual(words(paths), ["amo", "moneo", "rego"]);
  assert.equal(splitDatabase(paths, { partSize, force: true }), true);
  ensureDatabase(paths);
  assert.deepEqual(words(paths), ["amo", "moneo", "rego"]);
});

test("a smaller database drops the parts it no longer needs", (t) => {
  const paths = setup(t);
  const before = parts(paths).length;
  write(paths, "DROP TABLE filler", "VACUUM");
  splitDatabase(paths, { partSize });
  assert.ok(parts(paths).length < before);
  rmSync(paths.database);
  ensureDatabase(paths);
  assert.deepEqual(words(paths), ["amo"]);
});

test("parts from different versions are refused", (t) => {
  const paths = setup(t);
  const last = join(paths.folder, parts(paths).at(-1)!);
  writeFileSync(last, Buffer.alloc(100));
  rmSync(paths.database);
  assert.throws(() => ensureDatabase(paths), /do not match/);
  assert.equal(existsSync(paths.database), false);
});

test("changes still in the write-ahead log reach the parts", (t) => {
  const paths = setup(t);
  const db = new DatabaseSync(paths.database);
  t.after(() => db.close());
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("INSERT INTO words VALUES ('moneo')");
  splitDatabase(paths, { partSize });
  const copy = databasePaths(join(paths.folder, "copy"));
  mkdirSync(copy.folder, { recursive: true });
  writeFileSync(copy.database, Buffer.concat(parts(paths).map((name) => readFileSync(join(paths.folder, name)))));
  assert.deepEqual(words(copy), ["amo", "moneo"]);
});
