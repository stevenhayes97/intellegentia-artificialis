import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import { tutorAccessLog } from "./access-log.ts";
import { allowedWebOrigins } from "./origin.ts";
import { dailyRouter } from "./routes/daily.ts";
import { generateRouter } from "./routes/generate.ts";
import { gradeRouter } from "./routes/grade.ts";
import { healthRouter } from "./routes/health.ts";
import { wordRouter } from "./routes/word.ts";

export function createApp() {
  const app = express();

  app.set("trust proxy", 1);
  if (process.env.DICTIONARY_FUZZ !== "1") {
    app.use(
      rateLimit({
        windowMs: 60000,
        limit: 100,
      }),
    );
  }
  const webOrigins = allowedWebOrigins(process.env.WEB_ORIGIN, "http://localhost:5173");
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
        console.error(
          JSON.stringify({
            ts: new Date().toISOString(),
            component: "api",
            event: "cors.rejected",
            origin,
            allowed: webOrigins,
          }),
        );
        callback(new Error("Not allowed by CORS"));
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
  app.use("/api", generateRouter);
  app.use("/api", gradeRouter);
  app.use("/api", wordRouter);
  app.use("/api", dailyRouter);

  return app;
}

export const app = createApp();
