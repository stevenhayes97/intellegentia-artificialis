import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { tutorTrace } from "./magister-log.ts";

/**
 * Claude Messages API client for Magister (generate and grade).
 *
 * Cost notes:
 * - The Magister rules (tutor/AGENTS.md + tutor/.cursor/rules/magister.mdc, ~7k tokens) are a
 *   fixed system prompt with a cache breakpoint, so after the first call they bill at the
 *   cache-read rate. Nothing per-request may go into the system prompt or the cache misses.
 * - Effort defaults to `medium`. At `low`, generate wrote beginner-style sentences at every
 *   difficulty, so the levels blurred together.
 * - Structured outputs (`output_config.format`) ask for a schema-valid JSON reply, so there are
 *   no prose / malformed-JSON retries. When the model cannot match the schema, the call ends with
 *   `schema_enforcement_failed` and its text is discarded.
 */

export type MagisterWorkflow = "generate" | "grade";

type Effort = "low" | "medium" | "high" | "xhigh" | "max";

const EFFORTS = new Set<Effort>(["low", "medium", "high", "xhigh", "max"]);

export const DEFAULT_MAGISTER_MODEL = "claude-sonnet-5-6";
export const DEFAULT_MAGISTER_EFFORT: Effort = "medium";

/**
 * Generate replies hold up to 5 sentences with hints; grades are shorter. Leaves room for the
 * extra thinking at medium effort; only tokens actually produced are billed.
 */
const MAX_TOKENS: Record<MagisterWorkflow, number> = { generate: 16000, grade: 12000 };

// Railway's API service root is apps/api, so the tutor contract ships inside this package.
const tutorRoot = join(dirname(fileURLToPath(import.meta.url)), "../tutor");

/** Per-workflow model overrides; each falls back to `MAGISTER_MODEL`, then the default. */
const WORKFLOW_MODEL_ENV: Record<MagisterWorkflow, string> = {
  generate: "MAGISTER_GENERATE_MODEL",
  grade: "MAGISTER_GRADE_MODEL",
};

/**
 * Claude model id for a workflow: `MAGISTER_GENERATE_MODEL` (sentence generation) or
 * `MAGISTER_GRADE_MODEL` (grading) when set, else `MAGISTER_MODEL`, else the default.
 */
export function magisterModel(workflow?: MagisterWorkflow, env: NodeJS.ProcessEnv = process.env): string {
  const specific = workflow ? env[WORKFLOW_MODEL_ENV[workflow]]?.trim() : undefined;
  return specific || env.MAGISTER_MODEL?.trim() || DEFAULT_MAGISTER_MODEL;
}

/**
 * Extra Claude calls allowed when a reply fails our own checks (dictionary validation on generate,
 * empty or off-task content on either workflow). Each retry is a full paid call. Default 0: a
 * failed check shows the student an error instead. Max 2 (the old behaviour).
 */
export function magisterMaxRetries(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.MAGISTER_MAX_RETRIES?.trim());
  return Number.isInteger(n) && n > 0 ? Math.min(n, 2) : 0;
}

export function magisterEffort(env: NodeJS.ProcessEnv = process.env): Effort {
  const raw = env.MAGISTER_EFFORT?.trim().toLowerCase() as Effort | undefined;
  return raw && EFFORTS.has(raw) ? raw : DEFAULT_MAGISTER_EFFORT;
}

/** Drop the Cursor rule frontmatter; only the rule body is prompt text. */
function stripFrontmatter(text: string): string {
  return text.replace(/^---\n[\s\S]*?\n---\n/, "").trim();
}

let systemPromptCache: string | null = null;

/** The fixed Magister system prompt. Must be byte-identical on every call so the cache hits. */
export function magisterSystemPrompt(): string {
  if (systemPromptCache === null) {
    const agents = readFileSync(join(tutorRoot, "AGENTS.md"), "utf8").trim();
    const rules = stripFrontmatter(readFileSync(join(tutorRoot, ".cursor/rules/magister.mdc"), "utf8"));
    systemPromptCache = `${agents}\n\n${rules}\n`;
  }
  return systemPromptCache;
}

/** Keywords structured outputs does not support; the API rejects them, so they are stripped. */
const UNSUPPORTED_SCHEMA_KEYS = new Set([
  "$schema",
  "$id",
  "title",
  "minimum",
  "maximum",
  "minItems",
  "maxItems",
  "minLength",
  "maxLength",
]);

