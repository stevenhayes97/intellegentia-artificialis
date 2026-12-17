#!/usr/bin/env node
/**
 * Validate `src/word-gloss-icon-map.json` against Lewis & Short and future-assets.
 * Suggest new `byLemma` rows from rank-1 curated glosses when an SVG basename is English.
 *
 * Usage (from the repo root):
 *   npm run icons:map           # validate
 *   npm run icons:map:suggest   # print suggestions
 *
 * It imports src/latin-key.ts, so run it directly with
 * `node --experimental-strip-types apps/web/scripts/word-gloss-icon-map.mjs`.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
// The app's own key folding, so this check matches keys exactly as word pages do.
import { foldLatin, iconLemmaFromKey, lemmaFromKey } from "../src/latin-key.ts";

const here = dirname(fileURLToPath(import.meta.url));
const webRoot = join(here, "..");
const repoRoot = join(webRoot, "..", "..");
const dbPath = join(repoRoot, "apps", "api", "lewis_short.db");
const mapPath = join(webRoot, "src", "word-gloss-icon-map.json");
const assetsDir = join(webRoot, "future-assets");

const suggest = process.argv.includes("--suggest");

const db = new DatabaseSync(dbPath, { readOnly: true });
const entries = db.prepare("SELECT entry_key, entry_type FROM entries").all();

/**
 * Every form under which `svgSlugForWordKey` (src/word-gloss-icon-resolve.ts) can find
 * an entry in `byEntryKey`: the folded key (`Brutus2` → `brutus2`) or the icon lemma.
 */
const lookupKeys = new Set();
for (const { entry_key: key } of entries) {
  lookupKeys.add(foldLatin(key));
  lookupKeys.add(iconLemmaFromKey(key));
}

/** Main headwords, lowercased without hyphens, for the "has a dictionary entry" note. */
const mainKeys = entries
  .filter((row) => row.entry_type === "main")
  .map((row) => row.entry_key.toLowerCase().replace(/-/g, ""));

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
  if (!lookupKeys.has(key)) errors.push(`byEntryKey.${key} matches no dictionary entry_key`);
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

for (const token of map.noPrefixGlossTokens ?? []) {
  if (typeof token !== "string" || !/^[a-z0-9-]+$/.test(token)) {
    errors.push(`noPrefixGlossTokens entry ${JSON.stringify(token)} must be one lowercase gloss word`);
  }
}

const mappedSlugs = new Set([
  ...Object.values(map.byLemma ?? {}),
  ...Object.values(map.byEntryKey ?? {}),
  ...Object.keys(map.slugKeywords ?? {}),
  ...svgSlugs.filter((s) => {
    // Match on the file name alone (`pantheon/mars` resolves for the headword `Mars`), keeping J
    // as the resolver and `mainKeys` do (`janus`, not `ianus`).
    const lemma = iconLemmaFromKey(s.replace(/^.*\//, ""));
    return mainKeys.some((key) => key.startsWith(lemma));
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
  }
  return 0;
}

if (suggest) {
  const glossRows = db
    .prepare(
      `SELECT e.entry_key, c.definition FROM curated_definitions c
       JOIN entries e ON e.entry_key = c.entry_key
       WHERE c.rank = 1 AND e.entry_type = 'main'`,
    )
    .all();
  const byLemma = new Map();
  for (const { entry_key: entryKey, definition } of glossRows) {
    const def = definition.toLowerCase();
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
