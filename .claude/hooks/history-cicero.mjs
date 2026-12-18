#!/usr/bin/env node
// PostToolUse hook (.claude/settings.json): after Claude edits a History tab file, tell it to run
// /cicero on the change before saying the work is done. It only adds a reminder to Claude's
// context; it changes no file and never blocks the edit. Keep HISTORY_FILES in step with the
// "history" kind in .claude/skills/cicero/cicero.ts.
import { relative, resolve } from "node:path";

const HISTORY_FILES = /^apps\/web\/src\/(roman-history\.ts|History\.svelte)$/;

let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => (input += chunk));
process.stdin.on("end", () => {
  try {
    const event = JSON.parse(input);
    const file = event.tool_input?.file_path ?? event.tool_response?.filePath;
    if (typeof file !== "string") return;
    const root = process.env.CLAUDE_PROJECT_DIR ?? event.cwd ?? process.cwd();
    const path = relative(root, resolve(root, file)).split("\\").join("/");
    if (!HISTORY_FILES.test(path)) return;
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "PostToolUse",
          additionalContext:
            `You edited ${path}, part of the History tab. Before you say this work is done, run /cicero ` +
            "(.claude/skills/cicero/SKILL.md) on the change: it checks the Latin titles and every historical claim " +
            "against the ancient sources and references. Run it once per batch of history edits, not after every edit.",
        },
      }),
    );
  } catch {
    // A hook that cannot read its input stays silent, rather than getting in the way of the edit.
  }
});
