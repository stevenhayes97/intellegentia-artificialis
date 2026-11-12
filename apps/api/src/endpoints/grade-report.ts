import type { RequestHandler } from "express";
import { createGradeReportIssue, readGradeReportBody, readGradeReportRepo, readGradeReportToken } from "../grade-report.ts";
import { sendError } from "../validate.ts";

export const gradeReport: RequestHandler = async (req, res) => {
  let input;
  try {
    input = readGradeReportBody(req.body);
  } catch (err) {
    sendError(res, err);
    return;
  }

  const token = readGradeReportToken();
  if (!token) {
    res.status(503).json({
      ok: false,
      error: {
        code: "not_configured",
        message: "Grade reporting is not configured on this server (missing GRADE_REPORT_GITHUB_TOKEN).",
      },
    });
    return;
  }

  const repo = readGradeReportRepo();
  try {
    const result = await createGradeReportIssue(input, { repo, token });
    if (!result.ok) {
      res.status(result.code === "not_configured" ? 503 : 502).json({
        ok: false,
        error: { code: result.code, message: result.message },
      });
      return;
    }
    res.json({
      ok: true,
      issueUrl: result.issueUrl,
      issueNumber: result.issueNumber,
    });
  } catch (err) {
    sendError(res, err);
  }
};
