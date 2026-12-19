// Reclassify nouns the Lewis & Short converter filed under another part of speech.
//
// The converter took the part of speech from labels found anywhere in an entry
// ("adj.", "adv.", "P. a.", "Subst."), so a noun whose article mentions a derived
// adjective came out as "adjective", "adj.adj.adj.adj." (Roma), "adverb"
// (furtum), or "P. a." (consultum). For those rows it never parsed the header:
// title_orthography, title_genitive, gender, and declension stayed empty while
// main_notes kept the raw header ("dŏmĭnus, i, m. Sanscr. damanas ..."). Real
// adjectives have "a, um" / "e" headers; nouns have "<lemma>, <genitive>, m./f./n.".
// The repair therefore looks at every row without a headword, whatever its
// current label, and reclassifies the ones whose header is a noun header.
//
// Two header layouts are repaired:
//   1. The whole header is in main_notes:        "Thyestes, ae, m., = Θυέστης"
//   2. A long parenthetical split the header and the gender marker landed in
//      the first sense (puer, rex, res, Venus): main_notes "rex, rēgis (Gen. plur
//      regerum, ...", first sense "... P.), m. rego, a ruler".
//
// Fields are written the way correctly imported nouns carry them: lemma and
// genitive split out, gender as M/F/N/Comm, declension from the genitive ending
// where it is unambiguous, and main_notes reduced to what follows the header.
// raw_json is left as the import record.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0002-noun-headers.mjs            # report only
//   node apps/api/db-fixes/0002-noun-headers.mjs --apply    # write to lewis_short.db

import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const apply = process.argv.includes("--apply");
const verbose = process.argv.includes("--verbose");
// --db <path> targets a copy instead (run-all.mjs uses it).
const dbArg = process.argv.indexOf("--db");
const databaseFile = dbArg > 0 ? process.argv[dbArg + 1] : fileURLToPath(new URL("../lewis_short.db", import.meta.url));
const db = new DatabaseSync(databaseFile, { readOnly: !apply });

const WORD = String.raw`[\p{L}\p{M}][\p{L}\p{M}\-‡_]*`;
const PAREN = String.raw`(?:\s*\((?:[^()]|\([^()]*\))*\))*`;
const LEMMA = String.raw`(${WORD})${PAREN}(?:,?\s+(?:or|and)\s+-?${WORD}${PAREN})*`;
// Lewis & Short writes the genitive as a lowercase ending ("ae", "ōnis"), so a
// capitalised word in that slot is another lemma, not a genitive. Connectives
// and case labels are excluded so "nubilo, and n. nubilum" (a verb) and
// "eadem, abl. f." (an adverb) are not read as nouns.
const NOT_GENITIVE = String.raw`(?!(?:and|or|also|v|sc|cf|id|abl|acc|gen|dat|nom|voc|plur|sing|adv|adj|prep|conj|interj|pron|num|subst)(?:[.,\s]|$))`;
const GENITIVE = String.raw`(?:indecl\.|${NOT_GENITIVE}\p{Ll}[\p{L}\p{M}\-]*)${PAREN}(?:\s+(?:or|and)\s+(?:indecl\.|${WORD}))?`;
const ALTERNATE = String.raw`(?:,\s*(?:and|or)\s+-?${WORD}${PAREN},\s*${GENITIVE}${PAREN})*`;
// The converter stripped square brackets, so the marker is often glued to the
// etymology that followed it: "Căto, ōnis, m.1. catus", "Faunus, i, m.faveo".
// Nothing but a gender marker can sit in this slot, so no lookahead is needed.
const GENDER = String.raw`((?:m|f|n|comm|c)\.(?:\s*(?:\((?:m|f|n)\.\)|(?:and|or)\s+(?:m|f|n)\.))?)`;
const AFTER = String.raw`(?=[\s,;:.\[(=]|$)`;

const HEADER = new RegExp(String.raw`^${LEMMA}[,.]\s*(${GENITIVE})${PAREN}${ALTERNATE}(?:[,.]\s*|\s+)${GENDER}`, "u");
const SPLIT_HEADER = new RegExp(String.raw`^${LEMMA},\s*(${GENITIVE})\s*\(`, "u");
const SPLIT_SENSE = new RegExp(String.raw`^((?:[^()]|\([^()]*\))*\))[,.]?\s*${GENDER}`, "u");
const ADJECTIVE = new RegExp(
  String.raw`^${WORD}${PAREN}(?:\s+(?:or|and)\s+-?${WORD}${PAREN})?,\s*(?:a,?\s*um|e|is,\s*e|us,\s*a,\s*um|ĕra,\s*ĕrum|ra,\s*rum|ĭcis|ācis|ntis|tis|is|on|um|ae,\s*a)${AFTER}`,
  "u",
);

const rows = db
  .prepare(
    `
    SELECT e.entry_key, e.part_of_speech, e.main_notes,
           (SELECT s.sense_text FROM senses s WHERE s.entry_key = e.entry_key ORDER BY s.sort_key LIMIT 1) AS first_sense
    FROM entries e
    WHERE (e.title_orthography IS NULL OR trim(e.title_orthography) = '')
      AND (e.part_of_speech IS NULL OR e.part_of_speech <> 'noun')
    ORDER BY e.entry_key
  `,
  )
  .all();

const repairs = [];
const unmatchedWithGender = [];
const other = [];
let adjectives = 0;

