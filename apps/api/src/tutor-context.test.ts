import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";

const apiRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = join(apiRoot, "../..");
const tutorRoot = join(apiRoot, "tutor");

function read(path: string): string {
  return readFileSync(path, "utf8");
}

describe("tutor project bundled with the API", () => {
  it("ships the contract the SDK loads from apps/api", () => {
    for (const rel of [
      "AGENTS.md",
      ".cursor/skills/magister/SKILL.md",
      "agent/schemas/generate.request.json",
      "agent/schemas/generate.response.json",
      "agent/schemas/grade.request.json",
      "agent/schemas/grade.response.json",
      "agent/schemas/error.response.json",
    ]) {
      assert.equal(existsSync(join(tutorRoot, rel)), true, rel);
    }
  });

  it("matches the repo-root originals when this checkout is the monorepo", () => {
    const pairs = [
      ["AGENTS.md", "AGENTS.md"],
      [".cursor/skills/magister/SKILL.md", ".cursor/skills/magister/SKILL.md"],
    ];
    for (const [repoRel, tutorRel] of pairs) {
      const repoFile = join(repoRoot, repoRel);
      if (!existsSync(repoFile)) continue;
      assert.equal(read(join(tutorRoot, tutorRel)), read(repoFile), tutorRel);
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
