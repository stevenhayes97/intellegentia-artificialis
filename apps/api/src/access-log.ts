import type { RequestHandler } from "express";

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
    console.error(
      JSON.stringify({
        ts: new Date().toISOString(),
        component: "api",
        event: "tutor.http.in",
        method: req.method,
        path,
        origin,
      }),
    );

    res.on("finish", () => {
      console.error(
        JSON.stringify({
          ts: new Date().toISOString(),
          component: "api",
          event: "tutor.http.out",
          method: req.method,
          path,
          origin,
          status: res.statusCode,
          durationMs: Date.now() - started,
        }),
      );
    });

    next();
  };
}
