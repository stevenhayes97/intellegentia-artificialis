import { fail } from "./errors.ts";
import { asRecord, stringItems } from "./json-values.ts";
import { readGrading } from "./magister.ts";
import { findInputInjection, injectionRejectionMessage, offTaskReplyReason } from "./prompt-guard.ts";
import type { Difficulty, Direction, GradeError, Grading } from "./tutor-types.ts";
import { DIFFICULTIES } from "./validate.ts";

export type GradeReportKind = "dispute" | "report";

export type GradeReportSnapshot = {
  score: number;
  verdict: string;
  feedback: string;
  correctedTranslation: string;
  nuanceNotes: string[];
  errors: GradeError[];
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
    fail('kind must be "dispute" or "report".', 400);
  }
  return raw as GradeReportKind;
}

/** The string as sent, or "" for anything else. */
function textOrEmpty(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function readSnapshotErrors(value: unknown): GradeError[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      const row = asRecord(item);
      return { span: textOrEmpty(row?.span), issue: textOrEmpty(row?.issue), fix: textOrEmpty(row?.fix) };
    })
    .filter(({ span, issue, fix }) => span || issue || fix);
}

export function readGradeReportSnapshot(raw: unknown): GradeReportSnapshot {
  const value = asRecord(raw);
  if (!value) fail("grade snapshot is required.", 400);
  const score = Number(value.score);
  if (!Number.isFinite(score) || score < 0 || score > 10) {
    fail("grade.score must be an integer from 0 to 10.", 400);
  }
  const verdict = textOrEmpty(value.verdict).trim();
  if (!verdict) fail("grade.verdict is required.", 400);
  return {
    score: Math.trunc(score),
    verdict,
    feedback: textOrEmpty(value.feedback),
    correctedTranslation: textOrEmpty(value.correctedTranslation),
    nuanceNotes: stringItems(value.nuanceNotes),
    errors: readSnapshotErrors(value.errors),
  };
}

export function readGradeReportBody(body: unknown): GradeReportInput {
  const raw = asRecord(body);
  if (!raw) fail("Body must be JSON.", 400);
  const direction = raw.direction;
  if (direction !== "en-la" && direction !== "la-en") {
    fail("direction must be en-la or la-en.", 400);
  }
  const sourceText = truncateField(String(raw.sourceText ?? ""));
  if (!sourceText) {
    fail("sourceText is required.", 400);
  }
  const studentTranslation = truncateField(String(raw.studentTranslation ?? ""), MAX_FIELD);
  if (!studentTranslation.trim()) {
    fail("studentTranslation is required.", 400);
  }
  const referenceTranslation = truncateField(String(raw.referenceTranslation ?? ""));
  const kind = readGradeReportKind(raw.kind);
  const grading = readGrading(raw.grading);
  const grade = readGradeReportSnapshot(raw.grade);
  const difficulty = DIFFICULTIES.has(raw.difficulty as Difficulty) ? (raw.difficulty as Difficulty) : undefined;
  const sentenceId =
    typeof raw.sentenceId === "string" && raw.sentenceId.trim() ? raw.sentenceId.trim().slice(0, 120) : undefined;
  const comment =
    typeof raw.comment === "string" && raw.comment.trim() ? truncateField(raw.comment, MAX_COMMENT) : undefined;

  // Disputes become GitHub issues that a Claude workflow reads. Reject text that tries to
  // instruct that agent, and grade snapshots the tutor could never have produced.
  const injected = findInputInjection({ sourceText, studentTranslation, referenceTranslation, comment });
  if (injected) {
    fail(injectionRejectionMessage(injected.field), 400);
  }
  if (offTaskReplyReason(grade)) {
    fail("grade snapshot does not look like a tutor grade.", 400);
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

function formatErrors(errors: GradeError[]): string {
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
