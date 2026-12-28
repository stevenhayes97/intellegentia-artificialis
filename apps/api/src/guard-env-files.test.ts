import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";

// .env files hold API keys, so a hook and the permission rules keep every agent out of them.

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const HOOK = join(repoRoot, ".claude/hooks/guard-env-files.mjs");
const settings = JSON.parse(readFileSync(join(repoRoot, ".claude/settings.json"), "utf8"));

const REFUSED = [
  "cat .env",
  "cat apps/api/.env",
  "cat 'apps/api/.env' | head -1",
  'cat .e"nv"',
  "cat apps/api/.env*",
  "cat .env.local",
  "source .env && npm test",
  "echo KEY=x >>.env",
  "node --env-file=.env script.mjs",
];

const ALLOWED = [
  "npm run dev:api",
  "npm test && git push",
  "node -e 'console.log(process.env.PORT)'",
  "grep -rn 'import.meta.env' apps/web/src",
  "ls .environment",
];

function runHook(input: string) {
  const result = spawnSync(process.execPath, [HOOK], { input, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

const call = (command: string, agent = {}) => JSON.stringify({ tool_name: "Bash", tool_input: { command }, ...agent });

describe("guard-env-files.mjs hook", () => {
  for (const command of REFUSED) {
    it(`refuses: ${command}`, () => {
      assert.equal(JSON.parse(runHook(call(command))).hookSpecificOutput.permissionDecision, "deny");
    });
  }

  for (const command of ALLOWED) {
    it(`allows: ${command}`, () => assert.equal(runHook(call(command)), ""));
  }

  it("holds subagents to the same rule", () => {
    const out = runHook(call("cat .env", { agent_id: "a1", agent_type: "sweeney" }));
    assert.equal(JSON.parse(out).hookSpecificOutput.permissionDecision, "deny");
  });

  it("is wired to Bash in .claude/settings.json", () => {
    const commands = settings.hooks.PreToolUse.filter((entry: { matcher: string }) => entry.matcher === "Bash")
      .flatMap((entry: { hooks: { command: string }[] }) => entry.hooks)
      .map((hook: { command: string }) => hook.command);
    assert.ok(commands.some((command: string) => command.includes("guard-env-files.mjs")));
  });

  // Checks that the file tools, which the hook does not see, are covered by deny rules.
  it("is backed by deny rules for Read and Edit", () => {
    for (const rule of ["Read(//**/.env)", "Read(//**/.env.*)", "Edit(//**/.env)", "Edit(//**/.env.*)"]) {
      assert.ok(settings.permissions.deny.includes(rule), rule);
    }
  });
});
