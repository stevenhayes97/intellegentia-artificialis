// Fill headword, endings, and declension for adjectives.
//
// The Lewis & Short converter parsed the header only for rows it labelled
// "noun". Every adjective kept its header unparsed at the start of main_notes
// ("bŏnus (old form dŭonus, …), a, um, for duonus …", "brĕvis, e, adj. …",
// "fēlix, īcis (abl. felici, …)") and had title_orthography, title_genitive,
// and declension all NULL, so no adjective had a declension.
//
// This reads the header back out of main_notes for every row whose label
// mentions an adjective ("adjective", "adj.adv.", "adj.Subst.", and also
// "adv.adj.adv." on magnus), and writes:
//
//   title_orthography  the lemma as printed ("bŏnus", "ab-normis", "ācer")
//   title_genitive     the endings after the lemma, as Lewis & Short prints
//                      them: "a, um", "ĕra, ĕrum", "cris, cre", "e", or the
//                      genitive of a one-ending adjective ("īcis", "ntis")
//   declension         1 for first/second-declension adjectives (-us, -a, -um;
//                      -er, -(e)ra, -(e)rum; plural -i, -ae, -a), 3 for third
//                      (-is, -e; ācer, ācris, ācre; fēlix, fēlīcis).
//                      The web app shows 1 on an adjective as "I/II".
//   part_of_speech     'adjective', so classifyPart() sees magnus
//                      ("adv.adj.adv.") as an adjective. Labels that already
//                      start with "adj" are left alone.
//   main_notes         what follows the header (as in 0002 for nouns)
//
// Gender stays NULL: an adjective takes every gender. Greek headers such as
// "ăcapnos, on" and anything that does not parse are reported and left as they
// are. raw_json is left as the import record.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0004-adjective-headers.mjs            # report only
//   node apps/api/db-fixes/0004-adjective-headers.mjs --verbose  # list every row
//   node apps/api/db-fixes/0004-adjective-headers.mjs --apply    # write to lewis_short.db

import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const apply = process.argv.includes("--apply");
const verbose = process.argv.includes("--verbose");
// --db <path> targets a copy instead (run-all.mjs uses it).
const dbArg = process.argv.indexOf("--db");
const databaseFile = dbArg > 0 ? process.argv[dbArg + 1] : fileURLToPath(new URL("../lewis_short.db", import.meta.url));
const db = new DatabaseSync(databaseFile, { readOnly: !apply });

