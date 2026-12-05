---
name: ace-scan
description: Scan the codebase and its third-party dependencies for arbitrary code execution risks, auto-fix the simple ones, and ask before complex fixes. Run when the user invokes /ace-scan, and as step 0 of /ship-it.
disable-model-invocation: true
argument-hint: "[--report-only] [path ...]"
allowed-tools:
  - Bash(node .claude/skills/ace-scan/scan.mjs*)
  - Bash(npm audit*)
  - Bash(npm ls*)
  - Bash(npm view*)
  - Bash(npm explain*)
  - Bash(npm query*)
  - Bash(npm install*)
  - Bash(npm test*)
  - Bash(git status*)
  - Bash(git diff*)
  - Bash(git log*)
  - Bash(git ls-files*)
  - Bash(git checkout -- *)
  - Read
  - Edit
  - Write
  - Grep
  - Glob
  - AskUserQuestion
---

# /ace-scan - arbitrary code execution scan

Find every way an attacker could get code to run that we did not write: on our
servers, in users' browsers, in CI, or on a developer machine during
`npm install`. Cover both the repo's own code and its third-party packages.

`$ARGUMENTS`:

- `--report-only`: find and classify, change nothing.
- `path ...`: limit the **code** part of the scan to these files or folders.
  Dependencies are always checked in full.

## Authorization

Invoking `/ace-scan` (or `/ship-it`, which runs it as step 0) is standing approval
to apply **simple** fixes without asking. **Complex** fixes always need the
user's approval first. When unsure which bucket a fix belongs in, treat it as
complex.

## 1. Collect candidates

Run all of these (they are independent; run them in parallel):

1. `node .claude/skills/ace-scan/scan.mjs [path ...]` - pattern hits in our code,
   CI workflows, manifests, and the lockfile. Entries in
   `.claude/skills/ace-scan/allowlist.json` are listed separately as
   "allowlisted"; do not re-raise them unless the code around them changed in a
   way that invalidates the recorded reason.
2. `npm audit --json` - known advisories. Pull out every advisory whose title,
   CWE, or overview mentions code execution, command/code/template injection,
   prototype pollution, deserialization, sandbox escape, path traversal to
   write files, or a malicious/compromised package (CWE-77, 78, 94, 95, 502,
   915, 1321, 506, 829 and similar). Other advisories are out of scope here
   (the `security-audit` CI job covers them).
3. A manual pass the script cannot do. Use Grep, then read the code:
   - **Sources of untrusted data**: Express `req.body`, `req.query`,
     `req.params`, headers, cookies; the Claude/Magister model responses
     (model output is untrusted, the same as user input); dictionary rows
     displayed in the web app; GitHub issue/PR titles, bodies, comments, and
     branch names in workflows; environment and files an attacker could set.
   - **Sinks** fed by them: shell commands, `spawn`/`exec*` arguments, file
     paths that get written then imported or executed, `{@html}` / `innerHTML`
     / `href` / `src` in the web app, dynamic `import()`/`require()`, SQL built
     by string concatenation (pg or sqlite; stacked queries can reach code
     execution through extensions or `COPY ... PROGRAM`), object merges keyed
     by user input (prototype pollution).
   - **AI agent paths**: workflows or prompts where untrusted text reaches an
     agent that has shell, write, or push tools (`claude-issue.yml`). Check the
     tool allowlist is as narrow as it can be and untrusted text is framed as
     data.
   - **Supply chain**: new or changed dependencies in `git diff origin/main --
     '**/package.json' package-lock.json`; for each new package check
     `npm view <pkg>` (maintainers, age, weekly downloads, repository) for
     typosquats or brand-new single-maintainer packages, and any install
     script it adds.

## 2. Triage each candidate

For every open candidate decide one of:

- **False positive**: the input is a constant, comes only from the repo
  itself, or is already escaped/validated on every path. Note it in one line in
  the report. Do not add it to the allowlist unless it will keep reappearing
  and the reason is durable; for an allowlist entry, write a specific reason
  (who controls the input and why it is safe), never "looks fine".
- **Real issue**: say the source, the sink, and how an attacker would reach it.
  Rate it: **critical** (remote, unauthenticated code execution on a server or
  CI with secrets), **high** (code runs in other users' browsers, or in CI or
  on developer machines from outside contributors), **medium** (needs an
  unusual precondition or a trusted actor), **low** (defense in depth).

## 3. Classify the fix

