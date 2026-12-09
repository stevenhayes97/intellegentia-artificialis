import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import { tutorAccessLog } from "./access-log.ts";
import { dictionaryApiUrl, dictionaryProxy, dictionaryProxyLog } from "./dictionary-proxy.ts";
import { tutorTrace } from "./magister-log.ts";
import { allowedWebOrigins } from "./origin.ts";
// import { requestLogDb } from "./request-log-db.ts";
import { dailyRouter } from "./routes/daily.ts";
import { flashcardsRouter } from "./routes/flashcards.ts";
import { generateRouter } from "./routes/generate.ts";
import { createGradeReportRouter } from "./routes/grade-report.ts";
import { gradeRouter } from "./routes/grade.ts";
import { healthRouter } from "./routes/health.ts";
import { tutorJobRouter } from "./routes/tutor-job.ts";
import { createTranslateRouter } from "./routes/translate.ts";
import { securityHeaders } from "./security-headers.ts";
import { tutorGlobalDailyLimiter, tutorGlobalLimiter } from "./tutor-budget.ts";
import { wordRouter } from "./routes/word.ts";

export function createApp() {
  const app = express();

  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(securityHeaders());
  if (process.env.DICTIONARY_FUZZ !== "1") {
    app.use(
      rateLimit({
        windowMs: 60000,
        limit: 100,
      }),
    );
  }
  const webOrigins = allowedWebOrigins(process.env.WEB_ORIGIN, "http://localhost:5173");
  tutorTrace("cors.config", { allowed: webOrigins.join(",") });
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true);
          return;
        }
        if (webOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        tutorTrace("cors.rejected", {
          origin,
          allowed: webOrigins.join(","),
          hint: "Add this exact origin to api WEB_ORIGIN (comma-separate multiple site URLs), then redeploy api.",
        });
        callback(null, false);
      },
    }),
  );
  app.use(tutorAccessLog());
  // Per-request Postgres logging disabled: Railway hits /health often and the old
  // middleware still added cost on other routes. Re-enable requestLogDb() to use api_request_logs.
  // app.use(requestLogDb());
  app.use(express.json());
  app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err instanceof SyntaxError) {
      res.status(400).json({
        ok: false,
        error: { code: "invalid_request", message: "Body must be JSON." },
      });
      return;
    }
    next(err);
  });
  app.use(healthRouter);
  if (process.env.DICTIONARY_FUZZ !== "1") {
    app.post(["/api/generate", "/api/grade", "/api/translate"], tutorGlobalDailyLimiter(), tutorGlobalLimiter());
  }
  app.use("/api", generateRouter);
  app.use("/api", gradeRouter);
  app.use("/api", createGradeReportRouter());
  app.use("/api", createTranslateRouter());
  // With DICTIONARY_API_URL set, the Rust service answers the dictionary routes; the
  // TypeScript routers below still answer when it is unset or unreachable.
  const dictionaryUpstream = dictionaryApiUrl();
  if (dictionaryUpstream) {
    dictionaryProxyLog("dictionary_proxy.config", { upstream: dictionaryUpstream.origin });
    app.use("/api", dictionaryProxy(dictionaryUpstream));
  }
  app.use("/api", wordRouter);
  app.use("/api", dailyRouter);
  app.use("/api", flashcardsRouter);
  app.use("/api", tutorJobRouter);

  return app;
}

export const app = createApp();
