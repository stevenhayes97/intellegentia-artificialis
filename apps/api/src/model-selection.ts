import type { ModelParameterValue, ModelSelection } from "@cursor/sdk";

export const REASONING_EFFORT_SUFFIX = /^(.+)-(low|medium|high|xhigh|max)$/;

const FAST_MODEL_SUFFIX = /-fast$/;

function splitReasoningEffortSuffix(name: string): { id: string; params: ModelParameterValue[] } {
  const match = REASONING_EFFORT_SUFFIX.exec(name);
  if (!match) return { id: name, params: [] };
  return { id: match[1], params: [{ id: "reasoning_effort", value: match[2] }] };
}

/** Human-readable model label for logs (not sent to the Cursor API). */
export function modelSelectionLabel(selection: ModelSelection): string {
  let label = selection.id;
  const effort = selection.params?.find((p) => p.id === "reasoning_effort")?.value;
  if (effort) label += `-${effort}`;
  if (selection.params?.some((p) => p.id === "fast" && p.value === "true")) label += "+fast";
  return label;
}

/** Cursor model id + params for the primary Magister agent (default Grok 4.7 with fast mode on). */
export function magisterModelSelection(): ModelSelection {
  let name = process.env.MAGISTER_MODEL?.trim() || "grok-4.7";
  let enableFast = process.env.MAGISTER_FAST !== "0";

  if (FAST_MODEL_SUFFIX.test(name)) {
    name = name.replace(FAST_MODEL_SUFFIX, "");
    enableFast = true;
  }

  const { id, params } = splitReasoningEffortSuffix(name);
  if (enableFast) params.push({ id: "fast", value: "true" });
  return params.length ? { id, params } : { id };
}
