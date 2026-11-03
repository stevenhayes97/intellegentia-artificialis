import { app } from "./app.ts";
import { magisterLog, magisterLogEnabled, tutorTrace } from "./magister-log.ts";
import { readRequestTimeoutMs } from "./request-timeout.ts";

const port = Number(process.env.PORT) || 3000;
const requestTimeoutMs = readRequestTimeoutMs();
const server = app.listen(port, () => {
  console.log(`api listening on http://localhost:${port}`);
  tutorTrace("api.boot", {
    requestTimeoutMs,
    magisterAudit: process.env.MAGISTER_AUDIT !== "0",
    magisterDebug: process.env.MAGISTER_DEBUG === "1",
    magisterLog: magisterLogEnabled(),
  });
  magisterLog("api.boot", {
    requestTimeoutMs,
    magisterAudit: process.env.MAGISTER_AUDIT !== "0",
    magisterDebug: process.env.MAGISTER_DEBUG === "1",
    logging: magisterLogEnabled(),
  });
});
server.setTimeout(requestTimeoutMs);
