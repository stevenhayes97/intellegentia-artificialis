#!/usr/bin/env node
// The part of /praetor that needs no model: cuts the dictionary into batches for the `praetor`
// subagents, remembers what has been read, and prints single entries for checking a finding.
// It opens the database read-only. The only repo file it writes is progress.json, and only `done`
// does that.
//
// Usage (from the repo root):
//   node --no-warnings .claude/skills/praetor/batches.mjs next <scope> [--batches N] [--from KEY] [--keys a,b,c] [--out DIR]
//       Writes up to 6 batches as text pages in a new folder outside the repo; prints their paths.
//   node --no-warnings .claude/skills/praetor/batches.mjs done <run folder> <batch number ...>
//       Marks batches as read. A batch left out is offered again by the next `next`.
//   node --no-warnings .claude/skills/praetor/batches.mjs show <scope> <key ...> [--find TEXT] [--max-chars N]
//       The whole record; with --find, only the text around TEXT, or "quote not found".
//   node --no-warnings .claude/skills/praetor/batches.mjs status
//
//   Scopes: origins, app, curated, ls. For trials: --db <path>, --progress <path>.

import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { ensureDatabase } from "../../../apps/api/db-parts.mjs";

export const MAX_BATCHES = 6;
export const BATCH_ENTRIES = 150;
export const BATCH_CHARS = 120_000;
export const PAGE_CHARS = 40_000;
/** The Read tool cuts long lines, so pages are wrapped well below its limit. */
export const LINE_CHARS = 1_500;

const fileOf = (path) => fileURLToPath(new URL(path, import.meta.url));
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const oneLine = (text) =>
  String(text ?? "")
    .replace(/\s+/g, " ")
    .trim();
const clip = (text, max) => {
  const line = oneLine(text);
  return line.length > max ? `${line.slice(0, max)} [cut]` : line;
};
const byKey = (a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);

// ---------------------------------------------------------------- records: { key, text }

function groupBy(rows, column) {
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row[column])) groups.set(row[column], []);
    groups.get(row[column]).push(row);
  }
  return groups;
}

/** What the scopes share: each entry's header, its article, and its first gloss. */
function dictionary(db) {
  const all = (sql) => db.prepare(sql).all();
  const entries = new Map(
    all(
      `SELECT e.entry_key, part_of_speech, title_orthography, title_genitive, declension, gender, main_notes,
              h.header, v.principal_parts
       FROM entries e LEFT JOIN lewis_short_headers h USING (entry_key) LEFT JOIN verb_headers v USING (entry_key)`,
    ).map((row) => [row.entry_key, row]),
  );
  const senses = groupBy(
    all("SELECT entry_key, path, sense_text FROM senses ORDER BY entry_key, sort_key"),
    "entry_key",
  );
  const definitions = groupBy(
    all("SELECT entry_key, rank, definition FROM curated_definitions ORDER BY entry_key, rank"),
    "entry_key",
  );
  const heading = (key) => {
    const e = entries.get(key);
    if (!e) return `## ${key} (no such entry)`;
    const fields = [
      e.part_of_speech ?? "no part of speech",
      [e.title_orthography, e.title_genitive].filter(Boolean).join(", "),
      e.principal_parts,
      e.declension != null && `decl. ${e.declension}`,
      e.gender,
    ];
    return `## ${key} | ${fields.filter(Boolean).join(" | ")}`;
  };
  const opening = (key, max) => {
    const e = entries.get(key);
    const text = [e?.header ?? e?.main_notes, ...(senses.get(key) ?? []).map((s) => s.sense_text)];
    return clip(text.filter(Boolean).join(" / "), max);
  };
  const gloss = (key) => definitions.get(key)?.[0].definition ?? opening(key, 60);
  return { all, entries, senses, definitions, heading, opening, gloss };
}

