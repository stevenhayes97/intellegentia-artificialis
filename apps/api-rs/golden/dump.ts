/**
 * Writes the TypeScript API's answers for /api/paradigm, /api/words, /api/words/:key, /api/search,
 * /api/lookup and /api/word-of-the-day, and the generate check's form recognizer, as JSON lines,
 * so the Rust port can be compared with them. The Rust `golden` binary reads this file,
 * recomputes every answer and prints the lines that differ.
 *
 * `golden/run.mjs` runs it in shards on every core, caches the output, and runs the comparison;
 * use that. By hand:
 *
 *   npx tsx apps/api-rs/golden/dump.ts > /tmp/ts.jsonl
 *
 * Options, for splitting the run across processes:
 *   --shard=K/N   only the items whose index modulo N is K: headwords, keys, queries, sentences, words
 *                 and edge cases alike (the pool, the dates and the recognizer's edge words go to shard 0)
 *   --sample=S    only one item in S of each dictionary-wide list (headwords, keys, queries, sentences,
 *                 words); edge cases, the pool and the dates are always kept. S has no factor 2, 5 or 7.
 *                 A sample is a subset of the full run, and no record depends on the number of shards.
 *   --after=LEMMA only headwords sorted after LEMMA, to resume an interrupted run (skips edge cases)
 *   --only=A,B    only these record types: paradigm, word, list (/api/words and /api/search), lookup, daily
 *                 (the pool and the dates), recognize (isRecognizedLatinForm)
 */
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath, pathToFileURL } from "node:url";
import { lookupParadigm } from "../../api/src/dictionary/paradigm-lookup.ts";
import { loadWord } from "../../api/src/dictionary/word.ts";
import { searchForms, suggestWithForms } from "../../api/src/dictionary/search.ts";
import { parsePartOfSpeechFilters } from "../../api/src/dictionary/part-of-speech.ts";
import { parseSearchMode } from "../../api/src/endpoints/search-mode.ts";
import { lookupCurated } from "../../api/src/dictionary/curated-lookup.ts";
import { nounPool, wordOfTheDay } from "../../api/src/dictionary/daily.ts";
import { lemmaFromKey, type LatinLetterform } from "../../api/src/dictionary/latin.ts";
import { isRecognizedLatinForm } from "../../api/src/dictionary/form-recognizer.ts";

// Opened like src/dictionary/db.ts: immutable=1 reads the WAL-mode file with no -wal/-shm and no locks.
// CI runs eight of these at once; a plain read-only open races to build the WAL index and fails with
// "database is locked".
const dbFile = fileURLToPath(new URL("../../api/lewis_short.db", import.meta.url));
const dbUri = `${pathToFileURL(dbFile).href}?mode=ro&immutable=1`;
const db = new DatabaseSync(dbUri, { readOnly: true });
const keys = (db.prepare("SELECT entry_key FROM entries ORDER BY entry_key").all() as Array<{ entry_key: string }>).map(
  (row) => row.entry_key,
);

const option = (name: string) => process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const [shard, shards] = (option("shard") ?? "0/1").split("/").map(Number);
const sample = Number(option("sample") ?? "1");
if (!Number.isInteger(shards) || shards < 1 || !Number.isInteger(shard) || shard < 0 || shard >= shards)
  throw new Error("--shard must be K/N with 0 <= K < N");
// Letterform J goes to every tenth item, filters to every seventh, the default lookup mode to every
// other word: a sample sharing a factor with those (--sample=10 keeps only J) would skew the mix.
if (!Number.isInteger(sample) || sample < 1 || [2, 5, 7].some((factor) => sample % factor === 0))
  throw new Error("--sample must be a whole number with no factor 2, 5 or 7 (1, 3, 11, 13, ...)");
const after = option("after");
const first = shard === 0 && after === undefined;
const only = option("only")?.split(",");
const wanted = (type: string) => !only || only.includes(type);
/** Item `index` of a dictionary-wide list is in this run: one in `sample`, split across the shards. */
const mine = (index: number) => index % sample === 0 && Math.floor(index / sample) % shards === shard;
/** Edge cases are few, but some fan out into every mode and filter, so they are split across the shards too. */
const edgeCase = (index: number) => after === undefined && index % shards === shard;

const out = (record: unknown) => process.stdout.write(`${JSON.stringify(record)}\n`);