// "_" shows up inside some headwords where the source had a length mark
// ("săcer, să_cra, să_crum"); it is dropped from the stored endings.
const WORD = String.raw`[\p{L}\p{M}][\p{L}\p{M}\-‡_]*`;
const PAREN = String.raw`(?:\s*\((?:[^()]|\([^()]*\))*\))*`;
const LEMMA = String.raw`(${WORD})${PAREN}(?:,?\s+(?:or|and)\s+-?${WORD}${PAREN})*`;
const ENDING = String.raw`-?[\p{Ll}\p{M}_]+`;
const AFTER = String.raw`(?=[\s,;:.\[(=]|$)`;
const HEAD = new RegExp(String.raw`^${LEMMA},\s*`, "u");
const ONE = new RegExp(String.raw`^(${ENDING})${PAREN}`, "u");
const NEXT = new RegExp(String.raw`^,\s*(${ENDING})${PAREN}${AFTER}`, "u");
// A gender marker after the genitive means a noun ("Acarnān, ānis, m.").
const GENDER_NEXT = /^[,.]?\s*(?:m|f|n|comm|c)\.(?=[\s,;:.(\[]|$|\p{L})/u;

/** Lemma, endings, declension, and how much of main_notes the header used. */
function parseHeader(notes) {
  const head = HEAD.exec(notes);
  if (!head) return { reason: "no header" };
  let used = head[0].length;
  const first = ONE.exec(notes.slice(used));
  if (!first) return { reason: "no ending after the lemma" };
  used += first[0].length;
  const e1 = clean(first[1]);
  if (!AFTER_RE.test(notes.slice(used))) return { reason: `ending "${e1}" runs on` };

  const second = NEXT.exec(notes.slice(used));
  if (second) {
    const e2 = clean(second[1]);
    const declension = classify(head[1], [e1, e2]);
    if (declension != null) {
      return { orthography: head[1], endings: `${e1}, ${e2}`, declension, used: used + second[0].length };
    }
  }
  if (GENDER_NEXT.test(notes.slice(used))) return { reason: `noun header ("${e1}" + gender)` };
  const declension = classify(head[1], [e1]);
  if (declension == null) return { reason: `endings "${e1}"` };
  return { orthography: head[1], endings: e1, declension, used };
}

const AFTER_RE = new RegExp(AFTER, "u");

function clean(ending) {
  return ending.replace(/_/g, "").trim();
}

const rows = db
  .prepare(
    `
    SELECT entry_key, part_of_speech, main_notes
    FROM entries
    WHERE (title_orthography IS NULL OR trim(title_orthography) = '')
      AND declension IS NULL
      AND part_of_speech IS NOT NULL
      AND lower(part_of_speech) LIKE '%adj%'
    ORDER BY entry_key
  `,
  )
  .all();

const repairs = [];
const skipped = [];

for (const row of rows) {
  const notes = (row.main_notes ?? "").trim();
  const parsed = parseHeader(notes);
  if (!parsed.orthography) {
    skipped.push({ row, reason: parsed.reason });
    continue;
  }
  const { orthography, endings, declension } = parsed;
  repairs.push({
    key: row.entry_key,
    previous: row.part_of_speech,
    partOfSpeech: /^adj/i.test(row.part_of_speech) ? row.part_of_speech : "adjective",
    orthography,
    endings,
    declension,
    mainNotes: trailing(notes.slice(parsed.used)),
  });
}

/**
 * 1 = first/second declension, 3 = third declension, null = leave alone.
 * Works on the endings with length marks removed.
 */
function classify(orthography, endings) {
  const lemma = fold(orthography);
  const parts = endings.map((p) => fold(p).replace(/^-/, ""));
  if (parts.length === 2) {
    const [f, n] = parts;
    // -us/-er, -a, -um (bonus; miser, ĕra, ĕrum; pulcher, chra, chrum)
    if (f.endsWith("a") && n.endsWith("um")) return 1;
    // plural-only -i, -ae, -a (pauci, ae, a)
    if (f.endsWith("ae") && n.endsWith("a") && lemma.endsWith("i")) return 1;
    // three-ending third declension (acer, cris, cre; celeber, bris, bre)
    if (f.endsWith("is") && n.endsWith("e") && lemma.endsWith("er")) return 3;
    return null;
  }
  const [only] = parts;
  // two-ending third declension (brevis, e; omnis, e)
  if (only === "e" && /is$/.test(lemma)) return 3;
  // one-ending third declension: the genitive (felix, icis; ingens, ntis; vetus, eris)
  // A bare "is" is a noun genitive (Hercules, is), not an adjective stem.
  if (only.length >= 3 && only.endsWith("is") && !/is$/.test(lemma)) return 3;
  return null;
}

function fold(text) {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function trailing(rest) {
  return rest
    .replace(/^[\s,;:]+/, "")
    .replace(/^adj\.\s*/, "")
    .replace(/^=\s*/, "")
    .trim();
}

const byDeclension = {};
const byEndings = {};
const relabelled = repairs.filter((r) => r.partOfSpeech !== r.previous);
for (const r of repairs) {
  byDeclension[r.declension] = (byDeclension[r.declension] ?? 0) + 1;
  const shape = r.declension === 3 && !r.endings.includes(",") && r.endings !== "e" ? "(genitive)" : fold(r.endings);
  byEndings[shape] = (byEndings[shape] ?? 0) + 1;
}
const topEndings = Object.entries(byEndings)
  .sort((a, b) => b[1] - a[1])
  .slice(0, 12);

console.log(`adjective rows without a headword:  ${rows.length}`);
console.log(`  repairable:                       ${repairs.length}`);
console.log(`    declension:                     ${JSON.stringify(byDeclension)}`);
console.log(
  `    relabelled to 'adjective':      ${relabelled.length} (${[...new Set(relabelled.map((r) => r.previous))].join(", ")})`,
);
console.log(`    most common endings:            ${topEndings.map(([e, n]) => `${e} ${n}`).join(" · ")}`);
console.log(`  left as they are:                 ${skipped.length}`);

for (const key of [
  "bonus",
  "magnus1",
  "acer2",
  "brevis",
  "felix1",
  "ingens",
  "miser",
  "sacer",
  "pulcher1",
  "omnis",
  "fortis",
]) {
  const r = repairs.find((x) => x.key === key);
  const s = skipped.find((x) => x.row.entry_key === key);
  console.log(
    `  ${key.padEnd(10)} ${r ? `${r.orthography}, ${r.endings} → ${r.declension}` : `skipped (${s?.reason ?? "already filled"})`}`,
  );
}

if (verbose) {
  console.log("\n--- repairs");
  for (const r of repairs)
    console.log(
      `${r.key} | ${r.orthography} | ${r.endings} | ${r.declension} | ${r.previous} → ${r.partOfSpeech} | ${r.mainNotes.slice(0, 40)}`,
    );
  console.log("\n--- left as they are");
  for (const { row, reason } of skipped)
    console.log(`${row.entry_key} | ${reason} | ${(row.main_notes ?? "").slice(0, 90)}`);
}

if (!apply) {
  console.log("\nDry run. Pass --apply to write these rows.");
  process.exit(0);
}

const update = db.prepare(`
  UPDATE entries
  SET part_of_speech = ?,
      title_orthography = ?,
      title_genitive = ?,
      declension = ?,
      main_notes = ?
  WHERE entry_key = ?
    AND (title_orthography IS NULL OR trim(title_orthography) = '')
    AND declension IS NULL
`);

db.exec("BEGIN");
let changed = 0;
for (const r of repairs) {
  changed += Number(update.run(r.partOfSpeech, r.orthography, r.endings, r.declension, r.mainNotes, r.key).changes);
}
db.exec("COMMIT");
console.log(`\nUpdated ${changed} entries.`);
