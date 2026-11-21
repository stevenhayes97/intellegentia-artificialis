/**
 * Random search + word-detail display validation (CLI).
 *
 * Direct path: dictionary modules + web display helpers (same as Svelte, no HTTP).
 * HTTP path: ephemeral API server + web `searchWords` / `fetchWord` (`readWordPage` / `readMatch`).
 *
 *   npx tsx apps/api/src/search-display-fuzz.ts --generate 2500 --out /tmp/queries.json
 *   npx tsx apps/api/src/search-display-fuzz.ts --queries /tmp/queries.json --offset 0 --limit 250 --mode both
 *   npx tsx apps/api/src/search-display-fuzz.ts --queries /tmp/queries.json --base http://127.0.0.1:3000 --mode http
 */
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { AddressInfo } from "node:net";
import { once } from "node:events";
import { dictionaryDb } from "./dictionary/db.ts";
import { lemmaFromKey } from "./dictionary/latin.ts";
import { searchForms } from "./dictionary/search.ts";
import { loadWord } from "./dictionary/word.ts";
import type { ParadigmTable } from "./dictionary/paradigm.ts";
import {
  formatConjugationRoman,
  formatDeclensionRoman,
  formatSpeechType,
} from "../../web/src/speech-type.ts";
import { genderDisplayLabel, isCommonGender } from "../../web/src/gender.ts";
import {
  cadenceSteps,
  pronunciationSourceLabel,
  stressSyllableLabel,
} from "../../web/src/pronunciation.ts";
import type { SenseNode, WordMatch, WordPage } from "../../web/src/api.ts";

type QueryItem = { query: string; key: string };

type Failure = {
  query: string;
  key: string;
  stage: string;
  message: string;
};

type RunMode = "direct" | "http" | "both";

type DisplayBundle = {
  word: WordPage["word"];
  pronunciation: WordPage["pronunciation"];
  table: WordPage["table"];
  lewisShort: SenseNode[];
};

const WORD_CLASSES = new Set(["noun", "verb", "adjective", "other"]);

function parseArgs(argv: string[]): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--generate") {
      out.generate = Number(argv[++i]);
    } else if (arg === "--seed") {
      out.seed = Number(argv[++i]);
    } else if (arg === "--out") {
      out.out = argv[++i];
    } else if (arg === "--queries") {
      out.queries = argv[++i];
    } else if (arg === "--offset") {
      out.offset = Number(argv[++i]);
    } else if (arg === "--limit") {
      out.limit = Number(argv[++i]);
    } else if (arg === "--mode") {
      out.mode = argv[++i];
    } else if (arg === "--base") {
      out.base = argv[++i];
    }
  }
  return out;
}

function parseMode(raw: unknown): RunMode {
  if (raw === "direct" || raw === "http" || raw === "both") return raw;
  return "both";
}

function mulberry32(seed: number): () => number {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomForm(table: ParadigmTable | null | undefined, random: () => number): string | null {
  if (!table?.rows.length) return null;
  const row = table.rows[Math.floor(random() * table.rows.length)];
  if (!row?.cells.length) return null;
  const cell = row.cells[Math.floor(random() * row.cells.length)];
  const trimmed = cell?.trim();
  return trimmed || null;
}

function generate(count: number, seed: number, outPath: string): void {
  const random = mulberry32(seed);
  const keys = dictionaryDb
    .prepare(`SELECT entry_key FROM entries ORDER BY RANDOM() LIMIT ?`)
    .all(count) as Array<{ entry_key: string }>;

  const items: QueryItem[] = [];
  for (const { entry_key } of keys) {
    const lemma = lemmaFromKey(entry_key);
    if (random() < 0.45) {
      items.push({ query: lemma, key: entry_key });
      continue;
    }
    const detail = loadWord(entry_key);
    const form = randomForm(detail?.table ?? null, random) ?? lemma;
    items.push({ query: form, key: entry_key });
  }

  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify({ seed, count: items.length, items }, null, 0));
  console.log(JSON.stringify({ ok: true, generated: items.length, out: outPath, seed }));
}

