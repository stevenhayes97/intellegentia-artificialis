import type { Difficulty, Direction } from "./magister.ts";
import { readGrading, type Grading } from "./magister.ts";
import { findInputInjection, injectionRejectionMessage, offTaskReplyReason } from "./prompt-guard.ts";

export type GradeReportKind = "dispute" | "report";

export type GradeReportError = {
  span: string;
  issue: string;
  fix: string;
};

export type GradeReportSnapshot = {
  score: number;
  verdict: string;
  feedback: string;
  correctedTranslation: string;
  nuanceNotes: string[];
  errors: GradeReportError[];
};

export type GradeReportInput = {
  kind: GradeReportKind;
  direction: Direction;
  difficulty?: Difficulty;
  grading: Grading;
  sourceText: string;
  referenceTranslation: string;
  studentTranslation: string;
  sentenceId?: string;
  comment?: string;
  grade: GradeReportSnapshot;
};

const KINDS = new Set<GradeReportKind>(["dispute", "report"]);
const MAX_FIELD = 8000;
const MAX_COMMENT = 2000;
const MAX_TITLE_SOURCE = 72;

export const GRADE_REPORT_LABEL = "tutor-grading";

export function truncateField(value: string, max = MAX_FIELD): string {
  const trimmed = value.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1)}…`;
}

export function readGradeReportKind(raw: unknown): GradeReportKind {
  if (typeof raw !== "string" || !KINDS.has(raw as GradeReportKind)) {
    const err = new Error('kind must be "dispute" or "report".') as Error & { status: number };
    err.status = 400;
    throw err;
  }
  return raw as GradeReportKind;
}

export function readGradeReportSnapshot(raw: unknown): GradeReportSnapshot {
  if (!raw || typeof raw !== "object") {
    const err = new Error("grade snapshot is required.") as Error & { status: number };
    err.status = 400;
    throw err;
  }
  const value = raw as Record<string, unknown>;
  const score = Number(value.score);
  if (!Number.isFinite(score) || score < 0 || score > 10) {
    const err = new Error("grade.score must be an integer from 0 to 10.") as Error & { status: number };
    err.status = 400;
    throw err;
  }
  const verdict = typeof value.verdict === "string" ? value.verdict.trim() : "";
  const feedback = typeof value.feedback === "string" ? value.feedback : "";
  const correctedTranslation =
    typeof value.correctedTranslation === "string" ? value.correctedTranslation : "";
  const nuanceNotes = Array.isArray(value.nuanceNotes)
    ? value.nuanceNotes.filter((n): n is string => typeof n === "string")
    : [];
  const errors = Array.isArray(value.errors)
    ? value.errors.flatMap((item) => {
        if (!item || typeof item !== "object") return [];
        const row = item as Record<string, unknown>;
        const span = typeof row.span === "string" ? row.span : "";
        const issue = typeof row.issue === "string" ? row.issue : "";
        const fix = typeof row.fix === "string" ? row.fix : "";
        if (!span && !issue && !fix) return [];
        return [{ span, issue, fix }];
      })
    : [];
  if (!verdict) {
    const err = new Error("grade.verdict is required.") as Error & { status: number };
    err.status = 400;
    throw err;
  }
  return {
    score: Math.trunc(score),
    verdict,
    feedback,
    correctedTranslation,
    nuanceNotes,
    errors,
  };
}

export function readGradeReportBody(body: unknown): GradeReportInput {
  if (!body || typeof body !== "object") {
    const err = new Error("Body must be JSON.") as Error & { status: number };
    err.status = 400;
    throw err;
  }
  const raw = body as Record<string, unknown>;
  const direction = raw.direction;
  if (direction !== "en-la" && direction !== "la-en") {
    const err = new Error("direction must be en-la or la-en.") as Error & { status: number };
    err.status = 400;
    throw err;
  }
  const sourceText = truncateField(String(raw.sourceText ?? ""));
  if (!sourceText) {
    const err = new Error("sourceText is required.") as Error & { status: number };
    err.status = 400;
    throw err;
  }
  const studentTranslation = truncateField(String(raw.studentTranslation ?? ""), MAX_FIELD);
  if (!studentTranslation.trim()) {
    const err = new Error("studentTranslation is required.") as Error & { status: number };
    err.status = 400;
    throw err;
  }
  const referenceTranslation = truncateField(String(raw.referenceTranslation ?? ""));
  const kind = readGradeReportKind(raw.kind);
  const grading = readGrading(raw.grading);
  const grade = readGradeReportSnapshot(raw.grade);
  const difficulty =
    raw.difficulty === "beginner" ||
    raw.difficulty === "elementary" ||
    raw.difficulty === "intermediate" ||
    raw.difficulty === "upper-intermediate" ||
    raw.difficulty === "advanced"
      ? raw.difficulty
      : undefined;
  const sentenceId =
    typeof raw.sentenceId === "string" && raw.sentenceId.trim() ? raw.sentenceId.trim().slice(0, 120) : undefined;
  const comment =
    typeof raw.comment === "string" && raw.comment.trim()
      ? truncateField(raw.comment, MAX_COMMENT)
      : undefined;

  // Disputes become GitHub issues that a Claude workflow reads. Reject text that tries to
  // instruct that agent, and grade snapshots the tutor could never have produced.
  const injected = findInputInjection({ sourceText, studentTranslation, referenceTranslation, comment });
  if (injected) {
    const err = new Error(injectionRejectionMessage(injected.field)) as Error & { status: number };
    err.status = 400;
    throw err;
  }
  if (offTaskReplyReason(grade)) {
    const err = new Error("grade snapshot does not look like a tutor grade.") as Error & { status: number };
    err.status = 400;
    throw err;
  }

  return {
    kind,
    direction,
    difficulty,
    grading,
    sourceText,
    referenceTranslation,
    studentTranslation: studentTranslation.trim(),
    sentenceId,
    comment,
    grade,
  };
}

const DIRECTION_LABEL: Record<Direction, string> = {
  "en-la": "English → Latin",
  "la-en": "Latin → English",
};

const KIND_LABEL: Record<GradeReportKind, string> = {
  dispute: "Dispute grade",
  report: "Report grading issue",
};

export function gradeReportTitle(input: GradeReportInput): string {
  const preview = input.sourceText.replace(/\s+/g, " ").slice(0, MAX_TITLE_SOURCE);
  const ellipsis = input.sourceText.length > MAX_TITLE_SOURCE ? "…" : "";
  return `${KIND_LABEL[input.kind]}: ${preview}${ellipsis}`;
}

function formatErrors(errors: GradeReportError[]): string {
  if (errors.length === 0) return "_None listed._\n";
  return (
    errors
      .map((e) => {
        const arrow = e.fix.trim() ? ` → ${e.fix}` : "";
        return e.span ? `- **${e.span}**: ${e.issue}${arrow}` : `- ${e.issue}${arrow}`;
      })
      .join("\n") + "\n"
  );
}

function formatNotes(notes: string[]): string {
  if (notes.length === 0) return "_None._\n";
  return notes.map((n) => `- ${n}`).join("\n") + "\n";
}

export function gradeReportBody(input: GradeReportInput): string {
  const lines: string[] = [
    `### ${KIND_LABEL[input.kind]}`,
    "",
    "_Filed from the Sentences tab. This is a tutor grading dispute, not a dictionary data fix or an app bug._",
    "",
    "| Field | Value |",
    "| --- | --- |",
    `| Direction | ${DIRECTION_LABEL[input.direction]} |`,
    `| Difficulty | ${input.difficulty ?? "-"} |`,
    `| Grading mode | ${input.grading === "literal" ? "Strict (literal)" : "Lenient (loose)"} |`,
    `| Sentence id | ${input.sentenceId ?? "-"} |`,
    `| Verdict | ${input.grade.verdict} |`,
    `| Score | ${input.grade.score} / 10 |`,
    "",
    "#### Source sentence",
    "```",
    input.sourceText,
    "```",
    "",
    "#### Student translation",
    "```",
    input.studentTranslation,
    "```",
    "",
    "#### Reference translation (answer key used for grading)",
    "```",
    input.referenceTranslation || "-",
    "```",
    "",
    "#### Tutor feedback",
    input.grade.feedback || "_Empty._",
    "",
    "#### Model answer (corrected translation)",
    "```",
    input.grade.correctedTranslation || "-",
    "```",
    "",
    "#### Issues flagged",
    formatErrors(input.grade.errors),
    "#### Nuance notes",
    formatNotes(input.grade.nuanceNotes),
  ];

  if (input.comment) {
    lines.push("#### Reporter comment", "", input.comment, "");
  }

  lines.push(
    "---",
    "",
    "**Maintainers:** label `tutor-grading`. For Lewis & Short entry fixes use a dictionary issue; for UI/API defects use `bug`.",
  );

  return lines.join("\n");
}

