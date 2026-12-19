// Rejoin headers that the Lewis & Short converter split into the first sense.
//
// The converter cut an article's header in the middle of a parenthesis or
// bracket and filed the rest as sense 1, capitalising its first letter:
//
//   duco    main_notes "dūco, xi, ctum, 3 ("
//           sense 1    "Imp. duc; but duce, … Prop. 1, 3, 27),  cf. Goth. tiuh-an; …, to lead, conduct, …"
//   voco    main_notes "vŏco, āvi, ātum ("
//           sense 1    "Inf. vocarier, Plaut. Capt. 5, 4, 27), 1,  and n. Sanscr. vak-, …, to call; …"
//   bene    main_notes "bĕnĕ, adv. of manner and intensity [bonus; the first vowel assimilated to the"
//           sense 1    "E of the foll. syllable; cf. Corss. Ausspr. 2, 366], well (comp. melius, …"
//
// So the principal parts, the conjugation digit, adjective endings and gender
// markers sit in a sense, where no header parser looks, and the sense opens
// with a header fragment instead of a meaning.
//
// A row is repaired when main_notes has more "(" than ")" (or "[" than "]")
// and its first top-level sense closes them. The repair:
//
//   main_notes  gets the start of sense 1 back, up to the bracket that closes
//               the header, plus any header items right after it: a
//               conjugation digit, verb labels ("v. a.", "v. dep. n.",
//               "and n."), adjective endings ("e", "a, um"), principal parts
//               ("āvi, ātum"), gender ("m.", "f.") and the like. The first
//               letter of the moved text goes back to lower case ("Imp." →
//               "imp.", "E of" → "e of") unless it starts a proper name, an
//               author or language abbreviation, or an inscription in capitals.
//   sense 1     keeps the rest ("cf. Goth. tiuh-an; …, to lead, conduct, …").
//               If nothing is left, sense 1 has no children, and the entry
//               has later top-level senses, sense 1 is deleted and the later
//               senses are renumbered. If nothing would be left and sense 1
//               has children or is the only sense, the row is left alone, so
//               no entry ends up with a blank sense or no senses.
//
// After writing, the script re-runs 0002, 0004, 0007 and 0008 on the same
// database: adjectives such as mīrābĭlis now carry their endings in main_notes
// and get a headword and declension, and some noun and unlabelled headers
// become readable. run-all.mjs runs those fixes before this one, so without
// this step their repairs would only land on the next run.
//
// Only rows whose brackets are still unbalanced are touched, so a second run
// changes nothing. raw_json is left as the import record.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0022-rejoin-split-headers.mjs            # report only
//   node apps/api/db-fixes/0022-rejoin-split-headers.mjs --verbose  # list every row
//   node apps/api/db-fixes/0022-rejoin-split-headers.mjs --apply    # write to lewis_short.db
//   ... --db <path>                                                 # target a copy

import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const apply = process.argv.includes("--apply");
const verbose = process.argv.includes("--verbose");
// --db <path> targets a copy instead (run-all.mjs uses it).
const dbArg = process.argv.indexOf("--db");
const databaseFile = dbArg > 0 ? process.argv[dbArg + 1] : fileURLToPath(new URL("../lewis_short.db", import.meta.url));
const db = new DatabaseSync(databaseFile, { readOnly: !apply });

const fold = (text) => (text ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Unclosed "(" and "[" in text. */
function openBrackets(text) {
  let paren = 0;
  let square = 0;
  for (const ch of text) {
    if (ch === "(") paren += 1;
    else if (ch === ")") paren -= 1;
    else if (ch === "[") square += 1;
    else if (ch === "]") square -= 1;
  }
  return { paren, square };
}

/** Index in `text` of the character that closes `open`, or -1. */
function closingIndex(text, open) {
  let { paren, square } = open;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === "(") paren += 1;
    else if (ch === ")") paren -= 1;
    else if (ch === "[") square += 1;
    else if (ch === "]") square -= 1;
    if (paren <= 0 && square <= 0) return i;
  }
  return -1;
}

