// Rejoin verb headers that the Lewis & Short converter cut at "no perf." / "no sup.".
//
// For verbs with no perfect or no supine, Lewis & Short writes "no perf." or
// "no sup." in the header. The converter cut the header after "no" and filed
// the rest as sense 1, capitalised:
//
//   cibo     main_notes "cĭbo, no"
//            sense 1    "Perf., ātum, 1, v. a., to give food to animals …"
//   clango   main_notes "clango, no"
//            sense 1    "Perf., ĕre, 3, kindred with crocio, …, to clang, to sound, resound …"
//   absisto  main_notes "ab-sisto, stĭti, no"
//            sense 1    "Sup., 3,  (like all the compounds …), to withdraw or depart from …"
//
// So the conjugation digit sits in a sense where parseVerbHeader() does not
// look, the word page has no conjugation table, and sense 1 opens with
// "Perf., ātum, 1" instead of a meaning. 306 rows have this shape, 157 of
// them curated learner verbs (cibo, clango, absisto, accido2, attollo, …).
//
// The repair moves "perf." / "sup." / "perf. nor sup." and the header items
// right after it (principal parts, infinitive, conjugation digit, verb labels,
// the ", ," the converter left where it dropped a label) back onto main_notes
// ("cĭbo, no perf., ātum, 1, v. a."), and keeps the rest as sense 1. If
// nothing would be left, sense 1 is deleted when the entry has later top-level
// senses and sense 1 has no children (later senses are renumbered, as 0022
// does); otherwise the row is left alone.
//
// Only rows whose main_notes still ends in "no" with sense 1 opening "Perf." or
// "Sup." are touched, so a second run changes nothing. raw_json is left as the
// import record.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0026-rejoin-no-perfect-headers.mjs            # report only
//   node apps/api/db-fixes/0026-rejoin-no-perfect-headers.mjs --verbose  # list every row
//   node apps/api/db-fixes/0026-rejoin-no-perfect-headers.mjs --apply    # write
//   ... --db <path>                                                      # target a copy

import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const verbose = args.includes("--verbose");
const dbArg = args.indexOf("--db");
const databaseFile =
  dbArg >= 0 ? resolve(args[dbArg + 1] ?? "") : fileURLToPath(new URL("../lewis_short.db", import.meta.url));
if (!existsSync(databaseFile)) {
  console.error(`database not found: ${databaseFile}`);
  process.exit(1);
}
const db = new DatabaseSync(databaseFile, { readOnly: !apply });