for (const row of rows) {
  const notes = (row.main_notes ?? "").trim();
  if (ADJECTIVE.test(notes)) {
    adjectives += 1;
    continue;
  }

  const whole = HEADER.exec(notes);
  if (whole) {
    const genitive = stripParens(whole[2]);
    repairs.push({
      key: row.entry_key,
      previous: familyOf(row.part_of_speech),
      layout: "header",
      orthography: whole[1],
      genitive,
      gender: genderCode(whole[3]),
      declension: declensionFor(whole[1], genitive),
      mainNotes: trailing(notes.slice(whole[0].length)),
    });
    continue;
  }

  const split = SPLIT_HEADER.exec(notes);
  const sense = split && row.first_sense ? SPLIT_SENSE.exec(row.first_sense.trim()) : null;
  if (split && sense && unclosed(notes)) {
    const genitive = stripParens(split[2]);
    repairs.push({
      key: row.entry_key,
      previous: familyOf(row.part_of_speech),
      layout: "split",
      orthography: split[1],
      genitive,
      gender: genderCode(sense[2]),
      declension: declensionFor(split[1], genitive),
      mainNotes: notes.slice(split[0].length - 1).trim(),
    });
    continue;
  }

  const head = notes.slice(0, 80);
  if (/\b(?:m|f|n|comm)\.(?:[\s,;=]|$)/u.test(head) && !/\bv\.\s*(?:n|a|dep|freq|inch|impers)\./u.test(head)) {
    unmatchedWithGender.push(row);
  } else {
    other.push(row);
  }
}

function familyOf(partOfSpeech) {
  const label = partOfSpeech?.trim() ?? "";
  if (!label) return "(empty)";
  if (label === "adjective") return "adjective";
  if (/^adj/i.test(label)) return "adj.* labels";
  if (/^(?:v\.|P\. a\.|verb)/.test(label)) return "verb/participle labels";
  return label;
}

function stripParens(text) {
  return text
    .replace(/\s*\((?:[^()]|\([^()]*\))*\)/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function genderCode(marker) {
  const lower = marker.toLowerCase().replace(/\s+/g, " ");
  if (lower.startsWith("comm") || lower.startsWith("c.")) return "Comm";
  if (/^(m\.\s*(?:and|or)\s+f\.|f\.\s*(?:and|or)\s+m\.|m\.\s*\(f\.\)|f\.\s*\(m\.\))/.test(lower)) return "Comm";
  return lower[0].toUpperCase();
}

// Only the unambiguous textbook endings; Greek names (Hērō, ūs; Atreus, ĕi)
// are left null rather than filed as fourth or fifth declension.
function declensionFor(orthography, genitive) {
  const lemma = fold(orthography);
  const folded = fold(genitive.split(/\s+(?:or|and)\s+/)[0] ?? "");
  if (folded === "indecl.") return null;
  if (folded === "ae") return 1;
  if (folded === "i" || folded === "ii") return 2;
  if (/^[a-z]*[^e]i$/.test(folded) && /[ei]r$/.test(lemma)) return 2;
  if (folded.endsWith("is") && folded.length > 2) return 3;
  if (folded === "us" && /us?$/.test(lemma)) return 4;
  if (folded.endsWith("ei") && lemma.endsWith("es")) return 5;
  return null;
}

function fold(text) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function trailing(rest) {
  return rest
    .replace(/^[\s,;:]+/, "")
    .replace(/^=\s*/, "")
    .replace(/[\[\]]/g, "")
    .trim();
}

function unclosed(text) {
  let depth = 0;
  for (const ch of text) {
    if (ch === "(") depth += 1;
    else if (ch === ")") depth -= 1;
  }
  return depth > 0;
}

console.log(`non-noun rows without a headword:         ${rows.length}`);
console.log(`  recognised adjective headers:            ${adjectives}`);
console.log(`  nouns, header in main_notes:             ${repairs.filter((r) => r.layout === "header").length}`);
console.log(`  nouns, header split across first sense:  ${repairs.filter((r) => r.layout === "split").length}`);
console.log(`  unmatched but a gender marker appears:   ${unmatchedWithGender.length}`);
console.log(
  `  other (left as they are):                ${rows.length - adjectives - repairs.length - unmatchedWithGender.length}`,
);

const byGender = {};
const byDeclension = {};
const byPrevious = {};
for (const r of repairs) {
  byGender[r.gender] = (byGender[r.gender] ?? 0) + 1;
  byDeclension[r.declension ?? "null"] = (byDeclension[r.declension ?? "null"] ?? 0) + 1;
  byPrevious[r.previous] = (byPrevious[r.previous] ?? 0) + 1;
}
console.log("  gender:", byGender);
console.log("  declension:", byDeclension);
console.log("  previous part of speech:", byPrevious);

if (verbose) {
  console.log("\n--- repairs");
  for (const r of repairs) {
    console.log(
      `${r.key} | ${r.orthography} | ${r.genitive} | ${r.gender} | ${r.declension ?? "-"} | ${r.layout} | ${r.mainNotes.slice(0, 50)}`,
    );
  }
  console.log("\n--- unmatched with a gender marker");
  for (const row of unmatchedWithGender) console.log(`${row.entry_key} || ${(row.main_notes ?? "").slice(0, 100)}`);
  console.log("\n--- other, left as they are");
  for (const row of other) console.log(`${row.entry_key} || ${(row.main_notes ?? "").slice(0, 100)}`);
}

if (!apply) {
  console.log("\nDry run. Pass --apply to write these rows.");
  process.exit(0);
}

const update = db.prepare(`
  UPDATE entries
  SET part_of_speech = 'noun',
      title_orthography = ?,
      title_genitive = ?,
      gender = ?,
      declension = ?,
      main_notes = ?
  WHERE entry_key = ?
    AND (title_orthography IS NULL OR trim(title_orthography) = '')
`);

db.exec("BEGIN");
let changed = 0;
for (const r of repairs) {
  changed += Number(update.run(r.orthography, r.genitive, r.gender, r.declension, r.mainNotes, r.key).changes);
}
db.exec("COMMIT");
console.log(`\nUpdated ${changed} entries.`);
