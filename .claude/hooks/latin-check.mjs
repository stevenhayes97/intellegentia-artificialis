#!/usr/bin/env node
// PostToolUse hook (.claude/settings.json): after Claude edits the History tab, the popes, the prayers, the
// liturgical calendar, or the artwork lists, tell it which accuracy skill to run before saying the work is done: /cicero
// (classical Latin, Roman history) or /jerome (Church Latin, Christian history, artwork). It only adds a
// reminder to Claude's context; it changes no file and never blocks the edit. The split itself is in
// .claude/skills/latin-routes.mjs.
import { readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { ART_FILES, CHURCH_FILES, HISTORY_FILES, itemAround, skillFor } from "../skills/latin-routes.mjs";

const CHECKS = {
  cicero: "/cicero (.claude/skills/cicero/SKILL.md: classical Latin and Roman history)",
  jerome: "/jerome (.claude/skills/jerome/SKILL.md: Church Latin, Christian history, and artwork)",
};

/** The skills the edited items belong to; both when the edit cannot be found in the file. */
function skillsFor(path, file, toolInput) {
  if (CHURCH_FILES.test(path) || ART_FILES.test(path)) return ["jerome"];
  const edits = toolInput?.edits ?? [toolInput];
  const text = readFileSync(file, "utf8");
  const lines = text.split("\n");
  const skills = new Set();
  for (const edit of edits) {
    const added = edit?.new_string ?? edit?.content;
    const at = added ? text.indexOf(added) : -1;
    if (at < 0) return Object.keys(CHECKS);
    const first = text.slice(0, at).split("\n").length - 1;
    const count = added.split("\n").length;
    for (let i = first; i < first + count; i += 1) {
      if (/[A-Za-z]/.test(lines[i] ?? "")) skills.add(skillFor(path, itemAround(lines, i)));
    }
  }
  return skills.size > 0 ? [...skills].sort() : ["cicero"];
}

let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => (input += chunk));
process.stdin.on("end", () => {
  try {
    const event = JSON.parse(input);
    const file = event.tool_input?.file_path ?? event.tool_response?.filePath;
    if (typeof file !== "string") return;
    const root = process.env.CLAUDE_PROJECT_DIR ?? event.cwd ?? process.cwd();
    const absolute = resolve(root, file);
    const path = relative(root, absolute).split("\\").join("/");
    if (!HISTORY_FILES.test(path) && !CHURCH_FILES.test(path) && !ART_FILES.test(path)) return;
    const skills = skillsFor(path, absolute, event.tool_input);
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "PostToolUse",
          additionalContext:
            `You edited ${path}. Before you say this work is done, run ${skills.map((s) => CHECKS[s]).join(" and ")} ` +
            "on the change. Run it once per batch of edits, not after every edit.",
        },
      }),
    );
  } catch {
    // A hook that cannot read its input stays silent, rather than getting in the way of the edit.
  }
});
