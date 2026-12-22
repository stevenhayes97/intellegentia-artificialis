#!/usr/bin/env node
/**
 * The golden check in one step: dumps what the TypeScript API answers (golden/dump.ts, one shard
 * per core), caches it, and has the Rust `golden` binary recompute and compare every answer.
 *
 *   node apps/api-rs/golden/run.mjs                 # quick: edge cases plus one item in 13
 *   node apps/api-rs/golden/run.mjs --full          # everything (before merging a broad change)
 *   node apps/api-rs/golden/run.mjs --only=word,recognize
 *
 * Options:
 *   --full          every headword, key, query, sentence and word (the same as --sample=1)
 *   --sample=S      one item in S of each dictionary-wide list, edge cases always (default 13; no
 *                   factor 2, 5 or 7)
 *   --only=A,B      record types: paradigm, word, list, lookup, daily, recognize (default all)
 *   --jobs=N        dump shards run at once (default: one per core)
 *   --no-cache      dump afresh into a temporary folder and keep nothing (CI)
 *
 * The TypeScript answers are cached per record type in target/golden-cache, under a hash of
 * everything they depend on: dump.ts, every non-test file in apps/api/src, the dictionary database,
 * the Node version and the sample. A change to the Rust code alone reuses them, so only the Rust
 * half runs again. Differences go to target/golden-cache/diff.jsonl (or the temporary folder); the
 * first few are printed. The exit status is 1 when any record differs.
 */
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { mkdir, mkdtemp, open, readdir, readFile, rename, rm } from "node:fs/promises";
import { availableParallelism, tmpdir } from "node:os";
import { join, relative } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { ensureDatabase } from "../../api/db-parts.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const crate = join(here, "..");
const root = join(crate, "..", "..");
const apiSrc = join(root, "apps", "api", "src");
const database = ensureDatabase();
const dumpScript = join(here, "dump.ts");

const TYPES = ["paradigm", "word", "list", "lookup", "daily", "recognize"];
/** Record `t` values that belong to another type's option (`--only=daily` writes the pool too). */
const TYPE_OF = { pool: "daily" };

const option = (name) => process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const flag = (name) => process.argv.includes(`--${name}`);
const known = new Set(["full", "no-cache", "sample", "only", "jobs"]);
for (const arg of process.argv.slice(2)) {
  if (!known.has(arg.replace(/^--/, "").split("=")[0])) fail(`unknown option ${arg}`);
}

const sample = flag("full") ? 1 : Number(option("sample") ?? 13);
if (!Number.isInteger(sample) || sample < 1 || [2, 5, 7].some((factor) => sample % factor === 0)) {
  fail("--sample must be a whole number with no factor 2, 5 or 7 (1, 3, 11, 13, ...)");
}
const types = option("only")?.split(",") ?? TYPES;
for (const type of types) if (!TYPES.includes(type)) fail(`unknown record type ${type} (${TYPES.join(", ")})`);
const jobs = Number(option("jobs") ?? availableParallelism());
if (!Number.isInteger(jobs) || jobs < 1) fail("--jobs must be a whole number, 1 or more");
const cached = !flag("no-cache");

function fail(message) {
  console.error(`golden: ${message}`);
  process.exit(2);
}

const seconds = (since) => `${((performance.now() - since) / 1000).toFixed(1)} s`;

/** Every file under `dir` but tests, sorted, so the hash does not depend on directory order. */
async function sourceFiles(dir) {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true, recursive: true })) {
    if (!entry.isFile() || /\.test\.[cm]?[jt]s$/.test(entry.name)) continue;
    files.push(join(entry.parentPath, entry.name));
  }
  return files.sort();
}

/** Hash of everything the TypeScript answers depend on, apart from the record type and sample. */
async function inputsHash() {
  const hash = createHash("sha256");
  hash.update(`node ${process.version}\n`);
  for (const file of [dumpScript, ...(await sourceFiles(apiSrc))]) {
    hash.update(`${relative(root, file)}\n`);
    hash.update(await readFile(file));
  }
  await new Promise((resolve, reject) =>
    createReadStream(database)
      .on("data", (chunk) => hash.update(chunk))
      .on("end", resolve)
      .on("error", reject),
  );
  return hash.digest("hex").slice(0, 16);
}

