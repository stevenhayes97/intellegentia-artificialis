// Lewis & Short text and sense nesting for 25 common words, checked against the source.
//
// 25 words drawn at random from the vocabulary ladder (procul, equus, cubiculum,
// disputo, horreum, vigil, pila "ball", agnus, cado, voco, arbitror, taurus, cinis,
// sero "sow", avis, versus "verse", vilicus, velox, custodio, filius, sapiens,
// motus, sepulcrum, nobilis, bubo) were compared, sense by sense, with the Perseus
// TEI edition of Lewis & Short (PerseusDL/lexica,
// CTS_XML_TEI/perseus/pdllex/lat/ls/lat.ls.perseus-eng2.xml), which the imported
// JSON was converted from. Words and citations matched; these did not:
//
// 1. Spacing. The converter dropped the space between a quotation and its
//    citation ("quam maximis,Cic. Fin."), and between a quotation and its
//    translation ("cadentia,uttered"). 102 senses of these entries get Perseus's
//    spacing back; only whitespace changes (the audit's "quotation glued to its
//    citation" finding, which covers about half the dictionary).
// 2. Keying slips that Perseus shares, fixed to the printed reading:
//    cado "concus sa est" (concussa), "Ab sol." (Absol.), "Cic. Leg .2" (Leg. 2),
//    "collum allcujus" (alicujus); taurus "scaribaei" (scarabaei); cubiculum
//    "sleepingchamber" and vilicus "countryhouse" (hyphen lost at a line break).
// 3. disputo's first sense was just "A.": the "a." of "v. n. and a." split off
//    the part of speech and capitalized. It is removed.
// 4. Senses nested at the wrong level. L&S's labels fix the level (I, A, 1, a,
//    (a)); Perseus tagged some at the wrong one, so the word page showed them out
//    of place: equus II. F, cado II. F and G, taurus II. F, and arbitror II. B
//    were top-level senses; cado F 2, arbitror b, cinis (b), custodio (g) and
//    motus (b) sat under their own elder sibling. Each moves under its real parent;
//    the entry's ordinal, depth, path and sort_key are then renumbered.
// 5. bubo1's gender "M.f.comm" showed as "common / masculine". L&S: "m. (f. only
//    once Verg. A. 4, 462 ... given erroneously by Prisc. ... as comm.)": masculine.
//
// Data: 0044-lewis-short-sample-audit.json, applied by sense-repairs.mjs. A text changes only while it still
// reads as before, and a move only while the sense is under another parent, so a
// second run changes nothing.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0044-lewis-short-sample-audit.mjs            # report only
//   node apps/api/db-fixes/0044-lewis-short-sample-audit.mjs --apply    # write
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
  dataFile: fileURLToPath(new URL("0044-lewis-short-sample-audit.json", import.meta.url)),
  databaseFile,
  apply: args.includes("--apply"),
});
