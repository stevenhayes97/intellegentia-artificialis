#!/usr/bin/env node
// PreToolUse hook on Edit|Write|MultiEdit (.claude/settings.json): refuses a file edit that breaks
// one of the project's hard rules (CLAUDE.md "UI text rules" and "No third parties, no tracking").
// It looks only at what the edit adds: text already in the file never blocks an edit, so a rule
// broken before this hook existed can still be fixed by hand. Each rule names the files it covers.
// Any error reading the input lets the edit through (fail open), like the other project hooks;
// the tests (server.test.mjs, the em dash checks in apps/web/*.test.ts) stay the backstop.
import { readFileSync } from "node:fs";
import { relative, resolve } from "node:path";

const TEST_FILE = /(\.test\.[cm]?[jt]s|\.spec\.[cm]?[jt]s)$/;

// Files whose text reaches the visitor's screen: the web app, and the API's own messages.
const UI_FILES = (path) => !TEST_FILE.test(path) && /^apps\/(web\/(src\/|public\/|index\.html$)|api\/src\/)/.test(path);

// Files the visitor's browser loads, plus the two Content-Security-Policy definitions.
const CLIENT_FILES = (path) =>
  !TEST_FILE.test(path) &&
  /^apps\/web\/(src\/|public\/|index\.html$|server\.mjs$|vite\.config\.ts$|package\.json$)|^apps\/api\/src\/security-headers\.ts$/.test(
    path,
  );

const REMOTE = String.raw`(?:https?:|wss?:)?\/\/`;
const LOADS_FROM_ANOTHER_HOST = [
  // HTML/Svelte attributes that make the browser fetch something: <img src>, <script src>, <iframe src>, srcset, forms.
  new RegExp(String.raw`\b(?:src|srcset|poster|data|action|formaction)\s*=\s*[{"'\x60]?\s*["'\x60]?${REMOTE}`, "gi"),
  // <link href> (stylesheets, fonts, preconnect, icons). Plain <a href> links are fine: they load nothing.
  new RegExp(String.raw`<link\b[^>]*\bhref\s*=\s*[{"'\x60]?\s*["'\x60]?${REMOTE}`, "gi"),
  // CSS: url(//...) and @import of a remote stylesheet or font.
  new RegExp(String.raw`url\(\s*["']?${REMOTE}`, "gi"),
  new RegExp(String.raw`@import\s+(?:url\()?\s*["']?${REMOTE}`, "gi"),
  // Script: requests or imports to a remote URL.
  new RegExp(
    String.raw`\b(?:fetch|import|EventSource|WebSocket|sendBeacon|importScripts|open)\s*\(\s*(?:["'][A-Z]+["']\s*,\s*)?["'\x60]${REMOTE}`,
    "g",
  ),
  new RegExp(String.raw`\bfrom\s+["']${REMOTE}`, "g"),
  // Analytics, tracking, and browser error-reporting SDKs, by name.
  /\b(?:googletagmanager|google-analytics|gtag\s*\(|posthog|mixpanel|segment\.(?:io|com)|amplitude|hotjar|fullstory|logrocket|plausible|matomo|clarity\.ms|@sentry\/|bugsnag|datadog-rum|@vercel\/analytics|intercom|crisp\.chat|disqus)\b/gi,
];

// A CSP directive in a double-quoted or template string ("img-src 'self'"; its keywords use single
// quotes) that names a scheme, wildcard, or host.
const CSP_WIDENED =
  /["\x60]\s*(?:(?:default|script|script-src-elem|style|style-src-elem|font|img|connect|media|frame|worker|child|manifest|object|prefetch)-src|frame-ancestors|form-action|base-uri)\b[^"\x60\n]*?(?:https?:|wss?:|\*|\b[a-z0-9-]+\.[a-z]{2,}\b)[^"\x60\n]*/gi;

const RULES = [
  {
    covers: UI_FILES,
    find: (text) => text.match(/—/g) ?? [],
    reason: (path) =>
      `Em dash (—) refused in ${path}: CLAUDE.md "UI text rules" allow no em dashes in the UI. ` +
      "Use a hyphen (-), a comma, a colon, parentheses, or a separate sentence, whichever reads best.",
  },
  {
    covers: CLIENT_FILES,
    find: (text) => [...LOADS_FROM_ANOTHER_HOST, CSP_WIDENED].flatMap((re) => text.match(re) ?? []),
    reason: (path, found) =>
      `Third-party request refused in ${path} (${found
        .slice(0, 3)
        .map((s) => JSON.stringify(s.trim()))
        .join(", ")}): ` +
      'the browser may load and contact only this site (CLAUDE.md "No third parties, no tracking", AGENTS.md ' +
      '"Privacy"). Bundle or self-host the asset instead, keep the CSP same-origin, and add no analytics or ' +
      "trackers. If this truly needs another host, stop and ask the user; do not reword the edit to get past this hook.",
  },
];

// The file before and after the call, as [before, after] pairs. Comparing whole files lets a rule
// see context an edit leaves out (a CSP string whose opening quote is outside old_string). If an
// edit cannot be applied to the file as it is, the snippets themselves are compared instead.
function changes(input, absPath) {
  const t = input.tool_input ?? {};
  let file = null;
  try {
    file = readFileSync(absPath, "utf8");
  } catch {
    // A new file, or one that cannot be read.
  }
  if (input.tool_name === "Write") return [[file ?? "", t.content ?? ""]];
  const edits =
    input.tool_name === "MultiEdit"
      ? (t.edits ?? [])
      : [{ old_string: t.old_string, new_string: t.new_string, replace_all: t.replace_all }];
  const snippets = edits.map((e) => [e.old_string ?? "", e.new_string ?? ""]);
  if (file === null) return snippets;
  let after = file;
  for (const e of edits) {
    const from = e.old_string ?? "";
    if (!from || !after.includes(from)) return snippets;
    after = e.replace_all ? after.split(from).join(e.new_string ?? "") : after.replace(from, () => e.new_string ?? "");
  }
  return [[file, after]];
}

// Matches in `after` that `before` does not already hold (counted, so a second copy is new).
function added(before, after, find) {
  const counts = new Map();
  for (const m of find(before)) counts.set(m, (counts.get(m) ?? 0) + 1);
  return find(after).filter((m) => {
    const n = counts.get(m) ?? 0;
    if (n > 0) counts.set(m, n - 1);
    return n === 0;
  });
}

let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => (raw += chunk));
process.stdin.on("end", () => {
  try {
    const input = JSON.parse(raw);
    const file = input.tool_input?.file_path;
    if (typeof file !== "string") return;
    const root = process.env.CLAUDE_PROJECT_DIR ?? input.cwd ?? process.cwd();
    const absPath = resolve(root, file);
    const path = relative(root, absPath).split("\\").join("/");
    for (const rule of RULES) {
      if (!rule.covers(path)) continue;
      const found = changes(input, absPath).flatMap(([before, after]) => added(before, after, rule.find));
      if (found.length === 0) continue;
      process.stdout.write(
        JSON.stringify({
          hookSpecificOutput: {
            hookEventName: "PreToolUse",
            permissionDecision: "deny",
            permissionDecisionReason: rule.reason(path, found),
          },
        }),
      );
      return;
    }
  } catch {
    // A hook that cannot read its input stays silent rather than blocking the edit.
  }
});