function assertMatchDisplay(match: WordMatch, query: string, key: string, stage: string): Failure | null {
  if (!match.key || !match.headword) {
    return { query, key, stage, message: "empty key or headword" };
  }
  if (!WORD_CLASSES.has(match.class)) {
    return { query, key, stage, message: `invalid class ${match.class}` };
  }
  try {
    const label = formatSpeechType(match);
    if (!label || label.includes("undefined") || label.includes("NaN")) {
      return { query, key, stage, message: `bad speech type label: ${label}` };
    }
  } catch (err) {
    return {
      query,
      key,
      stage,
      message: `formatSpeechType threw: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
  return null;
}

function assertWordBundleDisplay(query: string, key: string, detail: DisplayBundle, stage: string): Failure | null {
  const w = detail.word;
  if (!w.key || !w.headword) {
    return { query, key, stage, message: "empty key or headword on word detail" };
  }
  if (!WORD_CLASSES.has(w.class)) {
    return { query, key, stage, message: `invalid class ${w.class}` };
  }

  const asMatch: WordMatch = {
    key: w.key,
    headword: w.headword,
    partOfSpeech: w.partOfSpeech,
    class: w.class,
    gloss: w.gloss,
    gender: w.gender,
    declension: w.declension,
    conjugation: w.conjugation,
    properNameKind: w.properNameKind,
  };
  const matchFail = assertMatchDisplay(asMatch, query, key, stage);
  if (matchFail) return matchFail;

  try {
    if (w.declension != null) formatDeclensionRoman(w.class, w.declension);
    if (w.conjugation != null) formatConjugationRoman(w.conjugation);
  } catch (err) {
    return {
      query,
      key,
      stage,
      message: `declension/conjugation labels threw: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  if (w.gender) {
    try {
      genderDisplayLabel(w.gender);
      isCommonGender(w.gender);
    } catch (err) {
      return {
        query,
        key,
        stage,
        message: `gender helpers threw: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  if (detail.table) {
    const { columns, rows } = detail.table;
    if (!columns.length) {
      return { query, key, stage, message: "paradigm table has no columns" };
    }
    for (const row of rows) {
      if (!row.label) {
        return { query, key, stage, message: "paradigm row missing label" };
      }
      if (row.cells.length > columns.length) {
        return {
          query,
          key,
          stage,
          message: `row "${row.label}" has ${row.cells.length} cells but only ${columns.length} columns`,
        };
      }
      for (const cell of row.cells) {
        if (typeof cell !== "string") {
          return { query, key, stage, message: `non-string cell on row ${row.label}` };
        }
      }
    }
  }

  if (detail.pronunciation) {
    const g = detail.pronunciation;
    if (g.syllableCount < 1) {
      return { query, key, stage, message: "syllableCount < 1" };
    }
    if (g.stressSyllable != null && (g.stressSyllable < 1 || g.stressSyllable > g.syllableCount)) {
      return {
        query,
        key,
        stage,
        message: `stress syllable ${g.stressSyllable} out of range for count ${g.syllableCount}`,
      };
    }
    try {
      pronunciationSourceLabel(g.source);
      stressSyllableLabel(g.stressSyllable, g.syllableCount);
      const steps = cadenceSteps(g);
      if (steps.length === 0 && g.syllables.trim()) {
        return { query, key, stage, message: "cadenceSteps empty despite syllables" };
      }
    } catch (err) {
      return {
        query,
        key,
        stage,
        message: `pronunciation display threw: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  const walkSenses = (nodes: SenseNode[]): Failure | null => {
    for (const node of nodes) {
      if (!node.path || typeof node.text !== "string") {
        return { query, key, stage, message: "invalid sense node" };
      }
      const childFail = walkSenses(node.children);
      if (childFail) return childFail;
    }
    return null;
  };
  return walkSenses(detail.lewisShort);
}

function bundleFromLoadWord(key: string): DisplayBundle | null {
  const detail = loadWord(key);
  if (!detail) return null;
  return {
    word: detail.word,
    pronunciation: detail.pronunciation,
    table: detail.table,
    lewisShort: detail.lewisShort,
  };
}

function runDirectQuery(query: string, key: string, failures: Failure[]): { matchCount: number } {
  let matchCount = 0;
  let result;
  try {
    result = searchForms(query);
  } catch (err) {
    failures.push({
      query,
      key,
      stage: "direct_search",
      message: `searchForms threw: ${err instanceof Error ? err.message : String(err)}`,
    });
    return { matchCount };
  }
  if (!result.ok) {
    failures.push({ query, key, stage: "direct_search", message: "searchForms returned ok:false" });
    return { matchCount };
  }
  for (const match of result.matches) {
    matchCount += 1;
    const asMatch: WordMatch = {
      key: match.key,
      headword: match.headword,
      partOfSpeech: match.partOfSpeech,
      class: match.class,
      gloss: match.gloss,
      gender: match.gender,
      declension: match.declension,
      conjugation: match.conjugation,
      properNameKind: match.properNameKind,
    };
    const fail = assertMatchDisplay(asMatch, query, key, "direct_search_match");
    if (fail) failures.push(fail);
  }

  const bundle = bundleFromLoadWord(key);
  if (!bundle) {
    failures.push({ query, key, stage: "direct_word", message: "loadWord returned null" });
    return { matchCount };
  }
  const wordFail = assertWordBundleDisplay(query, key, bundle, "direct_word_display");
  if (wordFail) failures.push(wordFail);
  return { matchCount };
}

async function runHttpQuery(
  query: string,
  key: string,
  failures: Failure[],
  searchWords: (q: string) => Promise<{ matches: WordMatch[] }>,
  fetchWord: (k: string) => Promise<WordPage>,
): Promise<{ matchCount: number }> {
  let matchCount = 0;
  try {
    const result = await searchWords(query);
    for (const match of result.matches) {
      matchCount += 1;
      const fail = assertMatchDisplay(match, query, key, "http_search_match");
      if (fail) failures.push(fail);
    }
  } catch (err) {
    failures.push({
      query,
      key,
      stage: "http_search",
      message: `searchWords threw: ${err instanceof Error ? err.message : String(err)}`,
    });
  }

  try {
    const page = await fetchWord(key);
    const wordFail = assertWordBundleDisplay(query, key, page, "http_word_display");
    if (wordFail) failures.push(wordFail);
  } catch (err) {
    failures.push({
      query,
      key,
      stage: "http_word",
      message: `fetchWord threw: ${err instanceof Error ? err.message : String(err)}`,
    });
  }
  return { matchCount };
}

async function startEphemeralServer(): Promise<{ base: string; close: () => Promise<void> }> {
  process.env.DICTIONARY_FUZZ = "1";
  const { createApp } = await import("./app.ts");
  const server = createApp().listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  return {
    base: `http://127.0.0.1:${port}`,
    close: async () => {
      server.close();
      await once(server, "close");
    },
  };
}

function configureWebClient(base: string): void {
  globalThis.window = { API_URL: base } as typeof globalThis.window;
}

async function runChunk(
  queriesPath: string,
  offset: number,
  limit: number,
  outPath: string,
  mode: RunMode,
  baseUrl?: string,
): Promise<void> {
  const payload = JSON.parse(readFileSync(queriesPath, "utf8")) as {
    items: QueryItem[];
  };
  const slice = payload.items.slice(offset, offset + limit);
  const failures: Failure[] = [];
  let searched = 0;
  let directMatchCount = 0;
  let httpMatchCount = 0;

  let closeServer: (() => Promise<void>) | null = null;
  let apiBase = baseUrl;
  const needsHttp = mode === "http" || mode === "both";
  if (needsHttp && !apiBase) {
    const server = await startEphemeralServer();
    apiBase = server.base;
    closeServer = server.close;
  }

  let searchWords: ((q: string) => Promise<{ matches: WordMatch[] }>) | null = null;
  let fetchWord: ((k: string) => Promise<WordPage>) | null = null;
  if (needsHttp && apiBase) {
    configureWebClient(apiBase);
    const api = await import("../../web/src/api.ts");
    searchWords = api.searchWords;
    fetchWord = api.fetchWord;
  }

  try {
    for (const { query, key } of slice) {
      searched += 1;
      if (mode === "direct" || mode === "both") {
        const { matchCount } = runDirectQuery(query, key, failures);
        directMatchCount += matchCount;
      }
      if (needsHttp && searchWords && fetchWord) {
        const { matchCount } = await runHttpQuery(query, key, failures, searchWords, fetchWord);
        httpMatchCount += matchCount;
      }
    }
  } finally {
    if (closeServer) await closeServer();
  }

  const summary = {
    ok: failures.length === 0,
    mode,
    apiBase: needsHttp ? apiBase ?? null : null,
    offset,
    limit: slice.length,
    searched,
    directMatchCount: mode === "http" ? null : directMatchCount,
    httpMatchCount: needsHttp ? httpMatchCount : null,
    failureCount: failures.length,
    failures,
  };
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(summary, null, 2));
  console.log(
    JSON.stringify({
      ok: summary.ok,
      mode,
      offset,
      searched,
      directMatchCount: summary.directMatchCount,
      httpMatchCount: summary.httpMatchCount,
      failureCount: failures.length,
      out: outPath,
    }),
  );
}

const args = parseArgs(process.argv.slice(2));
if (typeof args.generate === "number") {
  const out = String(args.out ?? "/tmp/search-display-queries.json");
  const seed = typeof args.seed === "number" ? args.seed : 42;
  generate(args.generate, seed, out);
} else if (typeof args.queries === "string") {
  const offset = typeof args.offset === "number" ? args.offset : 0;
  const limit = typeof args.limit === "number" ? args.limit : 2500;
  const out = String(args.out ?? `/tmp/search-display-chunk-${offset}.json`);
  const mode = parseMode(args.mode);
  const base = typeof args.base === "string" ? args.base : undefined;
  runChunk(args.queries, offset, limit, out, mode, base).catch((err) => {
    console.error(err);
    process.exit(1);
  });
} else {
  console.error(
    "Usage: --generate N --out path | --queries path [--offset N] [--limit N] [--mode direct|http|both] [--base URL] --out path",
  );
  process.exit(1);
}
