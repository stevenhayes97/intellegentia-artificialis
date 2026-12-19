#!/usr/bin/env node
/**
 * One-off: ensure the tutor-grading label exists. Uses GRADE_REPORT_GITHUB_TOKEN (or GITHUB_TOKEN).
 * Example: GRADE_REPORT_GITHUB_TOKEN=ghp_... node scripts/ensure-tutor-grading-label.mjs
 */

import {
  ensureGradeReportLabel,
  GRADE_REPORT_LABEL,
  readGradeReportRepo,
  readGradeReportToken,
} from "../apps/api/src/grade-report.ts";

const token = readGradeReportToken();
if (!token) {
  console.error("Set GRADE_REPORT_GITHUB_TOKEN (fine-scoped issues:write on the repo).");
  process.exit(1);
}

const repo = readGradeReportRepo();
const result = await ensureGradeReportLabel({ repo, token });

if (!result.ok) {
  console.error(result.message);
  process.exit(1);
}

console.log(`Label "${GRADE_REPORT_LABEL}" is ready on ${repo}.`);
