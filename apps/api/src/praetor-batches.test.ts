import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ensureDatabase } from "../db-parts.mjs";

// The /praetor skill (.claude/skills/praetor): batches for the data quality subagents, and their bookmark.

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const skill = join(repoRoot, ".claude/skills/praetor");

type Row = { key: string; text: string };
type Range = { after: string; through: string | null };
type Batch = Range & { records: Row[] };
type Progress = Record<string, { passes: number; remaining: Range[] }>;

const praetor: {
  MAX_BATCHES: number;
  BATCH_ENTRIES: number;
  BATCH_CHARS: number;
  PAGE_CHARS: number;
  LINE_CHARS: number;
  recordsOf(scope: string, db: DatabaseSync): Row[];
  cutBatches(records: Row[], ranges: Range[], limit: number): Batch[];
  pagesOf(records: Row[]): string[];
  remainingOf(progress: Progress, scope: string): Range[];
  markDone(progress: Progress, scope: string, batches: Range[]): Progress;
} = await import(pathToFileURL(join(skill, "batches.mjs")).href);

const { MAX_BATCHES, BATCH_ENTRIES, BATCH_CHARS, PAGE_CHARS, LINE_CHARS, cutBatches, pagesOf, remainingOf, markDone } =
  praetor;

const rows = (count: number, size = 20): Row[] =>
  Array.from({ length: count }, (_, i) => {
    const key = `k${String(i).padStart(5, "0")}`;
    return { key, text: `## ${key}\n${"verbum ".repeat(Math.ceil(size / 7))}` };
  });
const keysOf = (batches: Batch[]) => batches.flatMap((batch) => batch.records.map((record) => record.key));

describe("praetor batches", () => {
  // Checks that a run stays within the limits the user set, which are what keeps its cost down.
  it("keeps to 6 batches and to the size of a batch", () => {
    assert.equal(MAX_BATCHES, 6);
    for (const records of [rows(2000), rows(2000, 5000)]) {
      const batches = cutBatches(records, remainingOf({}, "ls"), MAX_BATCHES);
      assert.equal(batches.length, 6);
      for (const batch of batches) {
        assert.ok(batch.records.length <= BATCH_ENTRIES);
        assert.ok(batch.records.reduce((sum, record) => sum + record.text.length, 0) <= BATCH_CHARS);
      }
    }
  });

  // Checks that repeated runs read every entry once, with none skipped where two runs meet.
  it("reads every entry once in a pass, then starts again", () => {
    const records = rows(2000);
    let progress: Progress = {};
    const read: string[] = [];
    while (!progress.ls?.passes) {
      const batches = cutBatches(records, remainingOf(progress, "ls"), MAX_BATCHES);
      read.push(...keysOf(batches));
      progress = markDone(progress, "ls", batches);
    }
    assert.deepEqual(
      read,
      records.map((record) => record.key),
    );
    assert.equal(cutBatches(records, remainingOf(progress, "ls"), 1)[0].records[0].key, "k00000");
  });

  // Checks that a batch whose agent failed is not lost: the next run starts with it.
  it("offers a failed batch again before going on", () => {
    const records = rows(2000);
    const first = cutBatches(records, remainingOf({}, "ls"), 3);
    const progress = markDone({}, "ls", [first[0], first[2]]);
    const second = cutBatches(records, remainingOf(progress, "ls"), 2);
    assert.deepEqual(keysOf([second[0]]), keysOf([first[1]]));
    assert.equal(second[1].records[0].key, "k00450");
  });

  // Checks that one scope's bookmark does not move another's.
  it("keeps a bookmark for each scope", () => {
    const batches = cutBatches(rows(2000), remainingOf({}, "ls"), 1);
    assert.deepEqual(remainingOf(markDone({}, "ls", batches), "curated"), [{ after: "", through: null }]);
  });

  // Checks that no text is lost to the Read tool's limits on file size and line length.
  it("fits pages and lines to the Read tool without losing text", () => {
    const records = [...rows(300, 400), { key: "z", text: `## z\n${"longum ".repeat(15_000)}finis` }];
    const pages = pagesOf(records);
    for (const page of pages) {
      assert.ok(page.length <= PAGE_CHARS, `page of ${page.length}`);
      for (const line of page.split("\n")) assert.ok(line.length <= LINE_CHARS);
    }
    const words = (text: string) =>
      text
        .replace(/^## z \(continued\)$/gm, "")
        .split(/\s+/)
        .filter(Boolean);
    assert.deepEqual(words(pages.join("\n")), words(records.map((record) => record.text).join("\n")));
  });
});

describe("praetor app scope", () => {
  // Checks that words Lewis & Short files under j (jam, jumentum) are found from the app's i spelling.
  // Shown as "not a headword", they would send the readers after errors that are not there.
  it("finds j headwords from their i spelling", () => {
    const db = new DatabaseSync(ensureDatabase(), { readOnly: true });
    const text = praetor
      .recordsOf("app", db)
      .map((record) => record.text)
      .join("\n");
    db.close();
    assert.match(text, /^- iam: jam: /m);
    assert.match(text, /^- lemma iuppiter \(Juppiter: /m);
    assert.doesNotMatch(text, /not an entry key/);
  });
});

describe("praetor agent", () => {
  // Checks that the reader stays cheap and harmless: a cheaper model that can only read files.
  it("runs on Sonnet with Read only", () => {
    const agent = readFileSync(join(repoRoot, ".claude/agents/praetor.md"), "utf8");
    assert.match(agent, /^model: .*sonnet/m);
    assert.match(agent, /^tools: Read$/m);
  });
});