**Simple - fix it now, no approval needed.** All of these must be true:

- The fix is local, mechanical, and the standard remedy for the pattern.
- It does not change any behavior a legitimate user or caller relies on, any
  API or JSON shape, or anything in `agent/schemas/`.
- It touches at most ~3 files and ~30 changed lines.
- `npm test` still passes afterwards.

Examples:

- `exec("cmd " + x)` / `execSync(\`...${x}\`)` → `execFile`/`spawn` with an
  argument array and no shell; drop `shell: true` when the arguments are
  already an array.
- `eval(jsonText)` → `JSON.parse(jsonText)`; `setTimeout("code", n)` → a
  function.
- `${{ github.event.* }}` or `${{ github.head_ref }}` interpolated into a
  workflow `run:` script → pass it through `env:` and use `"$VAR"` in the
  script (quote it).
- `{@html x}` / `innerHTML = x` where `x` is plain text → text interpolation /
  `textContent`; where it must stay HTML and is built from our own constants,
  escape the dynamic parts with an existing escape helper.
- Merges keyed by user input → skip `__proto__`, `constructor`, `prototype`
  keys, or use `Object.create(null)` / `Map`.
- `npm audit fix` (**never** `--force`) when it only moves packages within
  their existing semver ranges. Check with `git diff package-lock.json` that
  no major version moved, then `npm test`.

**Complex - stop and ask first.** Any of these:

- A major-version upgrade, `npm audit fix --force`, removing or replacing a
  dependency, changing an `overrides` entry, or a suspected malicious package.
- Changing what a feature does, removing a feature, or changing an API,
  JSON shape, auth, rate limiting, sandboxing, or deploy configuration.
- Changes to workflow triggers or `permissions`, the agent tool allowlist in
  `claude-issue.yml`, git hooks, or secrets handling (the `env:` swap above is
  the one workflow fix that stays simple).
- Pinning third-party actions to commit SHAs (needs the right SHA looked up
  and verified).
- Anything over the size limits, or a simple fix that made tests fail.

## 4. Apply simple fixes

Unless `--report-only`:

1. Make each simple fix with Edit. Keep each fix minimal; no drive-by
   refactors.
2. Run `npm test` once after all simple fixes. If it fails, find which fix
   caused it, revert that file (`git checkout -- <file>` only for files this
   run changed and that had no prior uncommitted edits; otherwise undo your
   edit by hand), and move that finding to complex.
3. Re-run `node .claude/skills/ace-scan/scan.mjs` to confirm the fixed hits are
   gone and nothing new appeared.
4. Do not commit. `/ace-scan` on its own leaves the changes in the working tree
   for the user; `/ship-it` commits them with the rest of the run.

## 5. Ask about complex fixes

If there are complex findings, ask with AskUserQuestion, one question per
finding (up to 4 per call; batch more into further calls). Each question must
stand on its own: file and line, severity, the attack in one sentence, and the
proposed fix. Options:

- **Apply the fix** (first, with "(Recommended)" when you recommend it)
- **Accept the risk**: add an allowlist entry with the user's reason (or a
  specific one you write from their answer)
- **Skip for now**: leave it open; it will be raised again next run

If the user approves a fix, apply it, run `npm test`, and re-run the scanner.
If a test fails, revert that fix and report it rather than pushing on.

## 6. Report

One short message:

1. **Fixed** (simple fixes): file:line, what it was, what changed.
2. **Needs your decision** / **Approved and fixed** / **Accepted** /
   **Skipped** for complex findings.
3. **Dismissed** false positives, one line each (group repeated patterns).
4. `npm audit` code-execution advisories and their status.
5. Result: `clean` (no open critical or high findings) or `open findings`
   (with the count by severity).

Follow the repo's UI text rules if a fix touches user-facing copy (no em
dashes).

## When run from /ship-it (step 0)

- Run steps 1 to 5 as above. Simple fixes go into the PR that `/ship-it` opens;
  mention them in the PR body under "Security (ace-scan)".
- If complex findings exist, `/ship-it` pauses at the question in step 5. After
  the user answers, apply what they approved and continue with `/ship-it` step 1.
- The user's answer is the decision: **Skip for now** does not stop `/ship-it`.
  List every skipped finding in the PR body, and if any is critical or high,
  lead the `/ship-it` final report with **Open security findings**.
- `--report-only` and path arguments do not apply; `/ship-it` always runs the
  full scan.
