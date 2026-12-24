#!/usr/bin/env node
// PreToolUse hook on Bash (.claude/settings.json): holds the `aquila` security reviewer to
// read-only commands, because it reads text that other people may have written (diffs, commit
// messages, pull request branches). The rules are in aquila-commands.mjs. Every other caller,
// the main agent included, passes through. An allowed git command is rewritten so that it runs no
// git hooks. If the hook cannot read its input or its rules, aquila's command is refused; but
// Claude Code lets a command through when a hook does not start at all or times out.
// The hook comes from the checkout, so review an untrusted branch with `git fetch` and `git show`,
// not by checking it out.
import { existsSync } from "node:fs";
import { join } from "node:path";

function deny(reason) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: `aquila is read-only. ${reason}`,
      },
    }),
  );
}

let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => (raw += chunk));
process.stdin.on("end", async () => {
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    if (/"agent_type"\s*:\s*"aquila"/.test(raw)) deny("The hook could not read this call.");
    return;
  }
  if (input?.agent_type !== "aquila") return;
  try {
    const { hardened, refusal } = await import("./aquila-commands.mjs");
    const command = input.tool_input?.command;
    const reason = refusal(command);
    if (reason) return deny(reason);
    const root = process.env.CLAUDE_PROJECT_DIR ?? input.cwd ?? process.cwd();
    if (/^\s*npm\s/.test(command) && [root, input.cwd ?? root].some((dir) => existsSync(join(dir, ".npmrc")))) {
      return deny("An .npmrc here could send the dependency list elsewhere. Leave npm audit to CI and say so.");
    }
    const safe = hardened(command);
    if (safe !== command) {
      process.stdout.write(
        JSON.stringify({
          hookSpecificOutput: { hookEventName: "PreToolUse", updatedInput: { ...input.tool_input, command: safe } },
        }),
      );
    }
  } catch {
    deny("The hook could not check this command.");
  }
});
