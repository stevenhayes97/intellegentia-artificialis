#!/usr/bin/env node
// PreToolUse hook on Bash (.claude/settings.json): refuses any agent's command that names a .env
// file, because those files hold API keys. The `permissions.deny` rules in the same settings file
// cover the Read and Edit tools. This stops accidents, not every route: a script that opens the
// file, or a recursive search over its folder, does not name it. `npm run dev:api` still works for
// the same reason. Any parse error lets the command through (fail open).

// `process.env` and `import.meta.env` are code, not files, so a name or bracket before ".env" doesn't count.
const ENV_FILE = /(?<![\w)\]?])\.env(?![\w-])/;

let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => (raw += chunk));
process.stdin.on("end", () => {
  let command;
  try {
    command = JSON.parse(raw)?.tool_input?.command;
  } catch {
    return;
  }
  if (typeof command !== "string") return;
  // The shell drops quotes and backslashes, so .e"nv" is still .env.
  if (!ENV_FILE.test(command.replace(/["'\\]/g, ""))) return;
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason:
          "Agents may not touch .env files, which hold API keys. If you need a setting from one, ask the user. If the command only mentions the name (a commit message, a search), put the text in a file (git commit -F) or use the Grep tool.",
      },
    }),
  );
});
