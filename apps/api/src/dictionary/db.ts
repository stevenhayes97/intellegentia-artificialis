import { DatabaseSync } from "node:sqlite";
import { fileURLToPath, pathToFileURL } from "node:url";

const databaseFile = fileURLToPath(new URL("../../lewis_short.db", import.meta.url));
// immutable=1 reads the bundled file without creating -wal/-shm beside it.
const databaseUri = `${pathToFileURL(databaseFile).href}?mode=ro&immutable=1`;

export const dictionaryDb = new DatabaseSync(databaseUri, { readOnly: true });
