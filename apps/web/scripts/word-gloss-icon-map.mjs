#!/usr/bin/env node
/**
 * Validate `src/word-gloss-icon-map.json` against Lewis & Short and future-assets.
 * Suggest new `byLemma` rows from rank-1 curated glosses when an SVG basename is English.
 *
 * Usage:
 *   node apps/web/scripts/word-gloss-icon-map.mjs           # validate
 *   node apps/web/scripts/word-gloss-icon-map.mjs --suggest # print suggestions
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const here = dirname(fileURLToPath(import.meta.url));
const webRoot = join(here, "..");
const repoRoot = join(webRoot, "..", "..");
const dbPath = join(repoRoot, "apps", "api", "lewis_short.db");
const mapPath = join(webRoot, "src", "word-gloss-icon-map.json");
const assetsDir = join(webRoot, "future-assets");

const suggest = process.argv.includes("--suggest");

function foldLatin(value) {
  return value
    .normalize("NFKD")
    .replace(/[\uFEFF\u00AD\u200B-\u200D\u2060\u2061-\u2064]/gu, "")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/æ/g, "ae")
    .replace(/œ/g, "oe")
    .replace(/j/g, "i");
}

function lemmaFromKey(key) {
  return foldLatin(key).replace(/[0-9]+$/, "").replace(/-/g, "");
}

function sql(query) {
  return execFileSync("sqlite3", [dbPath, query], { encoding: "utf8" }).trim();
}

function listSvgSlugs(dir, prefix = "") {
  /** @type {string[]} */
  const slugs = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      slugs.push(...listSvgSlugs(full, prefix ? `${prefix}/${name}` : name));
    } else if (name.endsWith(".svg")) {
      const base = name.replace(/\.svg$/, "");
      slugs.push(prefix ? `${prefix}/${base}` : base);
    }
  }
  return slugs;
}

const svgSlugs = listSvgSlugs(assetsDir);

const map = JSON.parse(readFileSync(mapPath, "utf8"));
const errors = [];

for (const [key, slug] of Object.entries(map.byEntryKey ?? {})) {
  if (!svgSlugs.includes(slug)) {
    errors.push(`byEntryKey.${key} → missing SVG ${slug}.svg`);
  }
  // The app folds entry keys to lowercase before looking them up, so the map's
  // "brutus2" matches the dictionary's capitalized "Brutus2" (the name Brutus).
  const dbKey = key === "brutus2" ? "Brutus2" : key;
  const rows = sql(
    `SELECT COUNT(*) FROM entries WHERE entry_key = '${dbKey.replace(/'/g, "''")}';`,
  );
  if (rows === "0") errors.push(`byEntryKey.${key} is not a dictionary entry_key`);
}

for (const [lemma, slug] of Object.entries(map.byLemma ?? {})) {
  if (!svgSlugs.includes(slug)) {
    errors.push(`byLemma.${lemma} → missing SVG ${slug}.svg`);
  }
}

for (const [slug, keywords] of Object.entries(map.slugKeywords ?? {})) {
  if (!svgSlugs.includes(slug)) {
    errors.push(`slugKeywords.${slug} → missing SVG ${slug}.svg`);
  }
  if (!Array.isArray(keywords) || keywords.length === 0) {
    errors.push(`slugKeywords.${slug} must be a non-empty string array`);
  }
}

const mappedSlugs = new Set([
  ...Object.values(map.byLemma ?? {}),
  ...Object.values(map.byEntryKey ?? {}),
  ...Object.keys(map.slugKeywords ?? {}),
  ...svgSlugs.filter((s) => {
    const lemma = foldLatin(s).replace(/-/g, "");
    return sql(
      `SELECT COUNT(*) FROM entries WHERE lower(replace(entry_key, '-', '')) GLOB '${lemma.replace(/'/g, "''")}*' AND entry_type='main' LIMIT 1;`,
    ) !== "0";
  }),
]);

const unmappedSvgs = svgSlugs.filter((s) => !mappedSlugs.has(s));
if (unmappedSvgs.length && !suggest) {
  console.log("SVGs with no resolved dictionary entry yet (informational):");
  for (const s of unmappedSvgs.sort()) console.log(`  ${s}.svg`);
  console.log("");
}

function glossKeywordHit(def, keyword) {
  const kw = keyword.toLowerCase().trim();
  const norm = def.toLowerCase().replace(/[^a-z0-9\s-]/g, " ");
  if (kw.includes(" ")) return norm.includes(kw) ? kw.length : 0;
  const tokens = norm.split(/\s+/).filter(Boolean);
  for (const token of tokens) {
    if (token === kw) return kw.length + 2;
    if (token.startsWith(kw) && kw.length >= 4) return kw.length;
    if (kw.startsWith(token) && token.length >= 4) return token.length;
  }
  return 0;
}

if (suggest) {
  const glossRows = sql(
    `SELECT e.entry_key, c.definition FROM curated_definitions c
     JOIN entries e ON e.entry_key = c.entry_key
     WHERE c.rank = 1 AND e.entry_type = 'main';`,
  );
  const byLemma = new Map();
  for (const line of glossRows.split("\n")) {
    if (!line) continue;
    const pipe = line.indexOf("|");
    if (pipe < 0) continue;
    const entryKey = line.slice(0, pipe);
    const def = line.slice(pipe + 1).toLowerCase();
    const lemma = lemmaFromKey(entryKey);
    if (!byLemma.has(lemma)) byLemma.set(lemma, { entryKey, def });
  }

  console.log("Suggested byLemma additions (rank-1 gloss vs SVG basename tokens):");
  for (const slug of svgSlugs.sort()) {
    if (lemmaFromKey(slug) === slug && svgSlugs.includes(slug)) continue;
    const tokens = slug.split("-").filter(Boolean);
    for (const [lemma, { entryKey, def }] of byLemma) {
      if (map.byLemma?.[lemma] || map.byEntryKey?.[foldLatin(entryKey)]) continue;
      const hit = tokens.some(
        (t) => def.includes(t) || def.split(/[^a-z]+/).includes(t),
      );
      if (hit) {
        console.log(`  "${lemma}": "${slug}",  // ${entryKey}: ${def}`);
        break;
      }
    }
  }

  console.log("");
  console.log("Suggested byLemma additions (rank-1 gloss vs slugKeywords):");
  const keywordSlugs = Object.entries(map.slugKeywords ?? {}).sort(([a], [b]) =>
    a.localeCompare(b),
  );
  for (const [slug, keywords] of keywordSlugs) {
    for (const [lemma, { entryKey, def }] of byLemma) {
      if (map.byLemma?.[lemma] || map.byEntryKey?.[foldLatin(entryKey)]) continue;
      const score = Math.max(
        ...keywords.map((kw) => glossKeywordHit(def, kw)),
        0,
      );
      if (score > 0) {
        console.log(`  "${lemma}": "${slug}",  // ${entryKey}: ${def}`);
      }
    }
  }
}

if (errors.length) {
  console.error("word-gloss-icon-map validation failed:");
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log("word-gloss-icon-map: OK");
