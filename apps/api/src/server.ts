import cors from "cors";
import express from "express";
import { generateSentence, gradeTranslation, type Difficulty, type Direction } from "./magister.ts";

const DIRECTIONS = new Set<Direction>(["en-la", "la-en"]);
const DIFFICULTIES = new Set<Difficulty>(["beginner", "intermediate", "advanced"]);

const app = express();
app.use(
  cors({
    origin: process.env.WEB_ORIGIN ?? "http://localhost:5173",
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

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.post("/api/generate", async (req, res) => {
  const direction = req.body?.direction as Direction;
  const difficulty = (req.body?.difficulty ?? "beginner") as Difficulty;

  if (!DIRECTIONS.has(direction)) {
    res.status(400).json({
      ok: false,
      error: { code: "invalid_request", message: "direction must be en-la or la-en." },
    });
    return;
  }
  if (!DIFFICULTIES.has(difficulty)) {
    res.status(400).json({
      ok: false,
      error: { code: "invalid_request", message: "difficulty must be beginner, intermediate, or advanced." },
    });
    return;
  }

  try {
    const sentence = await generateSentence(direction, difficulty);
    res.json({ ok: true, workflow: "generate", sentences: [sentence] });
  } catch (err) {
    sendError(res, err);
  }
});

app.post("/api/grade", async (req, res) => {
  const direction = req.body?.direction as Direction;
  const sourceText = String(req.body?.sourceText ?? "").trim();
  const studentTranslation = String(req.body?.studentTranslation ?? "");
  const referenceTranslation = req.body?.referenceTranslation
    ? String(req.body.referenceTranslation)
    : undefined;
  const difficulty = req.body?.difficulty as Difficulty | undefined;

  if (!DIRECTIONS.has(direction) || !sourceText) {
    res.status(400).json({
      ok: false,
      error: {
        code: "invalid_request",
        message: "direction and sourceText are required.",
      },
    });
    return;
  }

  try {
    const result = await gradeTranslation({
      direction,
      difficulty: difficulty && DIFFICULTIES.has(difficulty) ? difficulty : undefined,
      sourceText,
      studentTranslation,
      referenceTranslation,
    });
    res.json(result);
  } catch (err) {
    sendError(res, err);
  }
});

function sendError(res: express.Response, err: unknown) {
  const status = typeof err === "object" && err && "status" in err ? Number(err.status) : 500;
  const message = err instanceof Error ? err.message : "Unexpected error.";
  res.status(status || 500).json({
    ok: false,
    error: { code: status === 400 ? "invalid_request" : "tutor_failed", message },
  });
}

const port = Number(process.env.PORT) || 3000;
const server = app.listen(port, () => {
  console.log(`api listening on http://localhost:${port}`);
});
server.setTimeout(60_000);
