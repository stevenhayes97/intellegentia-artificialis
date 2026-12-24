// db-fix 0074: errors in Lewis & Short entries from amphitheatrum to arcularius, found by /praetor and
// checked one by one. The Perseus edition has nearly all the same slips, so comparing with it
// (0062, 0064, 0069) could not find them. entry-repairs.mjs says what each part of the data does.
//
// A second run changes nothing.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0074-praetor-fourth-batch.mjs            # report only
//   node apps/api/db-fixes/0074-praetor-fourth-batch.mjs --apply    # write
//   ... --db /tmp/copy.db

import { fileURLToPath } from "node:url";
import { repairEntries } from "./entry-repairs.mjs";

const args = process.argv.slice(2);
const dbArg = args.indexOf("--db");
repairEntries({
  name: "0074",
  dataUrl: new URL("./0074-praetor-fourth-batch.json", import.meta.url),
  file: dbArg >= 0 ? args[dbArg + 1] : fileURLToPath(new URL("../lewis_short.db", import.meta.url)),
  apply: args.includes("--apply"),
});
