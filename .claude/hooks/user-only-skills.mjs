#!/usr/bin/env node
// PreToolUse hook on Skill (.claude/settings.json): a project skill with
// `disable-model-invocation: true` in its front matter is user-only (CLAUDE.md "Skills").
// The Skill tool may start one only when the user's latest message typed its command
// (`/ship-it`), and never from a subagent (hook input carries agent_id there).
// Skills that are not in .claude/skills/, or not user-only, pass through. If the hook
// cannot read its own input it lets the call through; if it cannot read the transcript
// to see what the user typed, it refuses, since that is the safe side for a user-only skill.
import { readFileSync } from "node:fs";
import { join } from "node:path";

function deny(reason) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: reason },
    }),
  );
}

// The text of the user's latest typed message: the last user entry that is not a tool
// result, a skill's injected instructions, or other meta content.
function latestUserText(transcriptPath) {
  const lines = readFileSync(transcriptPath, "utf8").trim().split("\n");
  for (let i = lines.length - 1; i >= 0; i--) {
    let entry;
    try {
      entry = JSON.parse(lines[i]);
    } catch {
      continue;
    }
    if (entry.type !== "user" || entry.isMeta) continue;
    const content = entry.message?.content;
    if (typeof content === "string") return content;
    if (!Array.isArray(content) || content.some((b) => b?.type === "tool_result")) continue;
    // A typed message with no text (only an image or file) is still the latest message: stop
    // here rather than reading an older one that may have typed the command.
    return content
      .filter((b) => b?.type === "text")
      .map((b) => b.text)
      .join("\n");
  }
  return "";
}

let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => (raw += chunk));
process.stdin.on("end", () => {
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    return;
  }
  const name = String(input?.tool_input?.skill ?? "").replace(/^\//, "");
  if (!/^[\w.-]+$/.test(name)) return; // plugin:skill or path-scoped names are not project skills
  const root = process.env.CLAUDE_PROJECT_DIR ?? input.cwd ?? process.cwd();
  let skillMd;
  try {
    skillMd = readFileSync(join(root, ".claude", "skills", name, "SKILL.md"), "utf8");
  } catch {
    return; // not a project skill
  }
  const frontMatter = skillMd.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? "";
  if (!/^disable-model-invocation:\s*true\s*$/m.test(frontMatter)) return;

  if (input.agent_id) {
    deny(
      `/${name} is a user-only skill (disable-model-invocation: true) and subagents must not run it. Report back to the main agent instead.`,
    );
    return;
  }
  let typed = "";
  try {
    typed = latestUserText(input.transcript_path);
  } catch {
    // Unreadable transcript: treat as not typed.
  }
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (new RegExp(String.raw`(^|[\s>(])/${escaped}(?![\w-])`).test(typed)) return;
  deny(
    `/${name} is a user-only skill (disable-model-invocation: true): it runs only when the user types /${name} ` +
      "in their own message. Don't start it yourself; at most suggest it to the user as a next step.",
  );
});