/** Runs dump.ts in `jobs` shards for `wanted` types and splits the lines into one file per type. */
async function dump(wanted, files) {
  const work = await mkdtemp(join(tmpdir(), "golden-dump-"));
  try {
    const shards = Array.from({ length: jobs }, (_, shard) => join(work, `shard.${shard}.jsonl`));
    await Promise.all(
      shards.map(async (path, shard) => {
        const output = await open(path, "w");
        const child = spawn(
          process.execPath,
          [
            "--disable-warning=ExperimentalWarning",
            "--import",
            "tsx",
            dumpScript,
            `--only=${wanted.join(",")}`,
            `--sample=${sample}`,
            `--shard=${shard}/${jobs}`,
          ],
          { cwd: root, stdio: ["ignore", output.fd, "inherit"] },
        );
        const code = await new Promise((resolve) => child.on("close", resolve));
        await output.close();
        if (code !== 0) throw new Error(`dump shard ${shard}/${jobs} exited with ${code}`);
      }),
    );

    // Shards in order, so a type's file reads the same as a single-process dump would, give or take
    // the edge cases' place.
    const outputs = Object.fromEntries(wanted.map((type) => [type, createWriteStream(`${files[type]}.part`)]));
    for (const path of shards) {
      for await (const line of createInterface({ input: createReadStream(path), crlfDelay: Infinity })) {
        if (!line) continue;
        const t = /^\{"t":"([a-z]+)"/.exec(line)?.[1];
        const type = TYPE_OF[t] ?? t;
        if (!outputs[type]) throw new Error(`unexpected record type ${t} in ${path}`);
        if (!outputs[type].write(`${line}\n`)) await new Promise((resolve) => outputs[type].once("drain", resolve));
      }
    }
    await Promise.all(Object.values(outputs).map((stream) => new Promise((resolve) => stream.end(resolve))));
    for (const type of wanted) await rename(`${files[type]}.part`, files[type]);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

function cargoBuild() {
  return new Promise((resolve, reject) => {
    const child = spawn("cargo", ["build", "--locked", "--release", "--quiet", "--bin", "golden"], {
      cwd: crate,
      stdio: "inherit",
    });
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`cargo build exited with ${code}`))));
  });
}

const cacheDir = cached ? join(crate, "target", "golden-cache") : await mkdtemp(join(tmpdir(), "golden-"));
await mkdir(cacheDir, { recursive: true });
try {
  const started = performance.now();
  const key = await inputsHash();
  const files = Object.fromEntries(types.map((type) => [type, join(cacheDir, `${type}.s${sample}.${key}.jsonl`)]));
  const missing = types.filter((type) => !existsSync(files[type]));
  const reused = types.filter((type) => !missing.includes(type));
  if (reused.length) console.error(`golden: TypeScript answers unchanged, reusing ${reused.join(", ")}`);

  // The Rust build overlaps the dump; it is usually incremental and short.
  const build = cargoBuild();
  if (missing.length) {
    const since = performance.now();
    console.error(`golden: dumping ${missing.join(", ")} (sample 1 in ${sample}, ${jobs} shards)`);
    await dump(missing, files);
    console.error(`golden: dumped in ${seconds(since)}`);
    // Older answers for the same type and sample can never be read again.
    for (const name of await readdir(cacheDir)) {
      const match = /^([a-z]+)\.s(\d+)\.([0-9a-f]+)\.jsonl$/.exec(name);
      if (match && missing.includes(match[1]) && Number(match[2]) === sample && match[3] !== key) {
        await rm(join(cacheDir, name));
      }
    }
  }
  await build;

  const since = performance.now();
  const diffPath = join(cacheDir, "diff.jsonl");
  const diff = await open(diffPath, "w");
  const compare = spawnSync(
    join(crate, "target", "release", "golden"),
    types.map((type) => files[type]),
    { stdio: ["ignore", diff.fd, "inherit"] },
  );
  await diff.close();
  console.error(`golden: compared in ${seconds(since)}, ${seconds(started)} in all`);
  if (compare.status === 0) {
    console.error("golden: the Rust port matches the TypeScript API on every record");
  } else {
    const differences = await readFile(diffPath);
    const lines = differences.toString("utf8").split("\n").filter(Boolean);
    process.stdout.write(differences.subarray(0, 20000));
    if (differences.length > 20000) console.error(`\ngolden: first 20,000 bytes shown of ${differences.length}`);
    console.error(`golden: ${lines.length} records differ`);
    if (cached) console.error(`golden: differences in ${relative(process.cwd(), diffPath) || diffPath}`);
  }
  process.exitCode = compare.status ?? 1;
} finally {
  if (!cached) await rm(cacheDir, { recursive: true, force: true });
}
