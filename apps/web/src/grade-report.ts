import { formatGradeErrorLine } from "./grade-errors.ts";
import { GITHUB_REPO } from "./project.ts";

export type GradeReportKind = "dispute" | "report";
export type GradeReportDirection = "en-la" | "la-en";
export type GradeReportDifficulty = "beginner" | "elementary" | "intermediate" | "advanced" | "expert";
export type GradeReportGrading = "literal" | "loose";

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

/** What was graded: the sentence, the answer key, and the student's translation. */
export type GradedAttempt = {
  direction: GradeReportDirection;
  difficulty: GradeReportDifficulty;
  grading: GradeReportGrading;
  sourceText: string;
  referenceTranslation: string;
  studentTranslation: string;
  sentenceId?: string;
};

export type GradeReportPayload = GradedAttempt & {
  kind: GradeReportKind;
  comment?: string;
  grade: GradeReportSnapshot;
};

const DIRECTION_LABEL: Record<GradeReportDirection, string> = {
  "en-la": "English → Latin",
  "la-en": "Latin → English",
};

const KIND_LABEL: Record<GradeReportKind, string> = {
  dispute: "Dispute grade",
  report: "Report grading issue",
};

function formatErrors(errors: GradeReportError[]): string {
  if (errors.length === 0) return "_None listed._\n";
  return (
    errors
      .map((e) => {
        const line = formatGradeErrorLine(e);
        const spanPrefix = e.span ? `**${e.span}**: ` : "";
        const body = line.startsWith(`${e.span}: `) ? line.slice(e.span.length + 2) : line;
        return `- ${spanPrefix}${body}`;
      })
      .join("\n") + "\n"
  );
}

function formatNotes(notes: string[]): string {
  if (notes.length === 0) return "_None._\n";
  return notes.map((n) => `- ${n}`).join("\n") + "\n";
}

export function gradeReportTitle(kind: GradeReportKind, sourceText: string): string {
  const preview = sourceText.replace(/\s+/g, " ").slice(0, 72);
  const ellipsis = sourceText.length > 72 ? "…" : "";
  return `${KIND_LABEL[kind]}: ${preview}${ellipsis}`;
}

export function gradeReportMarkdown(payload: GradeReportPayload): string {
  const lines: string[] = [
    `### ${KIND_LABEL[payload.kind]}`,
    "",
    "_Filed from the Sentences tab. This is a tutor grading dispute, not a dictionary data fix or an app bug._",
    "",
    "| Field | Value |",
    "| --- | --- |",
    `| Direction | ${DIRECTION_LABEL[payload.direction]} |`,
    `| Difficulty | ${payload.difficulty} |`,
    `| Grading mode | ${payload.grading === "literal" ? "Strict (literal)" : "Lenient (loose)"} |`,
    `| Sentence id | ${payload.sentenceId ?? "-"} |`,
    `| Verdict | ${payload.grade.verdict} |`,
    `| Score | ${payload.grade.score} / 10 |`,
    "",
    "#### Source sentence",
    "```",
    payload.sourceText,
    "```",
    "",
    "#### Student translation",
    "```",
    payload.studentTranslation,
    "```",
    "",
    "#### Reference translation (answer key used for grading)",
    "```",
    payload.referenceTranslation || "-",
    "```",
    "",
    "#### Tutor feedback",
    payload.grade.feedback || "_Empty._",
    "",
    "#### Model answer (corrected translation)",
    "```",
    payload.grade.correctedTranslation || "-",
    "```",
    "",
    "#### Issues flagged",
    formatErrors(payload.grade.errors),
    "#### Nuance notes",
    formatNotes(payload.grade.nuanceNotes),
  ];

  if (payload.comment?.trim()) {
    lines.push("#### Reporter comment", "", payload.comment.trim(), "");
  }

  lines.push(
    "---",
    "",
    "**Maintainers:** label `tutor-grading`. For Lewis & Short entry fixes use a dictionary issue; for UI/API defects use `bug`.",
  );

  return lines.join("\n");
}

/** Opens GitHub issue composer when the API cannot file automatically. */
export function gradeReportDraftUrl(payload: GradeReportPayload): string {
  const params = new URLSearchParams();
  params.set("title", gradeReportTitle(payload.kind, payload.sourceText));
  params.set("body", gradeReportMarkdown(payload));
  params.set("labels", "tutor-grading");
  return `https://github.com/${GITHUB_REPO}/issues/new?${params.toString()}`;
}