const SCOPES = {
  origins(db) {
    const d = dictionary(db);
    return d.all("SELECT * FROM word_origins").map((row) => {
      const { entry_key: key, roots, ...rest } = row;
      const lines = Object.entries(rest)
        .filter(([, value]) => value)
        .map(([column, value]) => `${column}: ${oneLine(value)}`);
      if (roots) {
        const named = roots.split("|").map((root) => {
          const [printed, target] = root.split(">");
          return target ? `${printed} -> ${target} (${d.gloss(target)})` : `${printed} (no single entry)`;
        });
        lines.push(`roots: ${named.join(" + ")}`);
      }
      return { key, text: [d.heading(key), ...lines, `article opening: ${d.opening(key, 300)}`].join("\n") };
    });
  },

  app(db) {
    const d = dictionary(db);
    const ladder = readJson(fileOf("../../../apps/api/tutor/vocabulary-ladder.json"));
    const cards = readJson(fileOf("../../../apps/api/src/flashcard-entries.json"));
    const icons = readJson(fileOf("../../../apps/web/src/word-gloss-icon-map.json"));
    const records = [];
    const add = (key, lines) => records.push({ key, text: [`## ${key}`, ...lines].join("\n") });

    // Lewis & Short files iam under jam; the ladder and the icon map write i, as the app does.
    const fold = (word) => word.toLowerCase().replace(/j/g, "i");
    // The same word can be filed under a numbered key (acer1, acer2): show each candidate's gloss.
    const homographs = groupBy(
      [...d.entries.keys()].map((key) => ({ key, lemma: fold(key.replace(/\d+$/, "")) })),
      "lemma",
    );
    const glosses = (word) =>
      (homographs.get(fold(word)) ?? []).map(({ key }) => `${key}: ${clip(d.gloss(key), 80)}`).join("; ") ||
      "not a headword";

    ladder.units.forEach((unit, index) => {
      const { words, ...rest } = unit;
      add(`ladder:${String(index + 1).padStart(2, "0")}`, [
        ...Object.entries(rest).map(([name, value]) => `${name}: ${[value].flat().join("; ")}`),
        "words:",
        ...words.map((word) => {
          const chosen = cards.entries[word];
          return `- ${word}: ${chosen ? `${chosen} = ${cards.glosses[chosen] ?? d.gloss(chosen)}` : glosses(word)}`;
        }),
      ]);
    });
    const cardKeys = new Set([
      ...Object.values(cards.entries),
      ...Object.keys(cards.glosses),
      ...Object.keys(cards.cards),
    ]);
    for (const key of cardKeys) {
      const words = Object.keys(cards.entries).filter((word) => cards.entries[word] === key);
      add(`flashcard:${key}`, [
        ...(words.length ? [`ladder word: ${words.join(", ")}`] : []),
        ...(cards.glosses[key] ? [`gloss: ${cards.glosses[key]}`] : []),
        ...(cards.cards[key] ? [`card: ${JSON.stringify(cards.cards[key])}`] : []),
        `dictionary: ${d.heading(key).slice(3)}`,
        `curated: ${(d.definitions.get(key) ?? []).map((row) => row.definition).join("; ") || "none"}`,
        `article opening: ${d.opening(key, 200)}`,
      ]);
    }
    const bySlug = new Map();
    const file = (slug, line) => bySlug.set(slug, [...(bySlug.get(slug) ?? []), line]);
    for (const [word, slug] of Object.entries(icons.byLemma)) file(slug, `- lemma ${word} (${glosses(word)})`);
    // The icon map's entry keys are all lower case, some with j and some with i. An exact match wins.
    const keys = [...d.entries.keys()];
    const exact = new Map([...keys.map((key) => [fold(key), key]), ...keys.map((key) => [key.toLowerCase(), key])]);
    for (const [key, slug] of Object.entries(icons.byEntryKey))
      file(slug, `- entry ${key} (${exact.has(key) ? clip(d.gloss(exact.get(key)), 80) : "not an entry key"})`);
    for (const slug of new Set([...bySlug.keys(), ...Object.keys(icons.slugKeywords)])) {
      const keywords = icons.slugKeywords[slug];
      add(`icon:${slug}`, [...(keywords ? [`keywords: ${keywords.join(", ")}`] : []), ...(bySlug.get(slug) ?? [])]);
    }
    return records;
  },

  curated(db) {
    const d = dictionary(db);
    const examples = groupBy(
      d.all(
        "SELECT entry_key, rank, latin, english FROM curated_definition_examples ORDER BY entry_key, rank, position",
      ),
      "entry_key",
    );
    const sentences = new Map(d.all("SELECT * FROM curated_sentences").map((row) => [row.entry_key, row]));
    return [...d.definitions].map(([key, rows]) => {
      const lines = rows.flatMap(({ rank, definition }) => [
        `${rank}. ${oneLine(definition)}`,
        ...(examples.get(key) ?? [])
          .filter((e) => e.rank === rank)
          .map((e) => `   example: ${oneLine(e.latin)} = ${oneLine(e.english) || "(no translation)"}`),
      ]);
      const s = sentences.get(key);
      if (s) lines.push(`sentence: ${oneLine(s.latin)} = ${oneLine(s.english)}`);
      return { key, text: [d.heading(key), ...lines, `article opening: ${d.opening(key, 600)}`].join("\n") };
    });
  },

  ls(db) {
    const d = dictionary(db);
    return [...d.entries.values()].map((e) => {
      const lines = [];
      if (e.header) lines.push(`header: ${oneLine(e.header)}`);
      if (e.main_notes) lines.push(`main_notes: ${oneLine(e.main_notes)}`);
      for (const s of d.senses.get(e.entry_key) ?? []) lines.push(`${s.path}: ${oneLine(s.sense_text)}`);
      return { key: e.entry_key, text: [d.heading(e.entry_key), ...lines].join("\n") };
    });
  },
};

