import type { RequestHandler } from "express";
import { insertRequestLog } from "./db/postgres.ts";

/** Persists one row per finished request to Postgres. Fire-and-forget; skips /health. */
export function requestLogDb(): RequestHandler {
  return (req, res, next) => {
    const path = req.path;
    if (path === "/health") {
      next();
      return;
    }

    const started = Date.now();
    const origin = typeof req.headers.origin === "string" ? req.headers.origin : null;
    const userAgent = req.headers["user-agent"] ?? null;
    const method = req.method;
    const ip = req.ip ?? null;

    res.on("finish", () => {
      try {
        void insertRequestLog({
          method,
          path,
          statusCode: res.statusCode,
          durationMs: Date.now() - started,
          origin,
          ip,
          userAgent,
        });
      } catch (err) {
        console.error("request log middleware error:", err instanceof Error ? err.message : err);
      }
    });

    next();
  };
}
