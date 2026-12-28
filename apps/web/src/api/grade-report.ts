import type { GradeReportPayload } from "../grade-report.ts";
import { isRecord } from "../json.ts";
import {
  apiBase,
  apiErrorOf,
  GENERIC_TUTOR_OFFLINE,
  GENERIC_TUTOR_UNAVAILABLE,
  invalidRequestMessage,
  rateLimitMessage,
  reportClientFetchFailure,
} from "./client.ts";

type GradeReportFailure = "not_configured" | "invalid_request" | "rate_limited" | "failed";

export type GradeReportResult =
  { ok: true; issueUrl: string; issueNumber: number } | { ok: false; code: GradeReportFailure; message: string };

function failure(code: GradeReportFailure, message: string): GradeReportResult {
  return { ok: false, code, message };
}

/** Files a grading dispute on GitHub (server) when configured. */
export async function fileGradeReport(payload: GradeReportPayload): Promise<GradeReportResult> {
  let response: Response;
  try {
    response = await fetch(`${apiBase()}/api/grade-report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    reportClientFetchFailure("/api/grade-report", err);
    return failure("failed", GENERIC_TUTOR_OFFLINE);
  }

  if (response.status === 429) return failure("rate_limited", await rateLimitMessage(response));

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    return failure("failed", GENERIC_TUTOR_UNAVAILABLE);
  }
  if (!isRecord(data)) return failure("failed", GENERIC_TUTOR_UNAVAILABLE);

  const { code, message } = apiErrorOf(data);
  if (response.status === 503 && data.ok === false && code === "not_configured") {
    return failure("not_configured", typeof message === "string" ? message : "Grade reporting is not configured.");
  }
  if (response.status === 400 && data.ok === false) {
    return failure("invalid_request", invalidRequestMessage(data, "Could not file this report."));
  }
  if (!response.ok || data.ok !== true) {
    return failure("failed", typeof message === "string" ? message : GENERIC_TUTOR_UNAVAILABLE);
  }
  if (typeof data.issueUrl !== "string" || typeof data.issueNumber !== "number") {
    return failure("failed", GENERIC_TUTOR_UNAVAILABLE);
  }
  return { ok: true, issueUrl: data.issueUrl, issueNumber: data.issueNumber };
}
