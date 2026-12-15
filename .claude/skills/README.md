# Skills

Skills are packaged instructions for Claude Code. Each one lives in its own
folder here with a `SKILL.md` file (and any helper files it needs). You run a
skill by typing its name as a slash command in a Claude Code session opened on
this repo, for example `/ship-it`.

Both skills in this folder are **user-only**: Claude will never start them on
its own (their `SKILL.md` sets `disable-model-invocation: true`). They only run
when you type the command.

| Command | What it does | Changes code? | Asks you first? |
| --- | --- | --- | --- |
| [`/ace-scan`](#ace-scan) | Security scan for ways an attacker could run code | Simple fixes only | Before any complex fix |
| [`/ship-it`](#ship-it) | Commit, open a PR, wait for CI, merge when green | Yes, and merges to `main` | Only about complex security fixes or risky merge conflicts |

---

## `/ace-scan`

**Arbitrary code execution scan.** Looks for every way someone could get code
to run that we did not write: on the API server, in visitors' browsers, in CI,
or on your machine during `npm install`. It checks both our own code and our
npm dependencies.

### How to use it

```
/ace-scan                      scan everything and fix what is safe to fix
/ace-scan --report-only        scan everything, change nothing
/ace-scan apps/api/src         limit the code part of the scan to a folder
/ace-scan apps/web/src/App.svelte apps/api/src/server.ts
```

Dependencies are always checked in full, even when you pass paths.

### What it does

1. **Collects candidates** from three places:
   - `scan.mjs`, a pattern scanner over our code, CI workflows, `package.json`
     files, and the lockfile (shell commands, `eval`, `{@html}`, workflow
     injection, install scripts, and similar).
   - `npm audit`, keeping only advisories about code execution, injection,
     prototype pollution, malicious packages, and the like.
   - A manual read of where untrusted data (requests, model output, GitHub
     issue text) flows into risky places, plus a check of any new dependency.
2. **Triages** each one as a false positive or a real issue, rated critical,
   high, medium, or low.
3. **Fixes simple issues without asking.** "Simple" means a small, standard,
   mechanical fix (at most about 3 files and 30 lines) that does not change any
   behavior, API, or JSON shape, and keeps `npm test` passing. Examples:
   `exec` with a string becomes `execFile` with an argument array; a workflow
   `${{ github.event.* }}` moves into `env:`; `npm audit fix` without
   `--force`.
4. **Asks you about complex issues**, one question each, with three choices:
   apply the fix, accept the risk (it goes in the allowlist with your reason),
   or skip for now (it comes back next run). Major upgrades, removing
   packages, workflow permission changes, and anything that changes behavior
   are always complex.
5. **Reports** what it fixed, what needs your decision, what it dismissed, and
   ends with `clean` (no open critical or high findings) or `open findings`.

It does **not** commit. Fixes are left in your working tree for you to review.

### Files

- `ace-scan/SKILL.md`: the instructions Claude follows.
- `ace-scan/scan.mjs`: the pattern scanner. You can run it yourself without
  Claude: `node .claude/skills/ace-scan/scan.mjs [--json] [path ...]`. It only
  lists candidates; it does not decide whether they are exploitable.
- `ace-scan/allowlist.json`: accepted risks, as `{ "id", "reason" }` entries.
  The scanner lists these as "allowlisted" instead of open. Every entry needs a
  specific reason (who controls the input and why it is safe). Remove an entry
  if the code around it changes.

---

## `/ship-it`

**PR to `main`, auto-merged when CI is green.** Typing `/ship-it` gives Claude
permission to commit your current changes, push, open (or reuse) a pull
request, wait for CI, and squash-merge it, all without stopping to confirm.

### How to use it

```
/ship-it                                 title is written from the diff
/ship-it Fix locative grading for Athens  use this as the PR title
```

### What it does

0. **Runs `/ace-scan` first** (the full scan, no paths, no `--report-only`).
   Simple security fixes go into the same PR. If there are complex findings, it
   pauses to ask you, then carries on with whatever you decided. Skipped
   critical or high findings are listed at the top of the final report.
1. **Prepares the branch.** Creates a `claude/...` branch if you are on
   `main`, commits with a short message, and pushes. It never stages secrets
   (`.env*`, keys, `.claude/settings.local.json`). If the dictionary database
   or `apps/api/db-fixes/` changed, it runs `npm run db:fix` and
   `npm run db:audit` first and includes the refreshed audit report.
2. **Checks for merge conflicts with `main`.**
   - Low-risk conflicts (both sides added list items, wording-only changes,
     regenerable files such as `package-lock.json` or the tutor rule) are
     resolved for you, tested, and noted in the PR.
   - Risky conflicts (both sides changed the same logic, pedagogy rules,
     security, CI, hand-edited database) stop the run. The merge is aborted
     and you get a summary of both sides and a suggested resolution.
3. **Opens the PR** against `main` (or reuses an open one for the branch).
4. **Waits for CI** (`ci`, `security-audit`, and `db-audit` when dictionary
   files change). It turns on GitHub auto-merge when it can and polls the
   checks.
5. **Merges** with squash once every check is green. If a check fails, it does
   not merge: it reads the logs, tells you the cause, and only pushes a fix if
   the problem is clearly in this PR and the fix is small.
6. **Reports** the PR link, commits, each check's result, whether it merged,
   the security scan summary, and any conflicts it resolved.

### What it will never do

Force-push, rewrite history, push straight to `main`, skip or disable a test,
bypass the pre-commit hook, or merge with a failing or pending check.

### Files

- `ship-it/SKILL.md`: the instructions Claude follows. It reads
  `ace-scan/SKILL.md` for step 0.

---

## Related, but not in this folder

- **`magister` skill** (`.cursor/skills/magister/SKILL.md`): not a slash
  command. It is the rulebook for the Latin tutor: how to generate practice
  sentences at each level and how to grade translations. It is the source of
  truth for the tutor's system prompt. After editing it, run
  `npm run tutor:sync` to rebuild `apps/api/tutor/.cursor/rules/magister.mdc`
  (never edit that file by hand); `npm test` fails if they are out of step.
- **Sweeney** (`.claude/agents/sweeney.md`): a Claude Code maintenance agent
  that fixes small bugs and opens PRs. Claude starts it in the background after
  a feature PR merges or when an unrelated bug turns up; a weekly scheduled
  task also runs it. It cannot run `/ship-it`.
- **Aquila** (`.cursor/agents/aquila.md`): a read-only Cursor agent that
  reviews the changes on your branch for security problems before a commit or
  PR. Ask for "aquila" in Cursor. It reports only; it never edits.

## Adding or changing a skill

1. Create `.claude/skills/<name>/SKILL.md` with front matter (`name`,
   `description`, and usually `allowed-tools`). Add
   `disable-model-invocation: true` if only a person should be able to start
   it.
2. Keep helper scripts in the same folder and refer to them by their path from
   the repo root.
3. Add the skill to the table and a section in this README.
4. Add a line for it under "Skills" in `AGENTS.md` (and in `CLAUDE.md` if
   Claude needs a rule about when to use it).