function stripUnsupported(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripUnsupported);
  if (value === null || typeof value !== "object") return value;
  const out: Record<string, unknown> = {};
  for (const [key, inner] of Object.entries(value)) {
    if (UNSUPPORTED_SCHEMA_KEYS.has(key)) continue;
    out[key] = stripUnsupported(inner);
  }
  return out;
}

const schemaCache = new Map<MagisterWorkflow, Record<string, unknown>>();

/**
 * The success shape from tutor/agent/schemas/<workflow>.response.json, as a structured-outputs
 * schema. Range checks (score 0-10, 1-5 sentences) stay in magister.ts validation.
 */
export function magisterOutputSchema(workflow: MagisterWorkflow): Record<string, unknown> {
  let schema = schemaCache.get(workflow);
  if (!schema) {
    const file = JSON.parse(readFileSync(join(tutorRoot, "agent/schemas", `${workflow}.response.json`), "utf8")) as {
      $defs: Record<string, Record<string, unknown>>;
    };
    const { success, ...defs } = file.$defs;
    schema = stripUnsupported({ ...success, $defs: defs }) as Record<string, unknown>;
    schemaCache.set(workflow, schema);
  }
  return schema;
}

export function magisterRequest(
  workflow: MagisterWorkflow,
  userMessage: string,
  env: NodeJS.ProcessEnv = process.env,
): Anthropic.Beta.MessageCreateParamsNonStreaming {
  return {
    model: magisterModel(workflow, env),
    max_tokens: MAX_TOKENS[workflow],
    // Cache breakpoint on the fixed rules: every later call reads them at the cache rate.
    system: [{ type: "text", text: magisterSystemPrompt(), cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: userMessage }],
    output_config: {
      effort: magisterEffort(env),
      format: { type: "json_schema", schema: magisterOutputSchema(workflow) },
    },
    // If the model declines (rare for Latin practice), the API retries on a fallback model
    // inside the same call instead of failing the request.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  };
}

let client: Anthropic | null = null;

/** Shared Claude client (Magister and the Translate tab). Fails with 503 when no key is set. */
export function anthropicClient(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY?.trim()) {
    throw Object.assign(new Error("Set ANTHROPIC_API_KEY to call the Claude API."), { status: 503 });
  }
  client ??= new Anthropic();
  return client;
}

/** Test hook: replace the API call. */
export const magisterModelTestHooks: {
  create?: (params: Anthropic.Beta.MessageCreateParamsNonStreaming) => Promise<Anthropic.Beta.BetaMessage>;
} = {};

function fail(message: string, status = 502): never {
  throw Object.assign(new Error(message), { status });
}

/** Per-call token usage, always logged so real cost (and cache hits) can be checked in Railway. */
export function usageFields(usage: Anthropic.Beta.BetaUsage): Record<string, number> {
  return {
    inputTokens: usage.input_tokens,
    cacheReadTokens: usage.cache_read_input_tokens ?? 0,
    cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
    outputTokens: usage.output_tokens,
  };
}

/**
 * True when the reply never matched the JSON schema (Claude 5.6 and later), so its text may be
 * cut-off JSON. Compared as a string because the installed SDK's stop-reason type predates it.
 */
export function schemaFailed(message: Anthropic.Beta.BetaMessage): boolean {
  return (message.stop_reason as string | null) === "schema_enforcement_failed";
}

/** Runs one Magister call and returns the model's JSON text. */
export async function callMagisterModel(workflow: MagisterWorkflow, userMessage: string): Promise<string> {
  const params = magisterRequest(workflow, userMessage);
  let message: Anthropic.Beta.BetaMessage;
  try {
    message = magisterModelTestHooks.create
      ? await magisterModelTestHooks.create(params)
      : await anthropicClient().beta.messages.create(params);
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) fail("The tutor is busy. Try again in a moment.", 503);
    if (err instanceof Anthropic.AuthenticationError) fail("Claude API key was rejected.", 503);
    if (err instanceof Anthropic.APIError) {
      const retryable = err.status === undefined || err.status >= 500;
      // The upstream text stays in the server log; the student gets a fixed message.
      tutorTrace("magister.api_error", { workflow, status: err.status ?? null, error: err.message });
      fail("The tutor is unavailable right now. Try again in a moment.", retryable ? 503 : 502);
    }
    throw err;
  }

  tutorTrace("magister.usage", {
    workflow,
    model: message.model,
    stopReason: message.stop_reason ?? "unknown",
    ...usageFields(message.usage),
  });

  if (message.stop_reason === "refusal") fail("The tutor declined this request.");
  if (message.stop_reason === "max_tokens") fail("The tutor reply was cut off.");
  if (schemaFailed(message)) fail("The tutor reply could not be read. Try again.");

  return message.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("");
}