export function recordsOf(scope, db) {
  if (!Object.hasOwn(SCOPES, scope))
    throw new Error(`Unknown scope "${scope}". Use one of: ${Object.keys(SCOPES).join(", ")}`);
  return SCOPES[scope](db).sort(byKey);
}

// ---------------------------------------------------------------- progress
//
// For each scope, `remaining` lists the ranges of keys not read yet in this pass, each one
// { after, through }: keys above `after`, up to and including `through` (null: to the end).
// Reading a batch takes its range out, so a failed batch simply stays in the list.

const WHOLE = { after: "", through: null };
const within = (key, range) => key > range.after && (range.through === null || key <= range.through);

export function remainingOf(progress, scope) {
  const saved = progress[scope]?.remaining;
  return saved?.length ? saved : [WHOLE];
}

/** `ranges` without the keys in `cut`. */
export function subtract(ranges, cut) {
  const least = (a, b) => (a === null ? b : b === null ? a : a < b ? a : b);
  return ranges.flatMap((range) => {
    const before = { after: range.after, through: least(range.through, cut.after) };
    const rest =
      cut.through === null
        ? null
        : { after: cut.through > range.after ? cut.through : range.after, through: range.through };
    return [before, rest].filter((r) => r && (r.through === null || r.through > r.after));
  });
}

/** Marks batches as read; starts a new pass once nothing is left. */
export function markDone(progress, scope, batches) {
  let remaining = remainingOf(progress, scope);
  for (const batch of batches) remaining = subtract(remaining, batch);
  const passes = (progress[scope]?.passes ?? 0) + (remaining.length ? 0 : 1);
  return { ...progress, [scope]: { passes, remaining } };
}

// ---------------------------------------------------------------- batches and pages

/** Cuts the records of each range into batches: { after, through, records }. */
export function cutBatches(records, ranges, limit) {
  const batches = [];
  for (const range of ranges) {
    const queue = records.filter((record) => within(record.key, range));
    let after = range.after;
    let at = 0;
    while (at < queue.length && batches.length < limit) {
      const taken = [];
      let chars = 0;
      while (at < queue.length && taken.length < BATCH_ENTRIES) {
        const size = queue[at].text.length + 2;
        if (taken.length && chars + size > BATCH_CHARS) break;
        chars += size;
        taken.push(queue[at++]);
      }
      const through = at === queue.length ? range.through : taken.at(-1).key;
      batches.push({ after, through, records: taken });
      after = through;
    }
  }
  return batches;
}

/** Breaks a line at spaces so that no piece is longer than LINE_CHARS. */
function wrap(line) {
  const pieces = [];
  let rest = line;
  while (rest.length > LINE_CHARS) {
    const space = rest.lastIndexOf(" ", LINE_CHARS);
    const cut = space > 0 ? space : LINE_CHARS;
    pieces.push(rest.slice(0, cut));
    rest = rest.slice(space > 0 ? cut + 1 : cut);
  }
  return [...pieces, rest];
}

/** The records as pages of at most PAGE_CHARS; an article longer than a page runs over. */
export function pagesOf(records) {
  const pages = [];
  let page = "";
  const flush = () => {
    if (page) pages.push(page);
    page = "";
  };
  for (const { key, text } of records) {
    const lines = text.split("\n").flatMap(wrap);
    const size = lines.reduce((sum, line) => sum + line.length + 1, 1);
    if (page.length + size > PAGE_CHARS) flush();
    for (const line of lines) {
      if (page.length + line.length + 2 > PAGE_CHARS) {
        flush();
        page = `## ${key} (continued)\n`;
      }
      page += `${line}\n`;
    }
    page += "\n";
  }
  flush();
  return pages;
}

// ---------------------------------------------------------------- commands

function batchLimit(value) {
  const limit = Number(value ?? MAX_BATCHES);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_BATCHES) {
    throw new Error(`--batches must be a whole number from 1 to ${MAX_BATCHES}. For more, run /praetor again.`);
  }
  return limit;
}

