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

  it("frames the tutor project as Magister, not a coding agent", () => {
    const agents = read(join(tutorRoot, "AGENTS.md"));
    assert.doesNotMatch(agents, /coding agent/i);
    assert.match(agents, /You are Magister/);
    assert.doesNotMatch(agents, /cursor agent|auditor/i);
  });

  it("sends AGENTS.md and the magister rule body as the system prompt", () => {
    const system = magisterSystemPrompt();
    assert.ok(system.startsWith(read(join(tutorRoot, "AGENTS.md")).trim()));
    assert.match(system, /\n## Generate\n/);
    assert.doesNotMatch(system, /alwaysApply/);
  });

  it("caches the fixed system prompt and keeps per-request data out of it", () => {
    const generate = magisterRequest("generate", "generate request A", {});
    const grade = magisterRequest("grade", "grade request B", {});
    assert.deepEqual(generate.system, grade.system);
    const [block] = generate.system as Array<{ text: string; cache_control?: unknown }>;
    assert.deepEqual(block.cache_control, { type: "ephemeral" });
    assert.doesNotMatch(block.text, /request A|request B/);
  });

  it("defaults to Claude Sonnet 5.5 at low effort", () => {
    const request = magisterRequest("grade", "x", {});
    assert.equal(request.model, "claude-sonnet-5-5");
    assert.equal(request.output_config?.effort, "low");
    const overridden = magisterRequest("grade", "x", { MAGISTER_MODEL: "claude-haiku-5-5", MAGISTER_EFFORT: "medium" });
    assert.equal(overridden.model, "claude-haiku-5-5");
    assert.equal(overridden.output_config?.effort, "medium");
  });

  it("lets generate and grade use different models", () => {
    const env = {
      MAGISTER_MODEL: "claude-haiku-5-5",
      MAGISTER_GENERATE_MODEL: "claude-opus-5-5",
      MAGISTER_GRADE_MODEL: " claude-sonnet-5-5 ",
    };
    assert.equal(magisterRequest("generate", "x", env).model, "claude-opus-5-5");
    assert.equal(magisterRequest("grade", "x", env).model, "claude-sonnet-5-5");
    const onlyGenerate = { MAGISTER_MODEL: "claude-haiku-5-5", MAGISTER_GENERATE_MODEL: "claude-opus-5-5", MAGISTER_GRADE_MODEL: "" };
    assert.equal(magisterRequest("generate", "x", onlyGenerate).model, "claude-opus-5-5");
    assert.equal(magisterRequest("grade", "x", onlyGenerate).model, "claude-haiku-5-5");
    assert.equal(magisterRequest("grade", "x", { MAGISTER_GENERATE_MODEL: "claude-opus-5-5" }).model, "claude-sonnet-5-5");
  });

  it("builds structured-output schemas without unsupported keywords", () => {
    for (const workflow of ["generate", "grade"] as const) {
      const text = JSON.stringify(magisterOutputSchema(workflow));
      assert.doesNotMatch(text, /"(minimum|maximum|minItems|maxItems|\$schema|\$id)"/);
      assert.match(text, /"additionalProperties":false/);
    }
    const grade = magisterOutputSchema("grade") as { required: string[] };
    assert.ok(grade.required.includes("verdict"));
  });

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
      assert.equal(
        read(join(tutorRoot, "agent/schemas", name)),
        read(join(schemaDir, name)),
        name,
      );
    }
  });
});