// Header items that can follow the closing bracket. Each is tried at the
// start of a comma-separated chunk; a label that matches only the start of a
// chunk ("v. dep. n. etym. dub.") is taken and the scan stops there.
const LABELS = [
  /^[1-4](?=[\s,;:.]|$)/u,
  /^v\.\s*(?:a|n|dep|inch|freq|impers|desid|intens|defect)\.(?:\s*(?:a|n)\.)?(?:\s*(?:and|or)\s*(?:a|n)\.)?/u,
  /^(?:and|or)\s+(?:a|n|conj|adv|adj)\./u,
  /^num\.\s*(?:distr|ord|card)\./u,
  /^pron\.\s*(?:interrog|poss|demonstr|rel|indef|pers|reflex)\./u,
  /^pron\./u,
  /^(?:adj|indecl|num|comm|subst|dep|plur|sing|adv|conj|interj|prep)\./u,
  /^[mfn]\.(?:\s*(?:and|or)\s*[mfn]\.)?/u,
  /^P\.\s*a\./u,
];
// Adjective endings and noun genitive endings, compared without length marks.
const ENDINGS = new Set([
  "e",
  "a",
  "um",
  "ae",
  "i",
  "ii",
  "is",
  "ra",
  "rum",
  "era",
  "erum",
  "cris",
  "cre",
  "bris",
  "bre",
  "tris",
  "tre",
  "ius",
]);
// A verb's perfect or supine as Lewis & Short abbreviates it ("āvi", "ātum", "xi", "ctum").
const PRINCIPAL = /^[a-z]{0,6}(?:avi|ivi|evi|ui|si|xi|atum|itum|tum|sum|xum|ctum|atus|itus|tus|sus)$/;

/** Length of the header items at the start of `rest`. */
function headerTail(rest, isVerb) {
  let used = 0;
  let first = true;
  for (;;) {
    const sep = /^\s*,\s*/.exec(rest.slice(used));
    if (!sep) {
      // The digit or label may follow the bracket with only a space ("), 1" is usual).
      if (!first) break;
    }
    const start = used + (sep ? sep[0].length : 0);
    const text = rest.slice(start);
    if (sep && /^,/.test(text)) {
      // ", ," left where the converter dropped a label.
      used = start;
      first = false;
      continue;
    }
    const chunk = /^[^,;:]*/.exec(text)[0];
    const trimmed = chunk.trim();
    if (!sep && !trimmed) break;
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
      first = false;
      if (matched.length < trimmed.length) break;
      continue;
    }
    if (!sep) break;
    const word = fold(trimmed).replace(/_/g, "");
    if (ENDINGS.has(word) || (isVerb && PRINCIPAL.test(word))) {
      used = start + chunk.length;
      first = false;
      continue;
    }
    break;
  }
  return used;
}

// Names that keep their capital: authors and languages cited in headers.
const KEEP_CAPITAL = new Set(
  (
    "Cic Plaut Verg Ov Hor Liv Plin Ter Caes Tac Quint Sen Lucr Cat Juv Mart Suet Sall Varr Col Prop Tib Stat Luc Val Gell Nep Curt Just " +
    "Vulg App Lact Aug Hier Tert Pall Cels Enn Fest Non Dig Cod Prud Sil Claud Amm Macr Mel Vitr Petr Sid Serv Prisc Charis Diom Paul Isid " +
    "Gr Lat Engl Germ Sanscr Goth Fr Ital Ritschl Liddell Lachm Ellendt Corss Bentl Lindem Inscr Hyg Arn Aus Juvenc Front Eum Grat Mel Ser"
  ).split(" "),
);
const properLemmas = new Set(
  db
    .prepare(`SELECT entry_key FROM entries WHERE substr(entry_key, 1, 1) <> lower(substr(entry_key, 1, 1))`)
    .all()
    .map((r) => fold(r.entry_key.replace(/\d+$/, ""))),
);