export function readGradeReportRepo(env: NodeJS.ProcessEnv = process.env): string {
  return (env.GRADE_REPORT_GITHUB_REPO ?? "stevenhayes97/intellegentia-artificialis").trim();
}

export function readGradeReportToken(env: NodeJS.ProcessEnv = process.env): string | null {
  const token = env.GRADE_REPORT_GITHUB_TOKEN?.trim() || env.GITHUB_TOKEN?.trim();
  return token || null;
}

export type CreateGradeReportIssueResult =
  | { ok: true; issueUrl: string; issueNumber: number }
  | { ok: false; code: "not_configured" | "github_failed"; message: string };

const GRADE_REPORT_LABEL_DESCRIPTION = "Grading dispute or tutor feedback from the Sentences UI";
const GRADE_REPORT_LABEL_COLOR = "FBCA04";

function githubApiHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "Content-Type": "application/json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "intellegentia-artificialis-grade-report",
  };
}

/** Creates `tutor-grading` when missing; idempotent if the label already exists. */
export async function ensureGradeReportLabel(options: {
  repo: string;
  token: string;
  fetchImpl?: typeof fetch;
}): Promise<{ ok: true } | { ok: false; message: string }> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const [owner, repo] = options.repo.split("/");
  if (!owner || !repo) {
    return { ok: false, message: "Invalid GitHub repository slug." };
  }

  const getRes = await fetchImpl(
    `https://api.github.com/repos/${owner}/${repo}/labels/${encodeURIComponent(GRADE_REPORT_LABEL)}`,
    {
      method: "GET",
      headers: githubApiHeaders(options.token),
    },
  );
  if (getRes.ok) {
    return { ok: true };
  }
  if (getRes.status !== 404) {
    const text = await getRes.text();
    return { ok: false, message: `GitHub returned ${getRes.status} checking label: ${text.slice(0, 200)}` };
  }

  const createRes = await fetchImpl(`https://api.github.com/repos/${owner}/${repo}/labels`, {
    method: "POST",
    headers: githubApiHeaders(options.token),
    body: JSON.stringify({
      name: GRADE_REPORT_LABEL,
      description: GRADE_REPORT_LABEL_DESCRIPTION,
      color: GRADE_REPORT_LABEL_COLOR,
    }),
  });

  if (createRes.status === 201 || createRes.status === 422) {
    return { ok: true };
  }

  const text = await createRes.text();
  return { ok: false, message: `GitHub returned ${createRes.status} creating label: ${text.slice(0, 200)}` };
}