const fold = (text) => (text ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Header items that can follow "perf." (same list as 0022).
const LABELS = [
  /^[1-4](?=[\s,;:.]|$)/u,
  /^v\.\s*(?:a|n|dep|inch|freq|impers|desid|intens|defect)\.(?:\s*(?:freq|inch)\.)?(?:\s*(?:a|n)\.)?(?:\s*(?:and|or)\s*(?:a|n)\.)?/u,
  /^(?:and|or)\s+(?:a|n)\./u,
];
// A perfect, supine or perfect participle as Lewis & Short abbreviates it ("āvi", "ātum", "cultum", "fertus"),
// or a present infinitive ("āre", "ĕre"), optionally with "or <form>" and a short parenthesis.
const PRINCIPAL = /^[a-z]{0,8}(?:avi|ivi|evi|ui|si|xi|tum|sum|xum|tus|sus|xus)$/;
const INFINITIVE = /^(?:are|ere|ire|ari|eri|ferre|esse)$/;
const principalWord = (word) => {
  const bare = fold(word).replace(/[_-]/g, "");
  return PRINCIPAL.test(bare) || INFINITIVE.test(bare);
};
/** "ātum", "-lōtum", "sectum āre", "mixtum or mistum", "ātum (part. … larŭātus)". */
const principalItem = (chunk) => {
  const bare = chunk.replace(/\s*\([^()]*\)\s*$/, "").trim();
  return bare.split(/\s+(?:or\s+)?/).every(principalWord);
};

/** Length of the header items at the start of `rest` (which begins right after "Perf." / "Sup."). */
function headerTail(rest) {
  let used = 0;
  for (;;) {
    const sep = /^\s*,\s*/.exec(rest.slice(used));
    if (!sep) break;
    const start = used + sep[0].length;
    const text = rest.slice(start);
    if (/^,/.test(text)) {
      // ", ," left where the converter dropped a label.
      used = start;
      continue;
    }
    const chunk = /^[^,;:]*/.exec(text)[0];
    const trimmed = chunk.trim();
    let matched = null;
    for (const label of LABELS) {
      const m = label.exec(trimmed);
      if (m) {
        matched = m[0];
        break;
      }
    }
    if (matched) {
      const lead = chunk.length - chunk.trimStart().length;
      used = start + lead + matched.length;
      if (matched.length < trimmed.length) break;
      continue;
    }
    if (trimmed && principalItem(trimmed)) {
      used = start + chunk.length;
      continue;
    }
    // "īre (fut. esuribo, …": a principal part whose parenthesis runs past the next comma.
    const word = /^\s*([^\s(]+)\s+\(/.exec(chunk);
    if (word && principalWord(word[1])) used = start + word[0].replace(/\s*\($/, "").length;
    break;
  }
  return used;
}

const LEAD = /^(Perf\.\s+n?or\s+sup\.|Perf\.|Sup\.)/;

const rows = db
  .prepare(
    `
    SELECT e.entry_key, e.part_of_speech, e.main_notes,
           s.sense_id, s.sense_text,
           (SELECT COUNT(*) FROM senses c WHERE c.parent_sense_id = s.sense_id) AS children,
           (SELECT COUNT(*) FROM senses t WHERE t.entry_key = e.entry_key AND t.parent_sense_id IS NULL) AS top_level
    FROM entries e
    JOIN senses s ON s.entry_key = e.entry_key
     AND s.parent_sense_id IS NULL
     AND s.sort_key = (SELECT MIN(x.sort_key) FROM senses x WHERE x.entry_key = e.entry_key AND x.parent_sense_id IS NULL)
    WHERE (e.main_notes LIKE '%, no' OR e.main_notes LIKE '% no')
      AND (s.sense_text LIKE 'Perf.%' OR s.sense_text LIKE 'Sup.%')
    ORDER BY e.entry_key
  `,
  )
  .all();

const repairs = [];
let headerOnly = 0;
for (const row of rows) {
  const notes = (row.main_notes ?? "").trimEnd();
  if (!/(?:^|[\s,])no$/.test(notes)) continue;
  const sense = row.sense_text ?? "";
  const lead = LEAD.exec(sense);
  if (!lead) continue;
  const rest = sense.slice(lead[0].length);
  const tail = headerTail(rest);
  const moved = (lead[0].toLowerCase() + rest.slice(0, tail)).replace(/[\s,]+$/, "");
  const remainder = rest
    .slice(tail)
    .replace(/^[\s,;:.]+/, "")
    .trim();
  let action = "keep";
  if (!remainder) {
    if (row.children > 0 || row.top_level < 2) {
      headerOnly += 1;
      continue;
    }
    action = "delete";
  }
  repairs.push({ ...row, mainNotes: `${notes} ${moved}`, remainder, action });
}

const withDigit = repairs.filter((r) => /,\s*[1-4](?=[\s,;:.]|$)/.test(r.mainNotes)).length;
console.log(`verb headers cut at "no perf." / "no sup.": ${repairs.length}`);
console.log(`  header now carries a conjugation digit: ${withDigit}`);
console.log(`  sense 1 kept with the rest of its text: ${repairs.filter((r) => r.action === "keep").length}`);
console.log(
  `  sense 1 deleted (only header text, later senses renumbered): ${repairs.filter((r) => r.action === "delete").length}`,
);
console.log(`left alone: sense 1 is only header text but has sub-senses or is the only sense: ${headerOnly}`);
for (const key of ["cibo", "clango", "absisto", "accido2", "attollo", "larvo"]) {
  const r = repairs.find((x) => x.entry_key === key);
  if (r)
    console.log(`  ${key.padEnd(10)} ${r.mainNotes.slice(-60)}  ‖  ${r.remainder.slice(0, 50) || `(${r.action})`}`);
}
if (verbose) {
  console.log("\n--- repairs");
  for (const r of repairs) console.log(`${r.entry_key} | ${r.action} | ${r.mainNotes} ‖ ${r.remainder.slice(0, 60)}`);
}

if (!apply) {
  console.log("\nDry run. Pass --apply to write these rows.");
  process.exit(0);
}

const setNotes = db.prepare(`UPDATE entries SET main_notes = ? WHERE entry_key = ? AND main_notes = ?`);
const setSense = db.prepare(`UPDATE senses SET sense_text = ? WHERE sense_id = ?`);
const removeSense = db.prepare(`DELETE FROM senses WHERE sense_id = ?`);
const laterSenses = db.prepare(
  `SELECT sense_id, ordinal, path, sort_key, parent_sense_id FROM senses WHERE entry_key = ?`,
);
const renumber = db.prepare(`UPDATE senses SET ordinal = ?, path = ?, sort_key = ? WHERE sense_id = ?`);

db.exec("BEGIN");
let changed = 0;
for (const r of repairs) {
  if (!Number(setNotes.run(r.mainNotes, r.entry_key, r.main_notes).changes)) continue;
  changed += 1;
  if (r.action === "keep") {
    setSense.run(r.remainder, r.sense_id);
  } else {
    removeSense.run(r.sense_id);
    for (const s of laterSenses.all(r.entry_key)) {
      const top = Number(s.path.split(".")[0]);
      const path = [String(top - 1), ...s.path.split(".").slice(1)].join(".");
      const keyParts = s.sort_key.split(".");
      const sortKey = [String(top - 1).padStart(keyParts[0].length, "0"), ...keyParts.slice(1)].join(".");
      const ordinal = s.parent_sense_id == null ? Number(s.ordinal) - 1 : Number(s.ordinal);
      renumber.run(ordinal, path, sortKey, s.sense_id);
    }
  }
}
db.exec("COMMIT");
db.close();
console.log(`\nUpdated ${changed} entries.`);
