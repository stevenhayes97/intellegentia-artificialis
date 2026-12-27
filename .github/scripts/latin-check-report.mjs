// The report step of .github/workflows/latin-check.yml: turns the verdicts of /cicero and /jerome
// into one sticky PR comment and decides whether the check passes. No AI and no dependencies.
// The verdicts are model output about untrusted text: each is validated, and every string is
// cleaned before it is posted. apps/api/src/latin-check-report.test.ts tests this file.
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const MARKER = "<!-- latin-check -->";
const SKIP_LABEL = "skip-latin-check";
/** GitHub refuses comments over 65,536 characters. */
const MAX_COMMENT = 60_000;

/** @typedef {"cicero" | "jerome"} Skill */
/** @typedef {{ item: string, sources: string }} Verified */
/** @typedef {{ kind: "error" | "judgment" | "unverified", file: string, line: number, text: string, problem: string, fix: string, sources: string }} Finding */
/** @typedef {{ summary: string, complete: boolean, verified: Verified[], findings: Finding[], unreachable_sources: string[], injection_attempt: boolean }} Verdict */
/** @typedef {{ skill: Skill, verdict: Verdict | null }} Result */

/** @type {Record<Skill, string>} */
const TITLES = {
  cicero: "Cicero: classical Latin and Roman history",
  jerome: "Jerome: Church Latin, Christian history, and artwork",
};
/** @type {Array<[Finding["kind"], string, string]>} */
const KINDS = [
  ["error", "Errors", "Correction"],
  ["judgment", "Judgment calls", "Options"],
  ["unverified", "Could not be verified", "Next step"],
];

/**
 * @param {unknown} value
 * @param {string[]} keys
 */
const hasStrings = (value, keys) =>
  typeof value === "object" &&
  value !== null &&
  keys.every((key) => typeof (/** @type {Record<string, unknown>} */ (value)[key]) === "string");

/**
 * The verdict, or null when it is missing or not in the agreed shape.
 * @param {string} text
 * @returns {Verdict | null}
 */
export function parseVerdict(text) {
  // A verdict that quotes a Claude credential is dropped whole, never posted.
  if (/sk-ant-/i.test(text)) return null;
  let v;
  try {
    v = JSON.parse(text);
  } catch {
    return null;
  }
  const valid =
    hasStrings(v, ["summary"]) &&
    typeof v.complete === "boolean" &&
    typeof v.injection_attempt === "boolean" &&
    Array.isArray(v.verified) &&
    v.verified.every((/** @type {unknown} */ i) => hasStrings(i, ["item", "sources"])) &&
    Array.isArray(v.findings) &&
    v.findings.every(
      (/** @type {any} */ f) =>
        hasStrings(f, ["file", "text", "problem", "fix", "sources"]) &&
        Number.isInteger(f.line) &&
        KINDS.some(([kind]) => kind === f.kind),
    ) &&
    Array.isArray(v.unreachable_sources) &&
    v.unreachable_sources.every((/** @type {unknown} */ s) => typeof s === "string");
  return valid ? v : null;
}

/**
 * One line of plain text for a Markdown table cell: no HTML, mentions, links, or images.
 * @param {string} value
 * @param {number} max
 */
