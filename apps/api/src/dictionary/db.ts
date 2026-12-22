import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { ensureDatabase } from "../../db-parts.mjs";

// Joined from its committed parts on first use, and again when they change (see db-parts.mjs).
const databaseFile = ensureDatabase();
// immutable=1 reads the bundled file without creating -wal/-shm beside it.
const databaseUri = `${pathToFileURL(databaseFile).href}?mode=ro&immutable=1`;

export const dictionaryDb = new DatabaseSync(databaseUri, { readOnly: true });