function next(scope, options, db, progress) {
  const limit = batchLimit(options.batches);
  let records = recordsOf(scope, db);
  let ranges = remainingOf(progress, scope);
  if (options.keys) {
    const wanted = new Set(options.keys.split(",").map((key) => key.trim()));
    records = records.filter((record) => wanted.has(record.key));
    const found = new Set(records.map((record) => record.key));
    const missing = [...wanted].filter((key) => !found.has(key));
    if (missing.length) throw new Error(`Not in ${scope}: ${missing.join(", ")}`);
    ranges = [WHOLE];
  } else if (options.from) {
    const before = records.filter((record) => record.key < options.from).at(-1);
    ranges = [{ after: before?.key ?? "", through: null }];
  }
  const batches = cutBatches(records, ranges, limit);
  if (!batches.length) throw new Error(`Nothing to read in ${scope}.`);

  if (options.out) mkdirSync(options.out, { recursive: true });
  const folder = mkdtempSync(join(options.out ? resolve(options.out) : tmpdir(), `praetor-${scope}-`));
  console.log(`run: ${folder}`);
  batches.forEach((batch, index) => {
    const pages = pagesOf(batch.records);
    console.log(
      `\nbatch ${index + 1}: ${batch.records.length} entries, ${batch.records[0].key} to ${batch.records.at(-1).key}`,
    );
    pages.forEach((page, n) => {
      const path = join(folder, `batch-${index + 1}-page-${n + 1}.txt`);
      writeFileSync(path, page);
      console.log(`  ${path}`);
    });
  });
  const saved = batches.map(({ after, through, records: read }) => ({ after, through, entries: read.length }));
  writeFileSync(join(folder, "run.json"), JSON.stringify({ scope, named: Boolean(options.keys), batches: saved }));
}

function done(folder, numbers, progress, progressFile) {
  const run = readJson(join(folder, "run.json"));
  const batches = numbers.map((number) => {
    const batch = /^\d+$/.test(number) && run.batches[Number(number) - 1];
    if (!batch) throw new Error(`No batch ${number} in this run (it has ${run.batches.length}).`);
    return batch;
  });
  if (!batches.length) throw new Error("Name the batches that were read, such as: done <run folder> 1 2 3");
  if (run.named) {
    console.log("Named entries (--keys) do not count towards a scope's progress. Nothing to record.");
    return;
  }
  const updated = markDone(progress, run.scope, batches);
  writeFileSync(progressFile, `${JSON.stringify(updated, null, 2)}\n`);
  console.log(`Recorded ${batches.length} of ${run.batches.length} batches of ${run.scope}.`);
}

function show(scope, keys, options, db) {
  if (!keys.length) throw new Error("Name at least one entry key.");
  const records = new Map(recordsOf(scope, db).map((record) => [record.key, record.text]));
  const max = Number(options["max-chars"] ?? 4000);
  for (const key of keys) {
    const text = records.get(key);
    if (text === undefined) {
      console.log(`## ${key}: not in ${scope}\n`);
    } else if (options.find) {
      const at = oneLine(text).indexOf(oneLine(options.find));
      if (at < 0) console.log(`## ${key}: quote not found\n`);
      else
        console.log(`## ${key}\n...${oneLine(text).slice(Math.max(0, at - 300), at + options.find.length + 300)}...\n`);
    } else {
      const cut = text.length > max ? `\n[${text.length - max} more characters: use --find or --max-chars]` : "";
      console.log(`${text.slice(0, max)}${cut}\n`);
    }
  }
}

function status(db, progress) {
  for (const scope of Object.keys(SCOPES)) {
    const records = recordsOf(scope, db);
    const ranges = remainingOf(progress, scope);
    const passes = progress[scope]?.passes ?? 0;
    const left = records.filter((record) => ranges.some((range) => within(record.key, range)));
    console.log(
      `${scope}: ${records.length - left.length} of ${records.length} read in this pass, ${passes} full passes. ` +
        `Next: /praetor ${scope} (or, without the bookmark, --from=${JSON.stringify(left[0]?.key ?? "")})`,
    );
  }
}

function main() {
  const { values: options, positionals } = parseArgs({
    allowPositionals: true,
    options: Object.fromEntries(
      ["batches", "from", "keys", "out", "find", "max-chars", "db", "progress"].map((name) => [
        name,
        { type: "string" },
      ]),
    ),
  });
  const [command, ...rest] = positionals;
  const progressFile = options.progress ?? fileOf("progress.json");
  const progress = existsSync(progressFile) ? readJson(progressFile) : {};
  if (command === "done") return done(rest[0] ?? "", rest.slice(1), progress, progressFile);
  if (!["next", "show", "status"].includes(command)) throw new Error("Commands: next, done, show, status");

  const db = new DatabaseSync(options.db ?? ensureDatabase(), { readOnly: true });
  if (command === "next") next(rest[0], options, db, progress);
  else if (command === "show") show(rest[0], rest.slice(1), options, db);
  else status(db, progress);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
