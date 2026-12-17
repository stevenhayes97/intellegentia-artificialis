// Lewis & Short text and sense nesting for 50 more common words, checked against the source.
//
// A second sample, after 0044: the next 50 words of the same random draw from the
// vocabulary ladder (rex, dominus, aestas, albus, ira, sagitta, publicus, imperium,
// oraculum, colo "cultivate", fugio, inimicus, fabula, ardeo, senatus, duco, liber
// "book", viduus (for vidua, which L&S prints inside viduus), iter, os "mouth",
// quid, soror, scriptor, lugeo, facio, porta, templum, puer, lavo, frater, venio,
// mater, villa, volo "fly", ver, lacrima, amator, salutatio, castra, sed, praeda,
// collis, veritas, ventus, arma, caseus, opulentus, aquaeductus, pistor, gladius;
// Mercurius was skipped as a proper name). Each was compared sense by sense with
// the Perseus TEI edition (PerseusDL/lexica, lat.ls.perseus-eng2.xml). Headers
// (principal parts, gender, declension) were right in all 50. What differed:
//
// 1. Spacing: 309 senses get back the space the converter dropped between a
//    quotation and its citation or translation. Only whitespace changes.
// 2. Part-of-speech labels the converter cut out of the sense text, which left
//    it garbled: rex "Poet., as, ruling" (as adj.), dominus "sometimes as an:"
//    (as an adj.:), puer "As, youthful" (As adj.), amator "Used as:" (as adj.:),
//    ardeo "ardens, entis,, prop." (entis, P. a., prop.), senatus "(v. consulo,
//    III.)" (P. a. III.).
// 3. Keying slips: line-break hyphens inside words (publicus "Pu-blicum",
//    "pu-blĭcē"; inimicus "Ĭnĭ-mīca"), and rex "Κατ̓" with a combining mark on the
//    tau where L&S has an apostrophe (κατʼ ἐξοχήν).
// 4. 38 senses nested at the wrong level, by their L&S labels: a stranded II. F
//    or G at the top level (liber, os, frater, facio), and siblings nested under
//    an elder sibling (puer, veritas and ventus 2-5 under 1; gladius (b) (g) (d)
//    under (a); arma, colo, imperium, publicus, ardeo, scriptor, opulentus,
//    facio). facio's "Factus, a, um, P. a." paragraph keeps its A and B under it.
//
// Not changed: a comma or dash closing a sense before the next label (L&S's
// separator; the word page lists senses one per line), the capital at the start
// of a sense, and æ written ae, all as in the rest of the dictionary.
//
// Data: 0045-lewis-short-sample-audit-50.json, applied by sense-repairs.mjs. A
// text changes only while it still reads as before, and a move only while the
// sense is under another parent, so a second run changes nothing.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0045-lewis-short-sample-audit-50.mjs            # report only
//   node apps/api/db-fixes/0045-lewis-short-sample-audit-50.mjs --apply    # write
//   ... --db /tmp/copy.db

import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runSenseRepairs } from "./sense-repairs.mjs";

const args = process.argv.slice(2);
const dbArg = args.indexOf("--db");
const databaseFile =
  dbArg >= 0 ? resolve(args[dbArg + 1] ?? "") : fileURLToPath(new URL("../lewis_short.db", import.meta.url));
if (!existsSync(databaseFile)) {
  console.error(`database not found: ${databaseFile}`);
  process.exit(1);
}

runSenseRepairs({
  dataFile: fileURLToPath(new URL("0045-lewis-short-sample-audit-50.json", import.meta.url)),
  databaseFile,
  apply: args.includes("--apply"),
});
