// Keying slips that the Perseus edition of Lewis & Short shares, and the
// converter's quotation marks, found by the same scan as 0047.
//
// 1. Keying slips. The Perseus TEI edition (PerseusDL/lexica, lat.ls.perseus-eng2.xml),
//    which the imported JSON was converted from, has these errors too, so they
//    are fixed to the printed reading (as 0044 did for "concus sa"):
//    - words split by a stray space, mostly inside quotations: "spon sa"
//      (sponsa), "studi um", "su mus", "at que", "Ar chimedes", "pe regrinus",
//      "rep resentative", "re turn";
//    - words run together or hyphens lost: "Aportion", "Ofliving", "Wellknown",
//      "votingtablet", "anteand", "postAug.", "illwill", "unciaeThe";
//    - stray punctuation and doubled words in citations: "id. .3, 668",
//      "Liv. 45, 10 10", "Att. 15 15, 3", "potius potius", "cover cover";
//    - misspellings: "parrents", "desting", "fabrid", "Improdued" (Improved),
//      "Cors." (Corss.), "să_crĭfĭcor";
//    - wrong words, checked against the primary text: pater "patura"
//      (Ter. Ad. 960: et animo et natura pater), frigidus "obaequalitas"
//      (Apul. Dog. Plat. 1: aequalitas ista ... ferventis ac frigidi), circum
//      "nuno .umida ... nu. bem" (Verg. A. 2, 605: nunc ... umida ... nubem),
//      oratio "Cic. 3, 42, 167" (de Or. 3, 167), consentio "With de de"
//      (the label "With de:" then the quotation).
//    Left as printed, because they are right: "patre uno uno die" (Plaut. Men.
//    1102), "unde fugit mus" (Juv. 6, 339), "brought in in triumph", "as
//    as-pello", mater "dat. plur. matris" (inscriptional), and the abbreviated
//    genitives and perfects L&S prints ("venter, tris", "rīdĕo, si, sum").
//
// 2. Quotation marks. Perseus marks a quotation with <q>; in some entries the
//    converter wrote it as a no-break space plus U+030F to open and U+02DD to
//    close (" ̏a ruined sepulchre,˝"). These become plain double quotes, as the
//    rest of the dictionary has them. A U+02DD before Greek (˝Αβας in Abas and
//    Abatos) is a garbled breathing, not a quotation mark, and is left alone.
//
// Data: 0048-lewis-short-slips-and-quotes.json, applied by sense-repairs.mjs. A
// text changes only while it still reads as before, so a second run changes nothing.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0048-lewis-short-slips-and-quotes.mjs            # report only
//   node apps/api/db-fixes/0048-lewis-short-slips-and-quotes.mjs --apply    # write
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
  dataFile: fileURLToPath(new URL("0048-lewis-short-slips-and-quotes.json", import.meta.url)),
  databaseFile,
  apply: args.includes("--apply"),
});
