#!/usr/bin/env node
// PreToolUse hook on Read: the main agent may not open image or PDF files
// itself; a Haiku subagent reads them and reports back (see "Attachments" in
// CLAUDE.md). Subagent calls carry agent_id in the hook input and pass through.
// Images pasted inline into a prompt never go through Read, so this never
// fires for them. Any parse error lets the read through (fail open).

const EXT = /\.(png|jpe?g|gif|webp|avif|apng|jfif|ico|heic|heif|bmp|tiff?|pdf)$/i;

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
  const file = input?.tool_input?.file_path ?? "";
  if (input?.agent_id || !EXT.test(file)) return;
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason:
          `Don't open ${file} yourself. Per "Attachments" in CLAUDE.md, start the mus subagent (subagent_type "mus", run_in_background false), give it this path and what you need from the file, and work from its report.`,
      },
    }),
  );
});