/** Lower-case the first letter unless the first word is a name or in capitals. */
function lowerFirst(text, entryKey) {
  const word = /^[\p{L}\p{M}]+/u.exec(text)?.[0];
  if (!word) return text;
  if (word.length > 1 && word === word.toUpperCase()) return text;
  if (KEEP_CAPITAL.has(word)) return text;
  const folded = fold(word);
  // Single letters ("E of the foll. syllable") are never names here.
  if (folded.length > 2 && properLemmas.has(folded)) return text;
  const own = fold(entryKey.replace(/\d+$/, ""));
  if (/^\p{Lu}/u.test(entryKey) && folded.slice(0, 4) === own.slice(0, 4)) return text;
  return word[0].toLowerCase() + text.slice(1);
}

const rows = db
  .prepare(
    `
    SELECT e.entry_key, e.part_of_speech, e.main_notes,
           s.sense_id, s.sense_text, s.path,
           (SELECT COUNT(*) FROM senses c WHERE c.parent_sense_id = s.sense_id) AS children,
           (SELECT COUNT(*) FROM senses t WHERE t.entry_key = e.entry_key AND t.parent_sense_id IS NULL) AS top_level
    FROM entries e
    JOIN senses s ON s.entry_key = e.entry_key
     AND s.parent_sense_id IS NULL
     AND s.sort_key = (SELECT MIN(x.sort_key) FROM senses x WHERE x.entry_key = e.entry_key AND x.parent_sense_id IS NULL)
    WHERE e.main_notes LIKE '%(%' OR e.main_notes LIKE '%[%'
    ORDER BY e.entry_key
  `,
  )
  .all();

const repairs = [];
let unclosed = 0;
let headerOnly = 0;