/** Typed-query edge cases: marks, J, case, padding, hyphens, invisible characters. */
const EDGE = [
  "",
  "   ",
  "amō",
  "Amo",
  "AMICUS",
  " rosa ",
  "jacio",
  "iacio",
  "Iulius",
  "Julius",
  "cōn-sisto",
  "pu\u00ADer",
  "\uFEFFdomus",
  "rēx",
  "aequor",
  "æquor",
  "cœlum",
  "sum",
  "possum",
  "eo",
  "fero",
  "volo",
  "nolo",
  "malo",
  "fio",
  "ego",
  "qui",
  "hic",
  "bini",
  "ducenti",
  "Roma",
  "Athenae",
  "Carthago",
  "domus",
  "vas",
  "loquor",
  "utor",
  "123",
  "a1",
  "x",
  "ăb-ŏlesco",
];
const KINDS = ["noun", "verb"] as const;
EDGE.forEach((q, index) => {
  if (!wanted("paradigm") || !edgeCase(index)) return;
  for (const kind of KINDS) {
    for (const letterform of ["i", "j"] as LatinLetterform[]) {
      out({ t: "paradigm", q, kind, letterform, r: lookupParadigm(q, kind, letterform) });
    }
  }
});

// Every headword as a noun and as a verb. Letterform J only changes formatting, so every
// tenth headword is enough to cover it.
const lemmas = wanted("paradigm") ? [...new Set(keys.map(lemmaFromKey))].sort() : [];
lemmas.forEach((q, index) => {
  if (!mine(index) || (after !== undefined && q <= after)) return;
  for (const kind of KINDS) {
    const forms: LatinLetterform[] = index % 10 === 0 ? ["i", "j"] : ["i"];
    for (const letterform of forms) out({ t: "paradigm", q, kind, letterform, r: lookupParadigm(q, kind, letterform) });
  }
});

/** Raw `/api/words/:key` values: padding, case, I/J, marks, hyphens, invisible characters, misses. */
const WORD_EDGE = [
  "",
  "   ",
  " amo ",
  "AMO",
  "Amo",
  "amō",
  "iacio",
  "jacio",
  "Iulius",
  "IULIUS",
  "roma",
  "ROMA",
  "cōn-sisto",
  "\uFEFFdomus",
  "pu\u00ADer",
  "aequor",
  "æquor",
  "malus",
  "magnus",
  "bonus",
  "sum",
  "do",
  "pareo",
  "minor",
  "nonexistent",
  "a1",
  "123",
  "x",
];
WORD_EDGE.forEach((key, index) => {
  if (!wanted("word") || !edgeCase(index)) return;
  for (const letterform of ["i", "j"] as LatinLetterform[])
    out({ t: "word", key, letterform, r: loadWord(key, letterform) });
});

// Every entry key as stored (the word page links by key). Every tenth also in letterform J.
keys.forEach((key, index) => {
  if (!wanted("word") || !mine(index) || (after !== undefined && key <= after)) return;
  const forms: LatinLetterform[] = index % 10 === 0 ? ["i", "j"] : ["i"];
  for (const letterform of forms) out({ t: "word", key, letterform, r: loadWord(key, letterform) });
});

/** `/api/words` and `/api/search` as their endpoints call them (mode parsed, pos read only in english and latin modes). */
type WordList = "suggest" | "search";
const wordList = (
  list: WordList,
  q: string,
  mode: string | undefined,
  pos: string[] | undefined,
  letterform: LatinLetterform,
) => {
  const parsed = parseSearchMode(mode);
  const options = {
    letterform,
    mode: parsed,
    partsOfSpeech: parsed === "english" || parsed === "latin" ? parsePartOfSpeechFilters(pos) : undefined,
  };
  return list === "suggest" ? suggestWithForms(q, options) : searchForms(q, options);
};
const listRecord = (
  list: WordList,
  q: string,
  mode: string | undefined,
  pos: string[] | undefined,
  letterform: LatinLetterform,
) => out({ t: "list", list, q, mode, pos, letterform, r: wordList(list, q, mode, pos, letterform) });

