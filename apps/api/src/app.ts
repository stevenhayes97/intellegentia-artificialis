import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import { tutorAccessLog } from "./access-log.ts";
import { dictionaryApiUrl, dictionaryProxy, dictionaryProxyLog } from "./dictionary-proxy.ts";
import { tutorTrace } from "./magister-log.ts";
import { allowedWebOrigins } from "./origin.ts";
import { dailyRouter } from "./routes/daily.ts";
import { flashcardsRouter } from "./routes/flashcards.ts";
import { generateRouter } from "./routes/generate.ts";
import { createGradeReportRouter } from "./routes/grade-report.ts";
import { gradeRouter } from "./routes/grade.ts";
import { healthRouter } from "./routes/health.ts";
import {
  ALTCHA_CHALLENGE_PATH,
  createHumanCheck,
  HUMAN_CHECK_PATHS,
  humanCheckEnabled,
  readAltchaSecret,
  sameOriginOnly,
} from "./human-check.ts";
import { tutorJobRouter } from "./routes/tutor-job.ts";
import { createTranslateRouter } from "./routes/translate.ts";
import { redactResponses } from "./redact.ts";
import { securityHeaders } from "./security-headers.ts";
import { tutorGlobalDailyLimiter, tutorGlobalLimiter } from "./tutor-budget.ts";
import { wordRouter } from "./routes/word.ts";

export type AppOptions = {
  /**
   * Same-origin and ALTCHA proof-of-work checks on the paid tutor routes (see human-check.ts).
   * Defaults to on unless HUMAN_CHECK=off; tests of other behavior turn it off.
   */
  humanCheck?: boolean;
};

export function createApp(options: AppOptions = {}) {
  const app = express();

  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(redactResponses());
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
  if (options.humanCheck ?? humanCheckEnabled()) {
    const humanCheck = createHumanCheck({ secret: readAltchaSecret() });
    const sameOrigin = sameOriginOnly(webOrigins);
    app.get(ALTCHA_CHALLENGE_PATH, sameOrigin, humanCheck.challenge);
    app.post(HUMAN_CHECK_PATHS, sameOrigin, humanCheck.verify);
  }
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

  // Anything a route did not handle: log it, answer with a fixed message. Express's own handler
  // would send the stack trace outside production.
  app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    tutorTrace("http.unhandled_error", {
      method: req.method,
      path: req.path,
      error: err instanceof Error ? `${err.name}: ${err.message}` : String(err),
    });
    if (res.headersSent) {
      next(err);
      return;
    }
    res.status(500).json({ ok: false, error: { code: "internal_error", message: "Unexpected error." } });
  });

  return app;
}

export const app = createApp();
