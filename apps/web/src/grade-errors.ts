export type GradeError = { span: string; issue: string; fix: string };

/** Human-readable Issues line for the tutor UI and grade reports. */
export function formatGradeErrorLine(error: GradeError): string {
  const spanPart = error.span ? `${error.span}: ` : "";
  if (error.fix.trim()) {
    return `${spanPart}${error.issue} → ${error.fix}`;
  }
  return `${spanPart}${error.issue}`;
}
