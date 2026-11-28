import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { magisterAgentOptions } from "./magister.ts";
import { auditorAgentOptions } from "./magister-audit.ts";

const apiRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = join(apiRoot, "../..");
const tutorRoot = join(apiRoot, "tutor");
const tutorRule = join(tutorRoot, ".cursor/rules/magister.mdc");

function read(path: string): string {
  return readFileSync(path, "utf8");
}

function withCursorKey<T>(fn: () => T): T {
  const previous = process.env.CURSOR_API_KEY;
  process.env.CURSOR_API_KEY = "test-key";
  try {
    return fn();
  } finally {
    if (previous === undefined) delete process.env.CURSOR_API_KEY;
    else process.env.CURSOR_API_KEY = previous;
  }
}

describe("tutor project bundled with the API", () => {
  it("ships the contract the SDK loads from apps/api", () => {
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
    assert.match(agents, /magister_auditor/);
  });

  it("always applies the magister rule (the agent has no tools to fetch it)", () => {
    assert.match(read(tutorRule), /^---\n[\s\S]*?alwaysApply: true\n[\s\S]*?---\n/);
  });

  it("loads the tutor project settings for the Magister and auditor agents", () => {
    withCursorKey(() => {
      assert.deepEqual(magisterAgentOptions().local?.settingSources, ["project"]);
      assert.deepEqual(auditorAgentOptions().local?.settingSources, ["project"]);
      assert.deepEqual(magisterAgentOptions().tools, []);
    });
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