/** Typed text: padding, case, marks, I/J, LIKE and GLOB wildcards, stopwords, stems, phrases, scripts. */
const LIST_EDGE = [
  "",
  "   ",
  "a",
  "am",
  "amo",
  "amō",
  " AMO ",
  "Iulius",
  "julius",
  "æquor",
  "\uFEFFrosa",
  "pu\u00ADer",
  "cōn-sisto",
  "%",
  "_",
  "a%",
  "a_o",
  "\\",
  "am*",
  "a?o",
  "[a]",
  "1",
  "a1",
  "rege",
  "vide",
  "dic",
  "fer",
  "es",
  "regis",
  "vidit",
  "cepit",
  "videre",
  "amare",
  "mori",
  "regi",
  "fore",
  "amavisse",
  "amantem",
  "beans",
  "humans",
  "scythe",
  "zone",
  "Cotton",
  "same",
  "chaos",
  "venus",
  "triarius",
  "ereptam",
  "suspensum",
  "amandi",
  "euntem",
  "facta",
  "capture",
  "means",
  "agricolam",
  "the",
  " The ",
  "to",
  "running",
  "carried",
  "glasses",
  "girls",
  "young girl",
  "  YOUNG   girl ",
  "to love",
  "love",
  "lov",
  "war",
  "wars",
  "warred",
  "warring",
  "go",
  "goes",
  "ἀγάπη",
  "😀",
  "naïve",
  "café",
  "x y z",
  "Proserpine",
  "proserpine",
  "the Rhine",
  "Mercury",
  "Trojans",
  "nymph",
  "Poet",
  "put to death",
  "Rome",
  "rome",
  "Tiber",
  "Syracuse",
  "Thessaly",
  "Mount Etna",
];
const LIST_MODES = [undefined, "dictionary", "latin", "english", "both", " ENGLISH ", "bogus"];
const LIST_POS: Array<string[] | undefined> = [
  undefined,
  ["noun"],
  ["verb", "adjective"],
  ["other"],
  ["adverb,preposition", "bogus"],
  ["bogus"],
];
LIST_EDGE.forEach((q, index) => {
  if (!wanted("list") || !edgeCase(index)) return;
  for (const list of ["suggest", "search"] as WordList[]) {
    for (const mode of LIST_MODES) {
      for (const pos of LIST_POS) listRecord(list, q, mode, pos, "i");
    }
    listRecord(list, q, undefined, undefined, "j");
    listRecord(list, q, "english", undefined, "j");
  }
});

// Queries from the dictionary itself, each through both endpoints: Latin (lemmas, their two- and
// three-letter prefixes, words of the curated Latin sentences) in the default and latin modes,
// English (definition words, sentence-translation words, two-word definition openings) in the
// default and english modes. Every seventh carries a part-of-speech filter, every tenth uses J.
const distinct = (values: Iterable<string>) => [...new Set(values)].filter(Boolean).sort();
const every = <T>(values: T[], step: number) => values.filter((_, index) => index % step === 0);
const sentences = db.prepare("SELECT latin, english FROM curated_sentences").all() as Array<{
  latin: string;
  english: string;
}>;
const definitions = (
  db.prepare("SELECT definition FROM curated_definitions").all() as Array<{ definition: string }>
).map((row) => row.definition);
const allLemmas = distinct(keys.map(lemmaFromKey));
const latinQueries = distinct([
  ...every(allLemmas, 25),
  ...allLemmas.map((lemma) => lemma.slice(0, 2)),
  ...every(distinct(allLemmas.map((lemma) => lemma.slice(0, 3))), 3),
  ...every(distinct(sentences.flatMap((row) => row.latin.match(/\p{L}+/gu) ?? [])), 2),
]);
const englishQueries = distinct([
  ...every(distinct(definitions.flatMap((text) => text.toLowerCase().match(/[a-z]+/g) ?? [])), 4),
  ...every(distinct(sentences.flatMap((row) => row.english.match(/[A-Za-z]+/g) ?? [])), 3),
  ...every(distinct(definitions.map((text) => text.toLowerCase().match(/^[a-z]+ [a-z]+/)?.[0] ?? "")), 20),
]);
const corpus: Array<[string, Array<string | undefined>]> = [
  ...latinQueries.map((q): [string, Array<string | undefined>] => [q, [undefined, "latin"]]),
  ...englishQueries.map((q): [string, Array<string | undefined>] => [q, [undefined, "english"]]),
];
corpus.forEach(([q, modes], index) => {
  if (!wanted("list") || !mine(index) || after !== undefined) return;
  const pos = index % 7 === 0 ? LIST_POS[1 + ((index / 7) % 4)] : undefined;
  const letterform: LatinLetterform = index % 10 === 0 ? "j" : "i";
  for (const list of ["suggest", "search"] as WordList[]) {
    for (const mode of modes) listRecord(list, q, mode, pos, letterform);
  }
});

