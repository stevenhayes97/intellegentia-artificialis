// Fill the declension of nouns that the converter left NULL, and move the
// verbs and adjectives that were filed as nouns to their own part of speech.
//
// 3,912 entries have part_of_speech = 'noun' and declension = NULL. The
// converter set declension only for the textbook endings -ae (1), -i (2) and
// -is (3), so every other noun has no table on its word page and the stored
// value is missing from search. The genitive is still in title_genitive. Lewis
// & Short prints only its ending ("ōrum", "ēs", "ārum", "ūs"), which is enough
// to choose the class. Gender and the nominative are not needed.
//
// The rules read the genitive, not a list of headwords, so the script also
// catches rows that 0007 labels as nouns. Only rows with declension NULL are
// touched, so a second run changes nothing. "Fold" below means lower case
// without macrons or breves. When a genitive has two alternatives, the first
// is used ("ĕi and ĕos" reads "ĕi", "is or i" reads "is").
//
//   verb         title_genitive ends in a conjugation digit: "ātus, 1" (miror),
//                "questus, 3" (queror). part_of_speech becomes 'verb';
//                title_orthography, title_genitive, gender and declension are
//                cleared; main_notes gets the header back, "<orthography>,
//                <principal parts>", then a comma and its old text (or a space
//                before an old "(" note), so parseVerbHeader() in
//                src/dictionary/paradigm.ts reads it.
//   adjective    title_genitive is "a, um": part_of_speech becomes 'adjective',
//                declension 1, gender cleared (an adjective takes every gender).
//                The header stays as it is.
//   1            -ae ("Acesines, ae"); -ārum, plurale tantum ("Acerrae, ārum");
//                Greek -ēs with a nominative in -e ("ăcălēphē, ēs").
//   2            -i or -ii ("Achĕlōŭs, i", "anthyllĭon, ii"); -ōrum, plurale tantum
//                ("Abdēra, ōrum"); -ĕri with a nominative in -er ("consŏcer, ĕri").
//   3            -is ("Mōses, is", "ădis"); Greek -os ("Pallas, ădos"); -um and
//                -ium, plurale tantum ("Aegātes, um", "Alpes, ium"); Greek -ō with
//                genitive -ūs ("Sapphō, ūs").
//   4            -ūs with a nominative in -us or -u ("exercĭtus, ūs"); -uum, plurale
//                tantum ("Īdus, ŭum"). Overlaps 0005, which sets the same rows.
//   5            -ei with a nominative in -es ("rēs, ēi"). Overlaps 0005.
//
// Rows whose title_genitive is empty read the genitive from the start of
// main_notes when it opens with one of the endings above ("önis, abalieno" for
// abalienatio, "i. , = Ἄδραστος" for Adrastus). Then the declension is set and
// the ending is copied into title_genitive. A genitive that follows a
// parenthesis is not read.
//
// Left NULL, with the reason printed in the dry run:
//   indeclinable                 genitive "indecl."
//   cross-reference              "like arbos, labos" (the model word is not a genitive)
//   adjective or bare ending     "e" (adjective), "a" (ambiguous)
//   Greek -eus with -ei          Atreus, ĕi: Latin declines it in the second
//                                declension, but 0005 leaves these NULL too
//   -ei on a non -es, -i on -is  ambiguous
//   accusative -em               "em" is not a genitive (rabies, ēi is the fifth-declension genitive)
//   other or unreadable          "ōn", "tri", "yi", "u", "functus", ...
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0008-noun-declensions.mjs                   # report only
//   node apps/api/db-fixes/0008-noun-declensions.mjs --verbose         # list every row
//   node apps/api/db-fixes/0008-noun-declensions.mjs --apply           # write to lewis_short.db
//   node apps/api/db-fixes/0008-noun-declensions.mjs --apply --db COPY.db

import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const verbose = args.includes("--verbose");
const dbFlag = args.indexOf("--db");
if (dbFlag >= 0 && !args[dbFlag + 1]) {
  console.error("--db needs a path");
  process.exit(1);
}
const databaseFile =
  dbFlag >= 0
    ? resolve(args[dbFlag + 1])
    : fileURLToPath(new URL("../lewis_short.db", import.meta.url));
const db = new DatabaseSync(databaseFile, { readOnly: !apply });

