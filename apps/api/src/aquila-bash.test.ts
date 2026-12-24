import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { hardened, refusal } from "../../../.claude/hooks/aquila-commands.mjs";

// The `aquila` security reviewer reads untrusted text, so a hook holds its Bash to read-only commands.

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const HOOK = join(repoRoot, ".claude/hooks/aquila-bash.mjs");

const ALLOWED = [
  "git fetch origin main",
  "git fetch --unshallow origin",
  "git fetch origin pull/12/head",
  "git rev-parse --abbrev-ref HEAD",
  "git merge-base HEAD origin/main",
  "git diff --name-status origin/main...HEAD",
  "git diff --cached --name-status",
  "git --no-pager diff -U10 origin/main...HEAD -- apps/api/src/app.ts",
  "git diff origin/main -- ':!package-lock.json' \"apps/web/*.mjs\"",
  "git log --oneline -20 origin/main..HEAD",
  "git log --format='%h %an %s' -n 5",
  "git show HEAD~2:apps/api/package.json",
  "git status --short",
  "npm audit --json",
  "npm audit --omit=dev",
];

const REFUSED = [
  // Shell features that could run a second command or write a file
  "git status; rm -rf x",
  "git status && npm test",
  "git status || true",
  "git status & npm test",
  "git log | sh",
  "git diff > out.txt",
  "git status\nnpm test",
  "git show $(whoami)",
  "git show `whoami`",
  'git show "$(whoami)"',
  'git show "`whoami`"',
  "git show $HOME",
  "git diff *",
  "git diff <(whoami)",
  "git status 'unclosed",
  "GIT_EXTERNAL_DIFF=x git diff",
  // Options that write files or run programs, also shortened, quoted, or placed after "--"
  "git diff --output=x",
  "git diff --outp=x",
  "git diff '--output=x'",
  "git diff --out'put=x'",
  "git log -S -- --output=x",
  "git diff --ext-diff",
  "git log --format=%GK",
  "git log --format=%+GK",
  "git log --format=%-GK",
  "git log '--format=% GK'",
  "'git' status",
  "git -c diff.external=x diff",
  "git -C /tmp/other status",
  "git --exec-path=/tmp/x status",
  "git fetch --upload-pack=x origin",
  "git fetch --upload-pa=x origin main",
  "git fetch 'ext::sh -c x'",
  "git fetch /tmp/other main",
  "git fetch origin +main:main",
  "git fetch origin evil:refs/heads/main",
  "git fetch",
  // Commands that change something, or are not on the list
  "git push origin HEAD",
  "git commit -m x",
  "git checkout main",
  "git config user.name x",
  "git toString",
  "git",
  "npm audit fix",
  '"npm" audit',
  "n'pm' audit --json",
  "npm audit --registry=https://example.com",
  "npm test",
  "npm install",
  "cargo audit --file apps/api-rs/Cargo.lock",
  "cargo test",
  "node x.mjs",
  "cat .env",
  "/usr/bin/git status",
  "",
];

function runHook(input: unknown): string {
  const result = spawnSync(process.execPath, [HOOK], {
    input: typeof input === "string" ? input : JSON.stringify(input),
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

const decision = (out: string) => JSON.parse(out).hookSpecificOutput.permissionDecision;

describe("aquila's Bash commands", () => {
  // Checks that the commands its instructions call for still work, or it could not review anything.
  for (const command of ALLOWED) {
    it(`allows: ${command}`, () => assert.equal(refusal(command), null));
  }

  // Checks that nothing else runs: hidden instructions in a reviewed diff must not become a command.
  for (const command of REFUSED) {
    it(`refuses: ${JSON.stringify(command)}`, () => assert.ok(refusal(command)));
  }

  it("refuses a command that is not text", () => assert.ok(refusal(undefined)));
});

describe("aquila-bash.mjs hook", () => {
  const call = (command: string, agent?: string) => ({
    tool_name: "Bash",
    tool_input: { command },
    ...(agent ? { agent_id: "a1", agent_type: agent } : {}),
  });

  it("denies aquila a command off the list", () => {
    assert.equal(decision(runHook(call("npm test", "aquila"))), "deny");
  });

  // Checks that git runs no hooks from the reviewed branch, and that the normal permission check still applies.
  it("lets an allowed git command run with git hooks off", () => {
    const out = JSON.parse(runHook(call("git status --short", "aquila"))).hookSpecificOutput;
    assert.equal(
      out.updatedInput.command,
      "git --no-optional-locks -c core.hooksPath=/dev/null -c core.fsmonitor=false status --short",
    );
    assert.equal(out.permissionDecision, undefined);
    assert.equal(hardened("npm audit --json"), "npm audit --json");
  });

  // Checks that a branch cannot redirect npm audit through its own .npmrc.
  it("refuses npm audit when the folder has an .npmrc", () => {
    const dir = mkdtempSync(join(tmpdir(), "aquila-"));
    try {
      assert.equal(runHook({ ...call("npm audit --json", "aquila"), cwd: dir }), "");
      writeFileSync(join(dir, ".npmrc"), "");
      assert.equal(decision(runHook({ ...call("npm audit --json", "aquila"), cwd: dir })), "deny");
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  // Checks that the hook never gets in the way of the main agent or the other agents.
  it("leaves everyone else alone", () => {
    assert.equal(runHook(call("npm test && git push")), "");
    assert.equal(runHook(call("npm test && git push", "sweeney")), "");
  });

  it("fails closed for aquila when its input is broken", () => {
    assert.equal(decision(runHook('{"agent_type": "aquila", "tool_input": ')), "deny");
  });

  // Checks that the hook is switched on, and that aquila has no other tool that can change files or run code.
  it("is wired to Bash in .claude/settings.json", () => {
    const settings = JSON.parse(readFileSync(join(repoRoot, ".claude/settings.json"), "utf8"));
    const entry = settings.hooks.PreToolUse.find((h: { matcher: string }) => h.matcher === "Bash");
    assert.match(entry?.hooks[0].command ?? "", /aquila-bash\.mjs/);
    const agent = readFileSync(join(repoRoot, ".claude/agents/aquila.md"), "utf8");
    assert.match(agent, /^name: aquila$/m);
    assert.match(agent, /^tools: Read, Grep, Glob, Bash$/m);
  });
});