/** `/api/lookup` as its endpoint calls it: mode parsed, context trimmed (blank is none). */
const lookupRecord = (
  q: string,
  mode: string | undefined,
  context: string | undefined,
  letterform: LatinLetterform,
) => {
  const trimmed = context?.trim();
  const r = lookupCurated(q, { letterform, mode: parseSearchMode(mode), contextLatin: trimmed || undefined });
  out({ t: "lookup", q, mode, context, letterform, r });
};
const LOOKUP_MODES = [undefined, "english", "latin", "dictionary"];
const LOOKUP_CONTEXTS = [undefined, "", "   ", "Puella rosam amat.", "Milites duci parent; dux milites laudat."];
LIST_EDGE.forEach((q, index) => {
  if (!wanted("lookup") || !edgeCase(index)) return;
  for (const mode of LOOKUP_MODES) {
    for (const context of LOOKUP_CONTEXTS) lookupRecord(q, mode, context, "i");
  }
  lookupRecord(q, "english", "Iulia Pompeio nupsit.", "j");
});

// The tutor's lookups: each English word of a curated sentence's translation with that sentence's
// Latin as context (english mode and default mode), and each of its Latin words (default mode).
// Every third sentence; every tenth of those uses J. Every other English word (alternating from
// sentence to sentence) is also looked up in the default mode.
sentences.forEach((sentence, index) => {
  if (!wanted("lookup") || index % 3 !== 0 || !mine(index / 3) || after !== undefined) return;
  const letterform: LatinLetterform = (index / 3) % 10 === 0 ? "j" : "i";
  [...new Set(sentence.english.match(/[A-Za-z]+/g) ?? [])].forEach((word, position) => {
    lookupRecord(word, "english", sentence.latin, letterform);
    if ((index / 3 + position) % 2 === 0) lookupRecord(word, undefined, sentence.latin, letterform);
  });
  for (const word of new Set(sentence.latin.match(/\p{L}+/gu) ?? []))
    lookupRecord(word, undefined, sentence.latin, letterform);
});

// The generate check's form recognizer: every word of every sense (Latin citations with their
// marks, and English), every alternate title, every headword, and made-up forms built on each
// headword, which test the stems and endings without a real word to lean on.
if (wanted("recognize")) {
  const senseWords = (
    db.prepare("SELECT sense_text FROM senses WHERE sense_text IS NOT NULL").all() as Array<{ sense_text: string }>
  ).flatMap((row) => row.sense_text.match(/[\p{L}\p{M}-]+/gu) ?? []);
  const titles = (db.prepare("SELECT form_text FROM entry_forms").all() as Array<{ form_text: string | null }>).map(
    (row) => row.form_text ?? "",
  );
  const MADE_UP = [
    "",
    "a",
    "ae",
    "am",
    "is",
    "ibus",
    "orum",
    "em",
    "es",
    "um",
    "ius",
    "issimus",
    "avit",
    "erunt",
    "isse",
    "ntur",
    "ret",
  ];
  const madeUp = allLemmas.flatMap((lemma, index) => {
    const stem = lemma.replace(/(?:us|um|a|o|or|is|es|er)$/, "");
    return MADE_UP.filter((_, at) => (index + at) % 4 === 0).map((ending) => stem + ending);
  });
  const EDGE_WORDS = [
    "",
    "a",
    "e",
    "i",
    "o",
    "u",
    "h",
    "ha",
    "x",
    "-",
    "a-b",
    "Rōma",
    "AMĀVIT",
    "æquor",
    "\uFEFFrosa",
    "pu\u00ADer",
    "jacio",
    "ἀγάπη",
  ];
  distinct([...EDGE_WORDS, ...senseWords, ...titles, ...allLemmas, ...madeUp]).forEach((w, index) => {
    if (mine(index) && after === undefined) out({ t: "recognize", w, r: isRecognizedLatinForm(w) });
  });
  if (first) for (const w of EDGE_WORDS) out({ t: "recognize", w, r: isRecognizedLatinForm(w) });
}

for (const letterform of (shard === 0 && wanted("daily") ? ["i", "j"] : []) as LatinLetterform[]) {
  out({ t: "pool", letterform, r: nounPool(letterform) });
}

// One instant per Chicago day for two years, plus the hours around midnight and DST changes.
const start = Date.UTC(2026, 0, 1, 12);
for (let day = 0; day < (shard === 0 && wanted("daily") ? 730 : 0); day += 1) {
  const at = start + day * 86_400_000;
  out({ t: "daily", at, letterform: "i", r: wordOfTheDay(new Date(at)) });
}
for (const iso of shard !== 0 || !wanted("daily")
  ? []
  : [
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