export async function createGradeReportIssue(
  input: GradeReportInput,
  options: {
    repo: string;
    token: string;
    fetchImpl?: typeof fetch;
  },
): Promise<CreateGradeReportIssueResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const [owner, repo] = options.repo.split("/");
  if (!owner || !repo) {
    return { ok: false, code: "github_failed", message: "Invalid GitHub repository slug." };
  }

  const labelReady = await ensureGradeReportLabel(options);
  if (!labelReady.ok) {
    return { ok: false, code: "github_failed", message: labelReady.message };
  }

  const res = await fetchImpl(`https://api.github.com/repos/${owner}/${repo}/issues`, {
    method: "POST",
    headers: githubApiHeaders(options.token),
    body: JSON.stringify({
      title: gradeReportTitle(input),
      body: gradeReportBody(input),
      labels: [GRADE_REPORT_LABEL],
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    return {
      ok: false,
      code: "github_failed",
      message: `GitHub returned ${res.status}: ${text.slice(0, 300)}`,
    };
  }

  const data = (await res.json()) as { html_url?: string; number?: number };
  if (!data.html_url || typeof data.number !== "number") {
    return { ok: false, code: "github_failed", message: "GitHub response missing issue URL." };
  }

  return { ok: true, issueUrl: data.html_url, issueNumber: data.number };
}
