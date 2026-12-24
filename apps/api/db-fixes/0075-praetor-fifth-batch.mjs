// db-fix 0075: errors in Lewis & Short entries from apophygis to audientia, found by /praetor and
// checked one by one. The Perseus edition has nearly all the same slips, so comparing with it
// (0062, 0064, 0069) could not find them. It also drops the "id.," (the same origin as the word
// before) that opened 27 definitions. entry-repairs.mjs says what each part of the data does.
//
// A second run changes nothing.
//
// Usage (from the repo root):
//   node apps/api/db-fixes/0075-praetor-fifth-batch.mjs            # report only
//   node apps/api/db-fixes/0075-praetor-fifth-batch.mjs --apply    # write
//   ... --db /tmp/copy.db

import { fileURLToPath } from "node:url";
import { repairEntries } from "./entry-repairs.mjs";

const args = process.argv.slice(2);
const dbArg = args.indexOf("--db");
repairEntries({
  name: "0075",
  dataUrl: new URL("./0075-praetor-fifth-batch.json", import.meta.url),
  file: dbArg >= 0 ? args[dbArg + 1] : fileURLToPath(new URL("../lewis_short.db", import.meta.url)),
  apply: args.includes("--apply"),
});
