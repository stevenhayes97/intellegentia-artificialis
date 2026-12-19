#!/usr/bin/env node
// Candidate finder for the /ace-scan skill (arbitrary code execution).
//
// Prints every place that *could* lead to arbitrary code execution, in the
// repo's own code and in its third-party dependencies. It does not decide
// whether a hit is exploitable: the skill triages each candidate.
//
// Usage: node .claude/skills/ace-scan/scan.mjs [--json] [path ...]
//   path   limit the code scan to these files or folders (deps are always checked)
//   --json machine-readable output
//
// Accepted risks live in .claude/skills/ace-scan/allowlist.json as
// { "id": "<finding id>", "reason": "<why it is safe>" } and are reported as
// "allowlisted" instead of open.

import { execFileSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
const args = process.argv.slice(2);
const asJson = args.includes("--json");
const scopes = args.filter((a) => !a.startsWith("--"));

const allowPath = join(here, "allowlist.json");
const allow = new Map(
  existsSync(allowPath) ? JSON.parse(readFileSync(allowPath, "utf8")).map((e) => [e.id, e.reason]) : [],
);

const findings = [];
const add = (f) => findings.push({ ...f, allowlisted: allow.get(f.id) ?? null });

// ---------------------------------------------------------------- code scan

const CODE_EXT = /\.(m?[jt]s|c[jt]s|svelte|html|sh|ya?ml|json)$/;
const SKIP =
  /(^|\/)(node_modules|dist|build|\.svelte-kit|coverage)\/|package-lock\.json$|\.db$|db-audit\/metrics\.json$|^\.claude\/skills\/ace-scan\//;

const RULES = [
  // Dynamic evaluation
  { rule: "eval", re: /\beval\s*\(/ },
  { rule: "new-function", re: /\bnew\s+Function\s*\(|\bFunction\s*\(\s*['"`]/ },
  { rule: "string-timer", re: /\bset(Timeout|Interval|Immediate)\s*\(\s*['"`]/ },
  { rule: "node-vm", re: /\bvm\.(runIn\w+|compileFunction|Script|SourceTextModule)|['"]node:vm['"]|from\s+['"]vm['"]/ },
  { rule: "dynamic-import", re: /\bimport\s*\(\s*(?!['"`][^'"`$]*['"`]\s*\))/ },
  { rule: "dynamic-require", re: /\brequire\s*\(\s*(?!['"`][^'"`$]*['"`]\s*\))/ },
  { rule: "worker", re: /\bnew\s+(Worker|SharedWorker)\s*\(/ },
  // Processes and shells
  // Bare calls only (imported from child_process); `regex.exec()` and `db.exec()` are not processes.
  {
    rule: "child-process",
    re: /['"](node:)?child_process['"]|(?<![.\w$])(exec|execSync|spawn|spawnSync|execFile|execFileSync|fork)\s*\(|\b(child_process|cp|childProcess)\.\w+\s*\(/,
  },
  { rule: "shell-true", re: /\bshell\s*:\s*(true|['"])/ },
  { rule: "pipe-to-shell", re: /(curl|wget)\b[^|\n]*\|\s*(ba|z)?sh\b/ },
  // Browser-side code injection (XSS runs attacker JS in users' browsers)
  { rule: "svelte-html", re: /\{@html\s/ },
  {
    rule: "dom-html-sink",
    re: /\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML\s*\(|document\.write(ln)?\s*\(|\bsrcdoc\s*=/,
  },
  { rule: "js-url", re: /['"`]javascript:/i },
  // Unsafe deserialization / templating
  {
    rule: "deserialize",
    re: /\b(unserialize|deserialize|yaml\.load|jsyaml\.load|node-serialize|serialize-javascript)\b/,
  },
  {
    rule: "template-compile",
    re: /\b(_\.template|lodash\.template|Handlebars\.compile|ejs\.render|pug\.compile|new\s+Template)\s*\(/,
  },
  // Prototype pollution (can escalate to RCE through gadgets)
  { rule: "proto-key", re: /\[\s*['"]__proto__['"]\s*\]|\bconstructor\s*\]\s*\[\s*['"]prototype/ },
  // CI: untrusted event data interpolated into scripts or prompts
  {
    rule: "gha-injection",
    re: /\$\{\{\s*github\.(event\.(issue|pull_request|comment|review|review_comment|discussion|head_commit|commits|pages)[^}]*\.(title|body|message|name|email|label|ref|head_ref|default_branch)|head_ref)\b/,
    only: /^\.github\/workflows\//,
    // Safe places for the expression: an env var assignment, a concurrency group, a checkout ref.
    unless: /^\s*(-\s*)?([A-Z][A-Z0-9_]*|group|ref)\s*:\s*[\w.-]*\$\{\{/,
  },
  { rule: "gha-dangerous-trigger", re: /^\s*(pull_request_target|workflow_run)\s*:/, only: /^\.github\/workflows\// },
  {
    rule: "gha-unpinned-action",
    re: /^\s*-?\s*uses:\s*(?!\.\/|actions\/|github\/)[^@\s]+@(?![0-9a-f]{40}\b)/,
    only: /^\.github\/workflows\//,
  },
];

function trackedFiles() {
  const out = execFileSync(
    "git",
    ["ls-files", "-co", "--exclude-standard", ...(scopes.length ? ["--", ...scopes] : [])],
    {
      cwd: root,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  return out.split("\n").filter((f) => f && CODE_EXT.test(f) && !SKIP.test(f) && existsSync(join(root, f)));
}

for (const file of trackedFiles()) {
  const text = readFileSync(join(root, file), "utf8");
  if (text.length > 2_000_000) continue;
  const lines = text.split("\n");
  lines.forEach((line, i) => {
    for (const r of RULES) {
      if (r.only && !r.only.test(file)) continue;
      if (!r.re.test(line) || r.unless?.test(line)) continue;
      add({
        id: `${r.rule}:${file}:${line.trim().slice(0, 120)}`,
        kind: "code",
        rule: r.rule,
        where: `${file}:${i + 1}`,
        snippet: line.trim().slice(0, 200),
      });
    }
  });
}

// ---------------------------------------------------------------- dependency scan

const REGISTRY = "https://registry.npmjs.org/";
const lockPath = join(root, "package-lock.json");

if (existsSync(lockPath)) {
  const lock = JSON.parse(readFileSync(lockPath, "utf8"));
  for (const [key, pkg] of Object.entries(lock.packages ?? {})) {
    if (!key.includes("node_modules/")) continue; // root and workspaces
    const name = pkg.name ?? key.slice(key.lastIndexOf("node_modules/") + 13);
    const at = `package-lock.json ${key}@${pkg.version ?? "?"}`;
    if (pkg.hasInstallScript) {
      add({
        id: `install-script:${name}`,
        kind: "dep",
        rule: "install-script",
        where: at,
        snippet: "runs a lifecycle script (preinstall/install/postinstall) on npm install",
      });
    }
    if (pkg.link) continue;
    if (pkg.resolved && !pkg.resolved.startsWith(REGISTRY)) {
      add({ id: `non-registry:${name}`, kind: "dep", rule: "non-registry-source", where: at, snippet: pkg.resolved });
    }
    if (!pkg.integrity) {
      add({
        id: `no-integrity:${name}`,
        kind: "dep",
        rule: "missing-integrity",
        where: at,
        snippet: "no integrity hash in lockfile",
      });
    }
  }
}

// package.json manifests: risky specifiers, aliases/overrides, and lifecycle scripts of our own
const manifests = execFileSync("git", ["ls-files", "package.json", "**/package.json"], { cwd: root, encoding: "utf8" })
  .split("\n")
  .filter((f) => f && !f.includes("node_modules/"));

const RISKY_SPEC = /^(git(\+\w+)?:|github:|gitlab:|bitbucket:|https?:|file:|link:)|^[\w.-]+\/[\w.-]+(#.*)?$/;
for (const m of manifests) {
  const pj = JSON.parse(readFileSync(join(root, m), "utf8"));
  for (const field of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]) {
    for (const [dep, spec] of Object.entries(pj[field] ?? {})) {
      if (typeof spec !== "string") continue;
      if (RISKY_SPEC.test(spec)) {
        add({
          id: `risky-spec:${m}:${dep}`,
          kind: "dep",
          rule: "risky-specifier",
          where: `${m} ${field}.${dep}`,
          snippet: spec,
        });
      }
      if (spec.startsWith("npm:")) {
        add({
          id: `alias:${m}:${dep}`,
          kind: "dep",
          rule: "package-alias",
          where: `${m} ${field}.${dep}`,
          snippet: spec,
        });
      }
    }
  }
  const walk = (obj, path) => {
    for (const [k, v] of Object.entries(obj ?? {})) {
      if (typeof v === "string" && (v.startsWith("npm:") || RISKY_SPEC.test(v))) {
        add({
          id: `override:${m}:${path}${k}`,
          kind: "dep",
          rule: "override-redirect",
          where: `${m} overrides.${path}${k}`,
          snippet: v,
        });
      } else if (v && typeof v === "object") walk(v, `${path}${k}.`);
    }
  };
  walk(pj.overrides, "");
  for (const s of ["preinstall", "install", "postinstall", "prepare", "prepublish", "prepack"]) {
    if (pj.scripts?.[s]) {
      add({
        id: `own-lifecycle:${m}:${s}`,
        kind: "dep",
        rule: "own-lifecycle-script",
        where: `${m} scripts.${s}`,
        snippet: pj.scripts[s],
      });
    }
  }
}

// ---------------------------------------------------------------- output

const open = findings.filter((f) => !f.allowlisted);
const allowed = findings.filter((f) => f.allowlisted);

if (asJson) {
  console.log(JSON.stringify({ open, allowlisted: allowed }, null, 2));
} else {
  console.log(`ace-scan: ${open.length} open candidate(s), ${allowed.length} allowlisted\n`);
  for (const f of open) console.log(`[${f.rule}] ${f.where}\n    ${f.snippet}\n    id: ${f.id}`);
  if (allowed.length) {
    console.log(`\nallowlisted:`);
    for (const f of allowed) console.log(`  [${f.rule}] ${f.where} - ${f.allowlisted}`);
  }
}
