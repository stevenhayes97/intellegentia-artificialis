import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dictionaryDb } from "./dictionary/db.ts";
import { buildKeyIndex, candidateRowids, lookupKeyIndex, sqliteLower } from "./dictionary/key-index.ts";

const sample = buildKeyIndex(
  ["cano", "amo1", "amo2", "Amor", "Roma", "roma2", "a1b2", "viden'?"].map((key, at) => ({ rowid: at + 1, key })),
);

describe("entry key index", () => {
  // The index only speeds up lookups: it must return the rows the SQL query it replaces returns,
  // in the same order, and decline variants SQLite would read as a GLOB pattern.
  it("matches the SQL candidate query", () => {
    assert.deepEqual(lookupKeyIndex(sample, "amo"), [2, 3]);
    assert.deepEqual(lookupKeyIndex(sample, "AMOR"), [4]);
    assert.deepEqual(lookupKeyIndex(sample, "roma"), [5, 6]);
    assert.deepEqual(lookupKeyIndex(sample, "a1b"), [7]);
    assert.deepEqual(lookupKeyIndex(sample, "a"), [7]);
    assert.deepEqual(lookupKeyIndex(sample, "am"), []);
    assert.equal(lookupKeyIndex(sample, "viden'?"), null);
  });

  // SQLite's lower() and NOCASE fold ASCII letters only; folding accented letters would match rows
  // the original SQL never matched.
  it("folds ASCII only", () => {
    assert.equal(sqliteLower("ĀMO"), "Āmo");
    assert.deepEqual(lookupKeyIndex(sample, "RÔMA"), []);
  });

  it("agrees with SQLite on the real dictionary", () => {
    const sql = dictionaryDb.prepare(
      "SELECT rowid FROM entries WHERE lower(entry_key) = lower(?) OR lower(entry_key) GLOB lower(?) || '[0-9]*'",
    );
    for (const variant of ["amo", "Roma", "res", "video", "sum", "a", "e", "iacio", "jacio", "zzz"]) {
      const expected = (sql.all(variant, variant) as { rowid: number }[]).map((row) => row.rowid);
      assert.deepEqual(candidateRowids(variant), expected, variant);
    }
  });
});
