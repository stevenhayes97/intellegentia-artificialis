/**
 * Writes the TypeScript API's answers for /api/paradigm, /api/words/:key and /api/word-of-the-day as JSON lines,
 * so the Rust port can be compared with them. The Rust `golden` binary reads this file,
 * recomputes every answer and prints the lines that differ.
 *
 *   npx tsx apps/api-rs/golden/dump.ts > /tmp/ts.jsonl
 *
 * Options, for splitting the run across processes:
 *   --shard=K/N   only headwords whose index modulo N is K (edge cases, pool and dates go to shard 0)
 *   --after=LEMMA only headwords sorted after LEMMA, to resume an interrupted run
 *   --only=A,B    only these record types: paradigm, word, daily (the pool and the dates)
 */
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { lookupParadigm } from "../../api/src/dictionary/paradigm-lookup.ts";
import { loadWord } from "../../api/src/dictionary/word.ts";
import { nounPool, wordOfTheDay } from "../../api/src/dictionary/daily.ts";
import { lemmaFromKey, type LatinLetterform } from "../../api/src/dictionary/latin.ts";

const dbFile = fileURLToPath(new URL("../../api/lewis_short.db", import.meta.url));
const db = new DatabaseSync(dbFile, { readOnly: true });
const keys = (db.prepare("SELECT entry_key FROM entries ORDER BY entry_key").all() as Array<{ entry_key: string }>).map(
  (row) => row.entry_key,
);

const option = (name: string) => process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const [shard, shards] = (option("shard") ?? "0/1").split("/").map(Number);
const after = option("after");
const first = shard === 0 && after === undefined;
const only = option("only")?.split(",");
const wanted = (type: string) => !only || only.includes(type);

const out = (record: unknown) => process.stdout.write(`${JSON.stringify(record)}\n`);

/** Typed-query edge cases: marks, J, case, padding, hyphens, invisible characters. */
const EDGE = [
  "", "   ", "amō", "Amo", "AMICUS", " rosa ", "jacio", "iacio", "Iulius", "Julius", "cōn-sisto",
  "pu\u00ADer", "\uFEFFdomus", "rēx", "aequor", "æquor", "cœlum", "sum", "possum", "eo", "fero",
  "volo", "nolo", "malo", "fio", "ego", "qui", "hic", "bini", "ducenti", "Roma", "Athenae",
  "Carthago", "domus", "vas", "loquor", "utor", "123", "a1", "x", "ăb-ŏlesco",
];
const KINDS = ["noun", "verb"] as const;
for (const q of first && wanted("paradigm") ? EDGE : []) {
  for (const kind of KINDS) {
    for (const letterform of ["i", "j"] as LatinLetterform[]) {
      out({ t: "paradigm", q, kind, letterform, r: lookupParadigm(q, kind, letterform) });
    }
  }
}

// Every headword as a noun and as a verb. Letterform J only changes formatting, so every
// tenth headword is enough to cover it.
const lemmas = wanted("paradigm") ? [...new Set(keys.map(lemmaFromKey))].sort() : [];
lemmas.forEach((q, index) => {
  if (index % shards !== shard || (after !== undefined && q <= after)) return;
  for (const kind of KINDS) {
    const forms: LatinLetterform[] = index % 10 === 0 ? ["i", "j"] : ["i"];
    for (const letterform of forms) out({ t: "paradigm", q, kind, letterform, r: lookupParadigm(q, kind, letterform) });
  }
});

/** Raw `/api/words/:key` values: padding, case, I/J, marks, hyphens, invisible characters, misses. */
const WORD_EDGE = [
  "", "   ", " amo ", "AMO", "Amo", "amō", "iacio", "jacio", "Iulius", "IULIUS", "roma", "ROMA", "cōn-sisto",
  "\uFEFFdomus", "pu\u00ADer", "aequor", "æquor", "malus", "magnus", "bonus", "sum", "do", "pareo", "minor",
  "nonexistent", "a1", "123", "x",
];
for (const key of first && wanted("word") ? WORD_EDGE : []) {
  for (const letterform of ["i", "j"] as LatinLetterform[]) out({ t: "word", key, letterform, r: loadWord(key, letterform) });
}

// Every entry key as stored (the word page links by key). Every tenth also in letterform J.
keys.forEach((key, index) => {
  if (!wanted("word") || index % shards !== shard || (after !== undefined && key <= after)) return;
  const forms: LatinLetterform[] = index % 10 === 0 ? ["i", "j"] : ["i"];
  for (const letterform of forms) out({ t: "word", key, letterform, r: loadWord(key, letterform) });
});

for (const letterform of (shard === 0 && wanted("daily") ? ["i", "j"] : []) as LatinLetterform[]) {
  out({ t: "pool", letterform, r: nounPool(letterform) });
}

// One instant per Chicago day for two years, plus the hours around midnight and DST changes.
const start = Date.UTC(2026, 0, 1, 12);
for (let day = 0; day < (shard === 0 && wanted("daily") ? 730 : 0); day += 1) {
  const at = start + day * 86_400_000;
  out({ t: "daily", at, letterform: "i", r: wordOfTheDay(new Date(at)) });
}
for (const iso of shard !== 0 || !wanted("daily") ? [] : [
  "2026-03-08T07:59:59Z",
  "2026-03-08T08:00:00Z",
  "2026-11-01T05:59:59Z",
  "2026-11-01T06:00:00Z",
  "2026-12-04T05:59:59Z",
  "2026-12-04T06:00:00Z",
  "1970-01-01T00:00:00Z",
  "2099-12-31T23:59:59Z",
]) {
  const at = Date.parse(iso);
  out({ t: "daily", at, letterform: "j", r: wordOfTheDay(new Date(at), "j") });
}
