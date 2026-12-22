// lewis_short.db is committed in parts, because GitHub refuses files over 100 MiB.
//
//   apps/api/lewis_short.db.part01, .part02, ...  the database cut every 40 MiB (committed)
//   apps/api-rs/lewis_short.db.sha256             checksum of the whole database (committed)
//   apps/api/lewis_short.db                       the working copy everything reads (ignored by git)
//   apps/api/lewis_short.db.stamp                 which parts the working copy came from (ignored)
//
// The parts are not compressed on purpose: git already compresses what it stores and keeps only the
// differences between versions, which it cannot do for a gzip file (about 32 MB of history for a
// database change, against about 5 MB).
//
// The checksum sits in apps/api-rs so that every database change touches a path Railway watches for
// the api-rs service, and its Dockerfile checks the joined file against it.
//
// Usage (from the repo root; the scripts and the API call ensureDatabase themselves):
//   npm run db:join               # build or refresh lewis_short.db from the parts
//   npm run db:join -- --force    # the same, dropping changes made to lewis_short.db
//   npm run db:split              # write lewis_short.db back to the parts, ready to commit
//   npm run db:split -- --force   # the same, dropping newer parts that lewis_short.db never had

import { createHash } from "node:crypto";
import {
  closeSync,
  existsSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import { basename, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const PART_SIZE = 40 * 1024 * 1024;
const BUFFER_SIZE = 4 * 1024 * 1024;
const NAME = "lewis_short.db";

/** Where everything is, for a checkout whose apps/ folder is `apps` (tests pass a temporary one). */
export function databasePaths(apps = fileURLToPath(new URL("..", import.meta.url))) {
  const folder = join(apps, "api");
  const database = join(folder, NAME);
  return { folder, database, stamp: `${database}.stamp`, checksum: join(apps, "api-rs", `${NAME}.sha256`) };
}

function partFiles({ folder }) {
  return readdirSync(folder)
    .filter((name) => /^lewis_short\.db\.part\d{2}$/.test(name))
    .sort()
    .map((name) => join(folder, name));
}

/** Reads the files one after another in small pieces, so 90 MB is never held in memory. */
function readAll(files, onChunk) {
  const buffer = Buffer.allocUnsafe(BUFFER_SIZE);
  for (const file of files) {
    const fd = openSync(file, "r");
    try {
      for (let n = readSync(fd, buffer); n > 0; n = readSync(fd, buffer)) onChunk(buffer.subarray(0, n));
    } finally {
      closeSync(fd);
    }
  }
}

function sha256(files) {
  const hash = createHash("sha256");
  readAll(files, (chunk) => hash.update(chunk));
  return hash.digest("hex");
}

/** Cheap fingerprint of the parts, so an unchanged checkout is recognized without reading them. */
const fingerprint = (parts) =>
  parts.map((file) => {
    const { size, mtimeMs } = statSync(file);
    return `${basename(file)} ${size} ${mtimeMs}`;
  });

function readStamp({ stamp }) {
  try {
    return JSON.parse(readFileSync(stamp, "utf8"));
  } catch {
    return null;
  }
}

/** Written beside the target and renamed, so another process never sees half a file. */
function replaceFile(file, write) {
  const temporary = `${file}.${process.pid}.tmp`;
  try {
    write(temporary);
    renameSync(temporary, file);
  } finally {
    rmSync(temporary, { force: true });
  }
}

function writeStamp(paths, sha, parts) {
  const text = JSON.stringify({ sha, parts: fingerprint(parts) });
  replaceFile(paths.stamp, (file) => writeFileSync(file, text));
}

/** Moves changes still in the write-ahead log into the database file itself. */
function settle({ database }) {
  const log = `${database}-wal`;
  if (!existsSync(database) || !existsSync(log) || statSync(log).size === 0) return;
  const db = new DatabaseSync(database);
  try {
    const result = db.prepare("PRAGMA wal_checkpoint(TRUNCATE)").get();
    if (result?.busy) throw new Error(`${NAME} is being written by another program; close it and try again.`);
  } finally {
    db.close();
  }
}

function joinParts(paths, parts) {
  const hash = createHash("sha256");
  replaceFile(paths.database, (file) => {
    const fd = openSync(file, "w");
    try {
      readAll(parts, (chunk) => {
        hash.update(chunk);
        for (let done = 0; done < chunk.length;) done += writeSync(fd, chunk, done);
      });
    } finally {
      closeSync(fd);
    }
    const expected = readFileSync(paths.checksum, "utf8").split(/\s/)[0];
    if (hash.copy().digest("hex") !== expected) {
      throw new Error(
        `The ${NAME} parts do not match ${paths.checksum}. They come from different versions (a merge that took` +
          " only some of them?): check out all the parts and the checksum from one commit.",
      );
    }
    // A log left by an older copy must not be replayed onto the new one.
    for (const suffix of ["-wal", "-shm"]) rmSync(`${paths.database}${suffix}`, { force: true });
  });
  writeStamp(paths, hash.digest("hex"), parts);
}

/**
 * Makes sure lewis_short.db exists and is not older than the parts, and returns its path. Changes
 * made to it since it was built (a fix being worked on) are kept; if the parts have changed as well,
 * neither can win silently, so this throws.
 */
export function ensureDatabase(paths = databasePaths()) {
  const parts = partFiles(paths);
  if (parts.length === 0) {
    if (existsSync(paths.database)) return paths.database;
    throw new Error(`No ${NAME} and no ${NAME}.part* files in ${paths.folder}.`);
  }
  if (!existsSync(paths.database)) {
    joinParts(paths, parts);
    return paths.database;
  }
  const stamp = readStamp(paths);
  if (stamp && JSON.stringify(stamp.parts) === JSON.stringify(fingerprint(parts))) return paths.database;

  const partsSha = sha256(parts);
  if (stamp?.sha === partsSha) {
    writeStamp(paths, partsSha, parts);
    return paths.database;
  }
  settle(paths);
  const databaseSha = sha256([paths.database]);
  if (databaseSha === partsSha) writeStamp(paths, partsSha, parts);
  else if (databaseSha === stamp?.sha) joinParts(paths, parts);
  else {
    throw new Error(
      `${NAME} has changes of its own, and its committed parts have changed too (a pull or checkout?).\n` +
        "  Take the committed version, then re-apply your fixes: npm run db:join -- --force && npm run db:fix\n" +
        "  Keep your version and drop the committed one:         npm run db:split -- --force",
    );
  }
  return paths.database;
}

/** Writes lewis_short.db back to its parts. Returns false when they already hold it. */
export function splitDatabase(paths = databasePaths(), { force = false, partSize = PART_SIZE } = {}) {
  if (!force) ensureDatabase(paths);
  settle(paths);
  const old = partFiles(paths);
  const sha = sha256([paths.database]);
  if (old.length > 0 && sha256(old) === sha && existsSync(paths.checksum)) return false;

  const written = [];
  const fd = openSync(paths.database, "r");
  try {
    const { size } = statSync(paths.database);
    const buffer = Buffer.allocUnsafe(partSize);
    for (let start = 0; start < size; start += partSize) {
      const file = join(paths.folder, `${NAME}.part${String(written.length + 1).padStart(2, "0")}`);
      let length = 0;
      for (let n = -1; n !== 0 && length < partSize; length += n) {
        n = readSync(fd, buffer, length, partSize - length, start + length);
      }
      replaceFile(file, (temporary) => writeFileSync(temporary, buffer.subarray(0, length)));
      written.push(file);
    }
  } finally {
    closeSync(fd);
  }
  for (const file of old) if (!written.includes(file)) rmSync(file);
  replaceFile(paths.checksum, (file) => writeFileSync(file, `${sha}  ${NAME}\n`));
  writeStamp(paths, sha, written);
  return true;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const command = process.argv[2];
  const force = process.argv.includes("--force");
  const paths = databasePaths();
  try {
    if (command === "join") {
      if (force) rmSync(paths.database, { force: true });
      ensureDatabase(paths);
      console.log(`${NAME} is ready.`);
    } else if (command === "split") {
      const changed = splitDatabase(paths, { force });
      console.log(changed ? `${NAME} parts written; commit them.` : `${NAME} parts are already up to date.`);
    } else {
      console.error("usage: node apps/api/db-parts.mjs join|split [--force]");
      process.exitCode = 2;
    }
  } catch (error) {
    console.error(`db-parts: ${error.message}`);
    process.exitCode = 1;
  }
}