for (const row of rows) {
  const notes = row.main_notes ?? "";
  const open = openBrackets(notes);
  if (open.paren <= 0 && open.square <= 0) continue;
  const sense = row.sense_text ?? "";
  const close = closingIndex(sense, open);
  if (close < 0) {
    unclosed += 1;
    continue;
  }
  const isVerb = /^(?:verb|v\. )/.test(row.part_of_speech ?? "");
  const rest = sense.slice(close + 1);
  const tail = headerTail(rest, isVerb);
  const moved = sense.slice(0, close + 1) + rest.slice(0, tail);
  const remainder = rest
    .slice(tail)
    .replace(/^[\s,;:.]+/, "")
    .trim();
  const joiner = /[([]$/.test(notes) || /^[),.;:]/.test(moved) ? "" : " ";
  const mainNotes = `${notes.trimEnd()}${joiner}${lowerFirst(moved, row.entry_key)}`.replace(/\s+$/, "");
  let action = "keep";
  if (!remainder) {
    if (row.children > 0 || row.top_level < 2) {
      // Emptying it would leave a blank sense or an entry with no senses; leave the row alone.
      headerOnly += 1;
      continue;
    }
    action = "delete";
  }
  repairs.push({ ...row, mainNotes, remainder, action, moved });
}

const byAction = {};
const byLabel = {};
for (const r of repairs) {
  byAction[r.action] = (byAction[r.action] ?? 0) + 1;
  const label = r.part_of_speech ?? "(none)";
  byLabel[label] = (byLabel[label] ?? 0) + 1;
}

console.log(`entries whose header continues in sense 1: ${repairs.length}`);
console.log(
  `  by label:      ${Object.entries(byLabel)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([l, n]) => `${l} ${n}`)
    .join(" · ")}`,
);
console.log(`  sense 1 kept with the rest of its text: ${byAction.keep ?? 0}`);
console.log(`  sense 1 deleted (only header text, later senses renumbered): ${byAction.delete ?? 0}`);
console.log(`left alone: sense 1 is only header text but has sub-senses or is the only sense: ${headerOnly}`);
console.log(`left alone: unbalanced main_notes that sense 1 does not close: ${unclosed}`);

for (const key of ["duco", "voco", "habeo", "amo", "mirabilis", "niger1", "vir", "puella", "bene"]) {
  const r = repairs.find((x) => x.entry_key === key);
  if (!r) {
    console.log(`  ${key.padEnd(10)} not affected`);
    continue;
  }
  console.log(`  ${key.padEnd(10)} …${r.mainNotes.slice(-70)}  ‖  ${r.remainder.slice(0, 50) || `(${r.action})`}`);
}

if (verbose) {
  console.log("\n--- repairs");
  for (const r of repairs)
    console.log(`${r.entry_key} | ${r.action} | ${r.mainNotes.slice(-90)} ‖ ${r.remainder.slice(0, 60)}`);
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
let deleted = 0;
for (const r of repairs) {
  if (!Number(setNotes.run(r.mainNotes, r.entry_key, r.main_notes).changes)) continue;
  changed += 1;
  if (r.action === "keep") {
    setSense.run(r.remainder, r.sense_id);
  } else if (r.action === "delete") {
    removeSense.run(r.sense_id);
    deleted += 1;
    // Shift the first path segment of every later sense down by one ("2.1" → "1.1", "02.01" → "01.01").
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
// A rejoined header can show that a row with a concatenated junk label is an
// adjective: posterus ("Subst.adv.") now reads "postĕrus or poster (…), a, um,
// adj.". Rows whose label is such a junk string (an abbreviation that names
// neither an adjective, a participle, a verb nor a noun) and whose main_notes
// opens with an adjective header become 'adjective', so 0004 below fills them.
const ADJECTIVE_HEADER =
  /^[\p{L}\p{M}\-‡ ]{1,40}?(?:\s+or\s+[\p{L}\p{M}\-]+)?(?:\s*\((?:[^()]|\([^()]*\))*\))?,\s*(?:a,\s*um|e)(?=[\s,;:.(\[]|$)/u;
const relabels = db
  .prepare(`SELECT entry_key, part_of_speech, main_notes FROM entries WHERE part_of_speech LIKE '%.%'`)
  .all()
  .filter(
    (r) => !/adj|P\. a\.|^v\. |verb|noun|part/i.test(r.part_of_speech) && ADJECTIVE_HEADER.test(r.main_notes ?? ""),
  );
const relabel = db.prepare(
  `UPDATE entries SET part_of_speech = 'adjective' WHERE entry_key = ? AND part_of_speech = ?`,
);
for (const r of relabels) relabel.run(r.entry_key, r.part_of_speech);
db.exec("COMMIT");
db.close();
console.log(`\nUpdated ${changed} entries; deleted ${deleted} header-only senses.`);
console.log(
  `relabelled as adjectives: ${relabels.map((r) => `${r.entry_key} (${r.part_of_speech})`).join(", ") || "none"}`,
);

// Headers that are whole again can now be read by the earlier header fixes:
// adjectives such as mīrābĭlis get their endings (0004), noun headers and
// unlabelled rows get their fields and labels (0002, 0007), and new genitives
// their declension (0008). run-all.mjs runs those before this fix, so they are
// re-run here, in their usual order, to reach the final state in one pass.
for (const name of [
  "0002-noun-headers.mjs",
  "0004-adjective-headers.mjs",
  "0007-unlabelled-part-of-speech.mjs",
  "0008-noun-declensions.mjs",
]) {
  const result = spawnSync(
    process.execPath,
    ["--no-warnings", fileURLToPath(new URL(`./${name}`, import.meta.url)), "--apply", "--db", databaseFile],
    { encoding: "utf8" },
  );
  if (result.status !== 0) {
    console.error(`${name} failed:\n${result.stdout}${result.stderr}`);
    process.exit(1);
  }
  console.log(`re-ran ${name}: ${result.stdout.trim().split("\n").pop()}`);
}
