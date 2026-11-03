import type { RequestHandler } from "express";
import { tutorTrace } from "./magister-log.ts";

const TUTOR_PATHS = new Set(["/api/generate", "/api/grade"]);

/** Always-on stderr JSON lines for tutor HTTP (Railway Deploy Logs). Not gated on MAGISTER_LOG. */
export function tutorAccessLog(): RequestHandler {
  return (req, res, next) => {
    const path = req.path;
    if (!TUTOR_PATHS.has(path)) {
      next();
      return;
    }

    const started = Date.now();
    const origin = typeof req.headers.origin === "string" ? req.headers.origin : null;
    tutorTrace("http.in", { method: req.method, path, origin });

    let finished = false;
    res.on("finish", () => {
      finished = true;
      tutorTrace("http.out", {
        method: req.method,
        path,
        origin,
        status: res.statusCode,
        durationMs: Date.now() - started,
      });
    });

    res.on("close", () => {
      if (finished) return;
      tutorTrace("http.aborted", {
        method: req.method,
        path,
        origin,
        status: res.statusCode,
        durationMs: Date.now() - started,
        headersSent: res.headersSent,
      });
    });

    next();
  };
}
