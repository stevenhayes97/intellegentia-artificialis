import { app } from "./app.ts";
import { warmFormIndex } from "./dictionary/form-index.ts";
import { warmFlashcards } from "./flashcards.ts";
// import { initLogTable } from "./db/postgres.ts";
import { magisterLog, magisterLogEnabled, tutorTrace } from "./magister-log.ts";
import { magisterEffort, magisterModel } from "./magister-model.ts";
import { readRequestTimeoutMs } from "./request-timeout.ts";

// try {
//   await initLogTable();
// } catch (err) {
//   console.warn(
//     "could not create api_request_logs table; continuing without request log persistence:",
//     err instanceof Error ? err.message : err,
//   );
// }

const port = Number(process.env.PORT) || 3000;
const requestTimeoutMs = readRequestTimeoutMs();
// Build the flashcard decks before the port opens (about 2 s, well inside the health-check
// window): the build blocks the event loop, so doing it on the first request would stall
// every route for that time.
warmFlashcards();

const server = app.listen(port, () => {
  console.log(`api listening on http://localhost:${port}`);
  // Build the inflected-form search index once the port is open, so the first search is fast.
  setImmediate(warmFormIndex);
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
