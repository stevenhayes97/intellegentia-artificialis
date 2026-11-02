/**
 * Random search + word-detail display validation (CLI).
 *
 *   npx tsx apps/api/src/search-display-fuzz.ts --generate 2500 --out /tmp/queries.json
 *   npx tsx apps/api/src/search-display-fuzz.ts --queries /tmp/queries.json --offset 0 --limit 250 --out /tmp/chunk-0.json
 */
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { dictionaryDb } from "./dictionary/db.ts";
import { lemmaFromKey } from "./dictionary/latin.ts";
import { searchForms } from "./dictionary/search.ts";
import { loadWord } from "./dictionary/word.ts";
import type { ParadigmTable } from "./dictionary/paradigm.ts";
import { formatSpeechType } from "../../web/src/speech-type.ts";
import { genderDisplayLabel, isCommonGender } from "../../web/src/gender.ts";
import { cadenceSteps, stressSyllableLabel } from "../../web/src/pronunciation.ts";
import type { WordMatch } from "../../web/src/api.ts";

type QueryItem = { query: string; key: string };

type Failure = {
  query: string;
  key: string;
  stage: "search" | "search_match" | "word" | "word_display";
  message: string;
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
    }
  }
  return out;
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

function assertMatchDisplay(match: WordMatch, query: string, key: string): Failure | null {
  if (!match.key || !match.headword) {
    return { query, key, stage: "search_match", message: "empty key or headword" };
  }
  if (!WORD_CLASSES.has(match.class)) {
    return { query, key, stage: "search_match", message: `invalid class ${match.class}` };
  }
  try {
    const label = formatSpeechType(match);
    if (!label || label.includes("undefined") || label.includes("NaN")) {
      return { query, key, stage: "search_match", message: `bad speech type label: ${label}` };
    }
  } catch (err) {
    return {
      query,
      key,
      stage: "search_match",
      message: `formatSpeechType threw: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
  return null;
}

function assertWordDisplay(query: string, key: string): Failure | null {
  const detail = loadWord(key);
  if (!detail) {
    return { query, key, stage: "word", message: "loadWord returned null" };
  }
  const w = detail.word;
  if (!w.key || !w.headword) {
    return { query, key, stage: "word", message: "empty key or headword on word detail" };
  }
  if (!WORD_CLASSES.has(w.class)) {
    return { query, key, stage: "word", message: `invalid class ${w.class}` };
  }

  const asMatch: WordMatch = {
    key: w.key,
    headword: w.headword,
    partOfSpeech: w.partOfSpeech,
    class: w.class,
    gloss: w.gloss,
    declension: w.declension,
    conjugation: w.conjugation,
  };
  const matchFail = assertMatchDisplay(asMatch, query, key);
  if (matchFail) return { ...matchFail, stage: "word_display" };

  if (w.gender) {
    try {
      genderDisplayLabel(w.gender);
      isCommonGender(w.gender);
    } catch (err) {
      return {
        query,
        key,
        stage: "word_display",
        message: `gender helpers threw: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  if (detail.table) {
    const { columns, rows } = detail.table;
    if (!columns.length) {
      return { query, key, stage: "word_display", message: "paradigm table has no columns" };
    }
    for (const row of rows) {
      if (!row.label) {
        return { query, key, stage: "word_display", message: "paradigm row missing label" };
      }
      if (row.cells.length > columns.length) {
        return {
          query,
          key,
          stage: "word_display",
          message: `row "${row.label}" has ${row.cells.length} cells but only ${columns.length} columns`,
        };
      }
      for (const cell of row.cells) {
        if (typeof cell !== "string") {
          return { query, key, stage: "word_display", message: `non-string cell on row ${row.label}` };
        }
      }
    }
  }

  if (detail.pronunciation) {
    const g = detail.pronunciation;
    if (g.syllableCount < 1) {
      return { query, key, stage: "word_display", message: "syllableCount < 1" };
    }
    if (g.stressSyllable != null && (g.stressSyllable < 1 || g.stressSyllable > g.syllableCount)) {
      return {
        query,
        key,
        stage: "word_display",
        message: `stress syllable ${g.stressSyllable} out of range for count ${g.syllableCount}`,
      };
    }
    try {
      stressSyllableLabel(g.stressSyllable, g.syllableCount);
      const steps = cadenceSteps(g);
      if (steps.length === 0 && g.syllables.trim()) {
        return { query, key, stage: "word_display", message: "cadenceSteps empty despite syllables" };
      }
    } catch (err) {
      return {
        query,
        key,
        stage: "word_display",
        message: `pronunciation display threw: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  const walkSenses = (nodes: typeof detail.lewisShort): Failure | null => {
    for (const node of nodes) {
      if (!node.path || typeof node.text !== "string") {
        return { query, key, stage: "word_display", message: "invalid sense node" };
      }
      const childFail = walkSenses(node.children);
      if (childFail) return childFail;
    }
    return null;
  };
  const senseFail = walkSenses(detail.lewisShort);
  if (senseFail) return senseFail;

  return null;
}

function runChunk(queriesPath: string, offset: number, limit: number, outPath: string): void {
  const payload = JSON.parse(readFileSync(queriesPath, "utf8")) as {
    items: QueryItem[];
  };
  const slice = payload.items.slice(offset, offset + limit);
  const failures: Failure[] = [];
  let searched = 0;
  let matchCount = 0;

  for (const { query, key } of slice) {
    searched += 1;
    let result;
    try {
      result = searchForms(query);
    } catch (err) {
      failures.push({
        query,
        key,
        stage: "search",
        message: `searchForms threw: ${err instanceof Error ? err.message : String(err)}`,
      });
      continue;
    }
    if (!result.ok) {
      failures.push({ query, key, stage: "search", message: "searchForms returned ok:false" });
      continue;
    }
    for (const match of result.matches) {
      matchCount += 1;
      const asMatch: WordMatch = {
        key: match.key,
        headword: match.headword,
        partOfSpeech: match.partOfSpeech,
        class: match.class,
        gloss: match.gloss,
        declension: match.declension,
        conjugation: match.conjugation,
      };
      const fail = assertMatchDisplay(asMatch, query, key);
      if (fail) failures.push(fail);
    }

    const wordFail = assertWordDisplay(query, key);
    if (wordFail) failures.push(wordFail);
  }

  const summary = {
    ok: failures.length === 0,
    offset,
    limit: slice.length,
    searched,
    matchCount,
    failureCount: failures.length,
    failures,
  };
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(summary, null, 2));
  console.log(
    JSON.stringify({
      ok: summary.ok,
      offset,
      searched,
      matchCount,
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
  runChunk(args.queries, offset, limit, out);
} else {
  console.error("Usage: --generate N --out path | --queries path --offset N --limit N --out path");
  process.exit(1);
}
