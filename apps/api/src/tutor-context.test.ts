import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { magisterOutputSchema, magisterRequest, magisterSystemPrompt } from "./magister-model.ts";

const apiRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = join(apiRoot, "../..");
const tutorRoot = join(apiRoot, "tutor");
const tutorRule = join(tutorRoot, ".cursor/rules/magister.mdc");

function read(path: string): string {
  return readFileSync(path, "utf8");
}

describe("tutor project bundled with the API", () => {
  // Checks that the tutor folder inside apps/api ships AGENTS.md, the magister rule and all request and response schemas.
  // The deployed API only has apps/api, so the prompt and schemas it sends to the model must live there.
  it("ships the contract the API sends from apps/api", () => {
    for (const rel of [
      "AGENTS.md",
      ".cursor/rules/magister.mdc",
      "agent/schemas/generate.request.json",
      "agent/schemas/generate.response.json",
      "agent/schemas/grade.request.json",
      "agent/schemas/grade.response.json",
      "agent/schemas/error.response.json",
    ]) {
      assert.equal(existsSync(join(tutorRoot, rel)), true, rel);
    }
  });

  // Checks that the tutor AGENTS.md introduces the model as Magister and does not call it a coding agent or auditor.
  // The repo-root AGENTS.md is for coding agents, and copying that framing into the tutor prompt would confuse the model's role.
  it("frames the tutor project as Magister, not a coding agent", () => {
    const agents = read(join(tutorRoot, "AGENTS.md"));
    assert.doesNotMatch(agents, /coding agent/i);
    assert.match(agents, /You are Magister/);
    assert.doesNotMatch(agents, /cursor agent|auditor/i);
  });

  // Checks that the system prompt is the tutor AGENTS.md followed by the magister rule body, without the rule's front matter.
  // This is exactly what the model is told, so missing sections or stray front matter like alwaysApply would change its behavior.
  it("sends AGENTS.md and the magister rule body as the system prompt", () => {
    const system = magisterSystemPrompt();
    assert.ok(system.startsWith(read(join(tutorRoot, "AGENTS.md")).trim()));
    assert.match(system, /\n## Generate\n/);
    assert.doesNotMatch(system, /alwaysApply/);
  });

  // Checks that generate and grade send the same system prompt, marked for caching, and that request text never appears in it.
  // Any per-request text in the system prompt would break the prompt cache, and every call would pay full price for the rules.
  it("caches the fixed system prompt and keeps per-request data out of it", () => {
    const generate = magisterRequest("generate", "generate request A", {});
    const grade = magisterRequest("grade", "grade request B", {});
    assert.deepEqual(generate.system, grade.system);
    const [block] = generate.system as Array<{ text: string; cache_control?: unknown }>;
    assert.deepEqual(block.cache_control, { type: "ephemeral" });
    assert.doesNotMatch(block.text, /request A|request B/);
  });

  // Checks that the tutor defaults to Claude Sonnet 5.6 at medium effort, and that MAGISTER_MODEL and MAGISTER_EFFORT override both.
  // The default sets cost and quality for every request, and operators need to change it without a code change.
  it("defaults to Claude Sonnet 5.6 at medium effort", () => {
    const request = magisterRequest("grade", "x", {});
    assert.equal(request.model, "claude-sonnet-5-6");
    assert.equal(request.output_config?.effort, "medium");
    const overridden = magisterRequest("grade", "x", { MAGISTER_MODEL: "claude-haiku-5-5", MAGISTER_EFFORT: "low" });
    assert.equal(overridden.model, "claude-haiku-5-5");
    assert.equal(overridden.output_config?.effort, "low");
  });

  // Checks that MAGISTER_GENERATE_MODEL and MAGISTER_GRADE_MODEL choose the model for one workflow, trimmed, and fall back to MAGISTER_MODEL or the default when blank.
  // Generating and grading may need different models, and a blank override must not send an empty model name.
  it("lets generate and grade use different models", () => {
    const env = {
      MAGISTER_MODEL: "claude-haiku-5-5",
      MAGISTER_GENERATE_MODEL: "claude-opus-5-6",
      MAGISTER_GRADE_MODEL: " claude-sonnet-5-6 ",
    };
    assert.equal(magisterRequest("generate", "x", env).model, "claude-opus-5-6");
    assert.equal(magisterRequest("grade", "x", env).model, "claude-sonnet-5-6");
    const onlyGenerate = {
      MAGISTER_MODEL: "claude-haiku-5-5",
      MAGISTER_GENERATE_MODEL: "claude-opus-5-6",
      MAGISTER_GRADE_MODEL: "",
    };
    assert.equal(magisterRequest("generate", "x", onlyGenerate).model, "claude-opus-5-6");
    assert.equal(magisterRequest("grade", "x", onlyGenerate).model, "claude-haiku-5-5");
    assert.equal(
      magisterRequest("grade", "x", { MAGISTER_GENERATE_MODEL: "claude-opus-5-6" }).model,
      "claude-sonnet-5-6",
    );
  });

  // Checks that the generate and grade output schemas leave out keywords structured outputs do not support (minimum, maxItems, $schema and similar), forbid extra properties, and require verdict for grades.
  // The API rejects schemas with unsupported keywords, and every tutor call would fail.
  it("builds structured-output schemas without unsupported keywords", () => {
    for (const workflow of ["generate", "grade"] as const) {
      const text = JSON.stringify(magisterOutputSchema(workflow));
      assert.doesNotMatch(text, /"(minimum|maximum|minItems|maxItems|\$schema|\$id)"/);
      assert.match(text, /"additionalProperties":false/);
    }
    const grade = magisterOutputSchema("grade") as { required: string[] };
    assert.ok(grade.required.includes("verdict"));
  });

  // Checks that the bundled magister rule matches what npm run tutor:sync builds from the skill, and that bundled schemas match agent/schemas, when those originals exist.
  // The skill and schemas are edited at the repo root, and this catches a forgotten sync before an out-of-date prompt ships.
  it("matches the repo-root originals when this checkout is the monorepo", async () => {
    const skillPath = join(repoRoot, ".cursor/skills/magister/SKILL.md");
    if (existsSync(skillPath)) {
      const syncScript = join(repoRoot, "scripts/sync-tutor-rules.mjs");
      const { buildTutorRule } = (await import(syncScript)) as {
        buildTutorRule: (skill: string) => string;
      };
      assert.equal(
        read(tutorRule),
        buildTutorRule(read(skillPath)),
        "apps/api/tutor/.cursor/rules/magister.mdc is out of date. Run: npm run tutor:sync",
      );
    }

    const schemaDir = join(repoRoot, "agent/schemas");
    if (!existsSync(schemaDir)) return;
    for (const name of readdirSync(schemaDir)) {
      assert.equal(read(join(tutorRoot, "agent/schemas", name)), read(join(schemaDir, name)), name);
    }
  });
});