const fold = (text) =>
  (text ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

// Same selection as the audit's "verbs stored as nouns" check.
const VERB_HEADER = /, [1-4]$|, [1-4] /;
const ADJECTIVE_GENITIVE = /^a,\s*um$/;

// Genitive text up to its first alternative, with parentheses, the trailing
// full stop and any "also written ..." note removed.
function primaryGenitive(text) {
  const bare = text.replace(/\s*\((?:[^()]|\([^()]*\))*\)/g, "").trim();
  const first = bare.split(/\s*[,;]\s*|\s+(?:or|and|also)\s+/)[0] ?? "";
  return first.replace(/[.\s]+$/, "").trim();
}

// Ordered rules on the folded genitive `f` and nominative `o`. The first match wins.
const RULES = [
  { id: "1 -ae", decl: 1, test: (f) => f === "ae" },
  { id: "1 -arum (plurale tantum)", decl: 1, test: (f) => f === "arum" },
  { id: "1 Greek -es, nominative -e", decl: 1, test: (f, o) => f === "es" && o.endsWith("e") },
  { id: "2 -orum (plurale tantum)", decl: 2, test: (f) => f === "orum" },
  { id: "2 -i / -ii", decl: 2, test: (f, o) => (f === "i" || f === "ii") && !o.endsWith("is") },
  { id: "2 -eri, nominative -er", decl: 2, test: (f, o) => f === "eri" && o.endsWith("er") },
  { id: "3 -um (plurale tantum)", decl: 3, test: (f) => f === "um" },
  { id: "3 -ium (plurale tantum)", decl: 3, test: (f) => f === "ium" },
  { id: "3 -is", decl: 3, test: (f) => f.endsWith("is") },
  { id: "3 Greek -os", decl: 3, test: (f) => f.endsWith("os") },
  { id: "3 Greek -o, genitive -us", decl: 3, test: (f, o) => f === "us" && o.endsWith("o") },
  { id: "4 -us / -u, genitive -us", decl: 4, test: (f, o) => f === "us" && (o.endsWith("us") || o.endsWith("u")) },
  { id: "4 -uum (plurale tantum)", decl: 4, test: (f) => f === "uum" },
  { id: "5 -ei, nominative -es", decl: 5, test: (f, o) => f === "ei" && o.endsWith("es") },
];

// Returns { decl, rule } or { reason }.
function fromGenitive(orthography, genitive) {
  const f = fold(primaryGenitive(genitive));
  const o = fold(orthography);
  if (!f) return { reason: "no genitive" };
  if (f.startsWith("indecl")) return { reason: "indeclinable" };
  if (genitive.trim().startsWith("like ") || /^like\b/.test(primaryGenitive(genitive))) {
    return { reason: "cross-reference (\"like …\")" };
  }
  for (const rule of RULES) {
    if (rule.test(f, o)) return { decl: rule.decl, rule: rule.id };
  }
  if (f === "ei") {
    return o.endsWith("eus")
      ? { reason: "Greek -eus with -ei (left NULL as 0005 does)" }
      : { reason: "-ei, nominative not in -es" };
  }
  if (f === "i" && o.endsWith("is")) return { reason: "-i genitive on a nominative in -is" };
  if (f === "es") return { reason: "Greek -es, nominative not in -e" };
  if (f === "a" || f === "e") return { reason: "adjective or bare ending (-a, -e)" };
  if (f === "em") return { reason: "accusative -em, not a genitive" };
  return { reason: "other or unrecognised genitive" };
}

function decide(row) {
  const orth = (row.title_orthography ?? "").trim();
  const genitive = (row.title_genitive ?? "").trim();
  const notes = (row.main_notes ?? "").trim();
  const base = { key: row.entry_key, orthography: orth, genitive, notes };

  if (genitive && VERB_HEADER.test(genitive)) {
    if (!orth) return { ...base, reason: "verb principal parts, no headword" };
    return { ...base, action: "verb", rule: "verb principal parts" };
  }
  if (genitive && ADJECTIVE_GENITIVE.test(genitive)) {
    return { ...base, action: "adjective", rule: "\"a, um\" (adjective)", decl: 1 };
  }
  if (genitive) {
    const got = fromGenitive(orth, genitive);
    return got.reason ? { ...base, reason: got.reason } : { ...base, action: "decl", source: "genitive", ...got };
  }

  // No genitive: read it from the start of main_notes, if it opens with a bare ending.
  const opening = /^(\p{Ll}[\p{L}\p{M}]*)(?=[.,;\s]|$)/u.exec(notes);
  if (opening) {
    const got = fromGenitive(orth, opening[1]);
    if (!got.reason) {
      return { ...base, action: "decl", source: "main_notes", genitive: opening[1], ...got };
    }
  }
  return { ...base, reason: "no genitive, and main_notes does not open with one" };
}

const rows = db
  .prepare(`
    SELECT entry_key, title_orthography, title_genitive, main_notes
    FROM entries
    WHERE part_of_speech = 'noun' AND declension IS NULL
    ORDER BY entry_key
  `)
  .all();

const decisions = rows.map(decide);
const verbs = decisions.filter((d) => d.action === "verb");
const adjectives = decisions.filter((d) => d.action === "adjective");
const declined = decisions.filter((d) => d.action === "decl");
const left = decisions.filter((d) => !d.action);

const byRule = new Map();
for (const d of declined) {
  const key = `${d.rule}${d.source === "main_notes" ? " (genitive read from main_notes)" : ""}`;
  byRule.set(key, (byRule.get(key) ?? 0) + 1);
}
const leftByReason = new Map();
for (const d of left) {
  const list = leftByReason.get(d.reason) ?? [];
  list.push(d);
  leftByReason.set(d.reason, list);
}

const pad = (n) => String(n).padStart(5);
console.log(`nouns with declension NULL:                       ${rows.length}`);
console.log(`  verbs (principal parts in title_genitive):     ${pad(verbs.length)}`);
console.log(`  adjectives ("a, um" in title_genitive):        ${pad(adjectives.length)}`);
console.log(`  declension set:                                ${pad(declined.length)}`);
for (const [rule, n] of [...byRule.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(`      ${pad(n)}  ${rule}`);
}
console.log(`  left NULL:                                     ${pad(left.length)}`);
for (const [reason, list] of [...leftByReason.entries()].sort((a, b) => b[1].length - a[1].length)) {
  console.log(`      ${pad(list.length)}  ${reason}`);
  const shown = verbose ? list : list.slice(0, 4);
  for (const d of shown) {
    console.log(`             e.g. ${d.key}: ${d.orthography} | ${d.genitive || "∅"} | ${d.notes.slice(0, 60)}`);
  }
}

if (verbose) {
  console.log("\n--- verbs");
  for (const d of verbs) console.log(`${d.key} | ${d.orthography} | ${d.genitive}`);
  console.log("\n--- adjectives");
  for (const d of adjectives) console.log(`${d.key} | ${d.orthography}`);
  console.log("\n--- declensions");
  for (const d of declined) {
    console.log(`${d.key} | ${d.orthography} | ${d.genitive || "-"} | ${d.decl} | ${d.rule} | ${d.source}`);
  }
}

if (!apply) {
  console.log("\nDry run. Pass --apply to write these rows.");
  process.exit(0);
}

const updateVerb = db.prepare(`
  UPDATE entries
  SET part_of_speech = 'verb',
      title_orthography = NULL,
      title_genitive = NULL,
      gender = NULL,
      declension = NULL,
      main_notes = ?
  WHERE entry_key = ? AND part_of_speech = 'noun' AND declension IS NULL
`);
const updateAdjective = db.prepare(`
  UPDATE entries
  SET part_of_speech = 'adjective',
      declension = 1,
      gender = NULL
  WHERE entry_key = ? AND part_of_speech = 'noun' AND declension IS NULL
`);
const updateDeclension = db.prepare(`
  UPDATE entries
  SET declension = ?
  WHERE entry_key = ? AND part_of_speech = 'noun' AND declension IS NULL
`);
const updateDeclensionAndGenitive = db.prepare(`
  UPDATE entries
  SET declension = ?,
      title_genitive = ?
  WHERE entry_key = ? AND part_of_speech = 'noun' AND declension IS NULL
    AND (title_genitive IS NULL OR trim(title_genitive) = '')
`);

db.exec("BEGIN");
let changed = 0;
for (const d of verbs) {
  // "trans -grĕdior" is written "trans-grĕdior" so the lemma check sees the key.
  const header = `${d.orthography.replace(/\s*-\s*/g, "-")}, ${d.genitive}`;
  // The principal parts must end at a comma or a parenthesis for parseVerbHeader().
  const notes = !d.notes ? header : d.notes.startsWith("(") ? `${header} ${d.notes}` : `${header}, ${d.notes}`;
  changed += Number(updateVerb.run(notes, d.key).changes);
}
for (const d of adjectives) {
  changed += Number(updateAdjective.run(d.key).changes);
}
for (const d of declined) {
  changed += Number(
    d.source === "main_notes"
      ? updateDeclensionAndGenitive.run(d.decl, d.genitive, d.key).changes
      : updateDeclension.run(d.decl, d.key).changes,
  );
}
db.exec("COMMIT");
console.log(`\nUpdated ${changed} entries (${verbs.length} verbs, ${adjectives.length} adjectives, ${declined.length} declensions).`);
