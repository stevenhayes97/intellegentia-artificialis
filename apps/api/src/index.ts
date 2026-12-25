import "./log-redaction.ts";
import { app } from "./app.ts";
import { warmDictionary } from "./dictionary/warm.ts";
import { warmFlashcards } from "./flashcards.ts";
import { magisterLog, magisterLogEnabled, tutorTrace } from "./magister-log.ts";
import { magisterEffort, magisterModel } from "./magister-model.ts";
import { readRequestTimeoutMs } from "./request-timeout.ts";

const port = Number(process.env.PORT) || 3000;
const requestTimeoutMs = readRequestTimeoutMs();
// Build the flashcard decks before the port opens (about 2 s, well inside the health-check
// window): the build blocks the event loop, so doing it on the first request would stall
// every route for that time.
warmFlashcards();

const server = app.listen(port, () => {
  console.log(`api listening on http://localhost:${port}`);
  // Build the search indexes once the port is open, in slices, so requests are answered meanwhile.
  warmDictionary().catch((err: unknown) => {
    // Not fatal: whatever is missing is built by the first request that needs it.
    tutorTrace("dictionary.warm_failed", { error: err instanceof Error ? err.message : String(err) });
  });
  tutorTrace("api.boot", {
    requestTimeoutMs,
    generateModel: magisterModel("generate"),
    gradeModel: magisterModel("grade"),
    magisterEffort: magisterEffort(),
    magisterDebug: process.env.MAGISTER_DEBUG === "1",
    magisterLog: magisterLogEnabled(),
  });
  magisterLog("api.boot", {
    requestTimeoutMs,
    generateModel: magisterModel("generate"),
    gradeModel: magisterModel("grade"),
    magisterEffort: magisterEffort(),
    magisterDebug: process.env.MAGISTER_DEBUG === "1",
    logging: magisterLogEnabled(),
  });
});
server.setTimeout(requestTimeoutMs);