export function clean(value, max) {
  const line = value.replace(/\s+/g, " ").trim();
  return (line.length > max ? `${line.slice(0, max)}...` : line)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/[\\`*_[\]|~#]/g, "\\$&")
    .replace(/@/g, "@\u200b")
    .replace(/:\/\//g, ":\u200b//")
    .replace(/\bwww\./gi, "www\u200b.");
}

/**
 * Whether the check fails, and why, in words for the comment.
 * @param {Result[]} results
 * @returns {string[]}
 */
export function problems(results) {
  const out = [];
  for (const { skill, verdict } of results) {
    const name = `/${skill}`;
    if (!verdict) {
      out.push(`${name} did not finish, so its items are unchecked`);
      continue;
    }
    const errors = verdict.findings.filter((f) => f.kind === "error").length;
    if (errors > 0) out.push(`${name} found ${errors} error${errors === 1 ? "" : "s"}`);
    if (!verdict.complete) out.push(`${name} did not get through every item`);
    if (verdict.injection_attempt) out.push(`${name} met text that tries to instruct an AI reviewer`);
  }
  return out;
}

/**
 * @param {Result[]} results
 * @param {{ enforce: boolean, runUrl: string }} options
 */
export function render(results, { enforce, runUrl }) {
  const failed = problems(results);
  const parts = [MARKER, `### Latin and history check: ${failed.length > 0 ? "needs attention" : "passed"}`];
  if (failed.length > 0) parts.push(failed.map((p) => `- ${p}`).join("\n"));
  for (const { skill, verdict } of results) {
    parts.push(`#### ${TITLES[skill]}`);
    if (!verdict) {
      parts.push(
        `No usable verdict: see the run log (a usage limit, a timeout, or a change too large for one run). Re-run the failed jobs, or run \`/${skill}\` in a session.`,
      );
      continue;
    }
    parts.push(clean(verdict.summary, 800));
    for (const [kind, title, fixTitle] of KINDS) {
      const found = verdict.findings.filter((f) => f.kind === kind).slice(0, 40);
      if (found.length === 0) continue;
      const rows = found.map((f) => {
        const where = clean(f.line > 0 ? `${f.file}:${f.line}` : f.file, 220);
        const cells = [clean(f.text, 300), clean(f.problem, 500), clean(f.fix, 400), clean(f.sources, 300)];
        return `| ${[where, ...cells].join(" | ")} |`;
      });
      parts.push(
        `**${title}**\n\n| Where | Text | Problem | ${fixTitle} | Sources |\n|---|---|---|---|---|\n${rows.join("\n")}`,
      );
    }
    if (verdict.verified.length > 0) {
      const rows = verdict.verified.slice(0, 80).map((i) => `| ${clean(i.item, 200)} | ${clean(i.sources, 200)} |`);
      parts.push(
        `<details><summary>Verified (${verdict.verified.length})</summary>\n\n| Item | Sources |\n|---|---|\n${rows.join("\n")}\n\n</details>`,
      );
    }
    if (verdict.unreachable_sources.length > 0) {
      const names = verdict.unreachable_sources.slice(0, 15).map((s) => clean(s, 100));
      parts.push(`Sources that could not be reached: ${names.join(", ")}.`);
    }
  }
  const mode = enforce
    ? `If this check is wrong, add the \`${SKIP_LABEL}\` label and re-run the failed jobs.`
    : "Advisory: it does not fail the check.";
  const footer = `<sub>${mode} [Run log](${runUrl}).</sub>\n\n---\n_Generated by [Claude Code](https://claude.ai/code)_`;
  const body = parts.join("\n\n");
  if (body.length + footer.length <= MAX_COMMENT) return `${body}\n\n${footer}\n`;
  // Cut at a line end, and close a <details> the cut left open.
  const cut = body.slice(0, body.lastIndexOf("\n", MAX_COMMENT - footer.length - 200));
  const open = cut.lastIndexOf("<details>") > cut.lastIndexOf("</details>") ? "\n\n</details>" : "";
  return `${cut}${open}\n\nCut short: the full verdicts are in the run's artifacts.\n\n${footer}\n`;
}

/** @param {string[]} args */
const gh = (...args) => execFileSync("gh", ["api", ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

function main() {
  const env = (/** @type {string} */ name) => process.env[name] ?? "";
  const issue = `repos/${env("GITHUB_REPOSITORY")}/issues/${env("PR")}`;
  const enforce = env("ENFORCE") !== "false";

  // Read live, so adding the label and re-running this job is enough.
  const labels = gh(`${issue}/labels`, "--jq", ".[].name").split("\n");
  const skipped = labels.includes(SKIP_LABEL);
  if (!skipped && env("SCOPE_RESULT") !== "success") {
    console.log("::error::Could not work out what needs checking. See the scope job.");
    process.exitCode = enforce ? 1 : 0;
    return;
  }

  const skills = /** @type {Skill[]} */ (JSON.parse(env("SKILLS") || "[]"));
  const results = skills.map((skill) => {
    const file = join(env("VERDICT_DIR"), `${skill}.json`);
    return { skill, verdict: existsSync(file) ? parseVerdict(readFileSync(file, "utf8")) : null };
  });

  let body;
  if (skipped) body = `${MARKER}\n### Latin and history check: skipped by label\n`;
  else if (results.length === 0) body = `${MARKER}\n### Latin and history check: nothing to check in this change\n`;
  else body = render(results, { enforce, runUrl: env("RUN_URL") });
  appendFileSync(env("GITHUB_STEP_SUMMARY"), body);

  // One sticky comment per PR. A PR with nothing to check gets none, unless an earlier push did.
  const existing = gh(
    `${issue}/comments?per_page=100`,
    "--paginate",
    "--jq",
    `.[] | select(.user.login == "github-actions[bot]" and (.body | startswith("${MARKER}"))) | .id`,
  )
    .trim()
    .split("\n")
    .at(-1);
  if (existing || (results.length > 0 && !skipped)) {
    const file = join(env("RUNNER_TEMP"), "latin-check-comment.md");
    writeFileSync(file, body);
    if (existing)
      gh("-X", "PATCH", `repos/${env("GITHUB_REPOSITORY")}/issues/comments/${existing}`, "-F", `body=@${file}`);
    else gh("-X", "POST", `${issue}/comments`, "-F", `body=@${file}`);
  }

  const failed = skipped ? [] : problems(results);
  if (failed.length > 0) {
    console.log(`::${enforce ? "error" : "warning"}::${failed.join("; ")}. See the PR comment.`);
    if (enforce) process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
