import cors from "cors";
import express from "express";
import { publicOrigin } from "./origin.ts";
import { apiRouter } from "./routes/index.ts";

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: publicOrigin(process.env.WEB_ORIGIN, "http://localhost:5173"),
    }),
  );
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
  app.use(apiRouter);

  return app;
}

export const app = createApp();
