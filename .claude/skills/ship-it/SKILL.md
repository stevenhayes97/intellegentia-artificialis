---
name: ship-it
description: Commit the current changes, check them for security (/ace-scan) and Latin and history accuracy (/cicero, /jerome), open a pull request against main, wait for CI, and merge it automatically once every check passes. Run only when the user invokes /ship-it.
disable-model-invocation: true
argument-hint: "[optional PR title or note]"
allowed-tools:
  - Bash(git *)
  - Bash(gh *)
  - Bash(sleep *)
  - Bash(npm run db:fix*)
  - Bash(npm run db:audit*)
  - Bash(npm run tutor:sync*)
  - Bash(npm install*)
  - Bash(npm test*)
  - Bash(node .claude/skills/ace-scan/scan.mjs*)
  - Bash(npm audit*)
  - Bash(npm ls*)
  - Bash(npm view*)
  - Bash(npm explain*)
  - Bash(npm query*)
  - Bash(npx tsx .claude/skills/cicero/cicero.ts*)
  - WebFetch
  - WebSearch
  - AskUserQuestion
  - Read
  - Edit
  - Write
  - Grep
  - Glob
  - ToolSearch
  - Monitor
  - mcp__github__create_pull_request
  - mcp__github__list_pull_requests
  - mcp__github__pull_request_read
  - mcp__github__update_pull_request
  - mcp__github__update_pull_request_branch
  - mcp__github__enable_pr_auto_merge
  - mcp__github__merge_pull_request
  - mcp__github__get_commit
  - mcp__github__get_check_run
  - mcp__github__actions_list
  - mcp__github__actions_get
  - mcp__github__get_job_logs
  - mcp__claude-code-remote__subscribe_pr_activity
  - mcp__claude-code-remote__unsubscribe_pr_activity
---

# /ship-it - PR to main, auto-merge on green

Invoking `/ship-it` is the user's standing authorization for this whole run: commit,
push, open the PR, and merge it when CI is green. **Do not stop to ask for
confirmation** at any step below, with two exceptions: step 0 asks before
applying a complex security fix, and step 0b asks about Latin and history judgment calls. Stop and report only on the failure cases
named here. `$ARGUMENTS`, if given, is a title or note for the PR.

The authorization covers this one run and this one PR. It never covers
force-pushing, rewriting history, pushing to `main` directly, skipping or
disabling tests, or merging with a failing or pending check.

## GitHub access

Use the GitHub MCP tools (`mcp__github__*`; load them with ToolSearch if they are
deferred) when they exist; otherwise use the `gh` CLI. Repository:
`stevenhayes97/intellegentia-artificialis`, base branch `main`.

## 0. Arbitrary code execution scan

Read `.claude/skills/ace-scan/SKILL.md` and follow it in full (it is the
`/ace-scan` skill; run it inline, don't invoke it as a separate command). Its
"When run from /ship-it" section applies: simple fixes are made without asking
and shipped in this PR, complex fixes are asked about first, and the user's
answers decide what happens. Then continue with step 0b.

## 0b. Latin and history accuracy checks

Run `npx tsx .claude/skills/cicero/cicero.ts route` (after `git fetch origin main`).
It says whether this branch holds anything for each of the two accuracy skills:

- `cicero: CHECK`: read `.claude/skills/cicero/SKILL.md` (classical Latin, Roman history).
- `jerome: CHECK`: read `.claude/skills/jerome/SKILL.md` (Church Latin, Christian history).
- `nothing to check`: don't read that skill; the PR body gets one line, such as
  "Cicero, Jerome: nothing to check in this change."

Follow each one you read in full, inline (don't invoke it as a separate command).
Its "When run from /ship-it" section applies: it checks this branch's changes only,
fixes clear errors without asking and ships them in this PR, asks about judgment
calls, and the user's answers decide what happens. If one finds an item that is the
other's, run the other too. Then continue with step 1. If step 1 would report
"nothing to ship" but step 0 or 0b made fixes, ship those fixes.

## 1. Prepare the branch

1. `git status --porcelain` and `git log origin/main..HEAD --oneline` (after
   `git fetch origin main`). If there are no uncommitted changes **and** no
   commits ahead of `main`, report "nothing to ship" and stop.
2. If the current branch is `main` (or detached), create a feature branch:
   `git checkout -b claude/<short-kebab-summary>`. If the session or user
   names a required development branch, use that instead. Otherwise stay on the
   current branch.
3. Review `git status` before staging. Never stage secrets or local-only files
   (`.env*`, credentials, `.claude/settings.local.json`, keys, large build
   output). If something like that is untracked and not ignored, leave it out and
   mention it in the final report.
4. If `apps/api/lewis_short.db` (committed as `lewis_short.db.part*`) or `apps/api/db-fixes/` changed, follow
   `AGENTS.md`: run `npm run db:fix` and `npm run db:audit` and include the
   refreshed `apps/api/db-audit/REPORT.md` and `metrics.json`.
5. Stage the relevant files and commit with a concise imperative message that
   describes the diff (read `git diff --staged` first). Let the pre-commit hook
   run; if it fails, fix the cause and commit again (never `--no-verify`).
6. Push: `git push -u origin <branch>`, retrying network errors up to 4 times
   with backoff (2s, 4s, 8s, 16s). If the push is rejected because the remote
   has commits you lack, `git fetch origin <branch> && git merge --no-edit
   FETCH_HEAD` and push again. Never force-push. If that merge conflicts, follow
   [Merge conflicts](#merge-conflicts).
7. Check that the branch merges cleanly into `main`: `git fetch origin main &&
   git merge --no-edit origin/main`. If it merges cleanly (or is already up to
   date), push any new merge commit and continue - there is nothing more to do
   here. If it conflicts, follow [Merge conflicts](#merge-conflicts) before
   opening the PR.

## Merge conflicts

Skip this section entirely when a merge has no conflicts. Otherwise list the
conflicted files (`git diff --name-only --diff-filter=U`), read every conflict
hunk on both sides, and classify **each file** as low risk or risky. The whole
merge is risky if any one file is.

**Low risk - resolve it yourself, then continue the run:**

- Both sides added independent items next to each other (imports, list or
  config entries, test cases, exports, doc bullets, changelog lines): keep both,
  in a sensible order, with no duplicates.
- Whitespace, formatting, comment, or wording-only changes where the intent of
  both sides is obvious and they don't contradict each other.
- One side only renamed/moved something and the other made an unrelated edit
  nearby: apply the edit to the renamed code.
- Generated files that the repo can regenerate. Take `main`'s version, then
  regenerate instead of hand-merging:
  - `package-lock.json`: `git checkout --theirs package-lock.json` (theirs =
    `origin/main` during the merge), then `npm install` to re-add this branch's
    dependency changes.
  - `apps/api/tutor/.cursor/rules/magister.mdc`: resolve
    `.cursor/skills/magister/SKILL.md` first, then `npm run tutor:sync`.
  - `apps/api/lewis_short.db.part*`, `apps/api-rs/lewis_short.db.sha256`,
    `apps/api/db-audit/REPORT.md`, `metrics.json`:
    low risk **only if** this branch changed the database solely through
    `apps/api/db-fixes/` scripts. Take all of `main`'s files (every part and
    the checksum, even parts that merged cleanly), run `npm run db:join -- --force`,
    `npm run db:fix` and `npm run db:audit`, and confirm no problem count went up.

**Risky - do not guess:**

- Both sides changed the same logic (conditions, control flow, function
  signatures, types, API/JSON shapes, SQL, schemas in `agent/schemas/`) in
  different ways, or the right answer depends on product intent.
- Pedagogy or grading rules (`AGENTS.md`, the `magister` skill, tutor prompts)
  where the two sides say different things.
- Security, auth, secrets handling, CI workflows, git hooks, or deploy config.
- One side deleted or substantially rewrote code the other side modified.
- The database was hand-edited on either side, or `db:audit` counts go up
  after regenerating.
- Large hunks you can't fully understand, or more than a handful of
  conflicted files where you are unsure of any of them.

**After resolving a low-risk conflict:** confirm no conflict markers remain
(`git diff --check` and a grep for `^<<<<<<<|^=======$|^>>>>>>>`), run
`npm test` (and `npm run db:audit` if dictionary files were involved), then
`git add` the files and `git commit --no-edit` to finish the merge. If tests
fail because of the resolution, treat the merge as risky. Push, and note each
resolved file and how it was resolved in the PR body and the final report.

**Risky conflicts - stop and flag for review:** `git merge --abort` so the
branch is left as it was (if the conflict came from updating an existing PR
branch, leave the PR as it is). Do not merge the PR. If the PR is already open,
post one comment on it with the summary below; either way, put it in the final
report and stop. The summary covers, for each risky file: what this branch
changed, what `main` changed (with the commit or PR that did it, from
`git log --oneline HEAD...origin/main -- <file>`), why it can't be resolved
mechanically, and the resolution you'd suggest. Also list any files that were
low risk so the reviewer sees the whole picture.

## 2. Open (or reuse) the pull request

1. Look for an open PR whose head is this branch. If one exists, reuse it (update
   its description if the scope changed).
2. Otherwise create one: base `main`, head `<branch>`.
   - Title: `$ARGUMENTS` if given, else a short summary of the change.
   - Body: what changed and why, a bullet list of notable files, and how it was
     tested. Follow `.github/pull_request_template.md` if one exists. End with
     any attribution lines the session requires.
3. Record the PR number and URL.

## 3. Wait for CI

The repo's workflows (`ci`, `security-audit`, and `db-audit` when dictionary
files change) run on every pull request. `latin-check` runs `/cicero` and
`/jerome` again, independently, when the PR has something for them: it can take
many minutes, and its findings are in its PR comment. Fix a confirmed error it
reports like any small failure below; never add its `skip-latin-check` label
yourself.

1. **Preferred:** try to enable GitHub auto-merge (squash) on the PR
   (`mcp__github__enable_pr_auto_merge` or `gh pr merge <n> --auto --squash`).
   If it succeeds, GitHub merges the PR itself once required checks pass. Still
   watch the checks (step 2) so you can report the result.
2. Poll the checks on the PR's **current head SHA every 10–15 seconds**. The
   checks other than `latin-check` usually finish in under a minute, so stay in the turn and keep
   polling instead of handing off to a long wait:
   - With `gh`: `gh pr checks <n> --watch --interval 10 --fail-fast`.
   - With the GitHub MCP tools: read the check runs
     (`pull_request_read` with `get_check_runs`), wait about 12 seconds
     (`sleep 12`, or a Monitor until-loop if foreground `sleep` is blocked),
     and read them again until they all finish.
   - If they are still running after ~10 minutes, stop polling. In a cloud
     session, call `subscribe_pr_activity` for the PR and end the turn so CI
     events wake you.
3. `db-audit` may push a repaired database back to the branch. If the head SHA
   changes, the earlier results no longer count: wait for the checks on the new
   head.
4. Green means: at least one check ran on the head SHA, and **every** check
   finished as `success`, `neutral`, or `skipped`. Anything still queued or in
   progress means keep waiting. If no checks appear within ~10 minutes, stop and
   report rather than merging unchecked.

## 4. Merge or report

- **All green:** if auto-merge is not already merging it, merge the PR with
  squash (`mcp__github__merge_pull_request` with `merge_method: "squash"`, or
  `gh pr merge <n> --squash`). If the merge is blocked because the branch is
  behind `main`, update the branch (`update_pull_request_branch` /
  `gh pr update-branch <n>`), and return to step 3 for the new head. If GitHub
  can't update it because of conflicts, merge `origin/main` locally (step 1.7),
  handle them per [Merge conflicts](#merge-conflicts), push, and return to
  step 3.
- **Required review:** `main` requires an approving review, and the owner's
  account (which these sessions act as) has the admin override for it. A
  `blocked` merge state or a missing review is therefore not a reason to stop:
  on green checks, merge anyway, without asking. The GitHub MCP merge may apply
  the override by itself. If it is refused (a 403 means its token cannot merge)
  or is not available, run
  `gh pr merge <n> --squash --admin --match-head-commit <sha>`, where `<sha>` is
  the head commit whose checks you saw pass (plain `gh pr merge --squash` is
  always refused by the review rule). `--admin` skips every branch rule, so use
  it only when all checks on that commit are green, the branch has no conflicts
  with `main`, and the missing review is the only block left
  (`gh pr view <n> --json reviewDecision,mergeable,mergeStateStatus`). It never
  makes a failing, pending, or missing check acceptable. Stop and report only if
  that command is refused too, and quote its message.
- **Any check failed:** do not merge. If auto-merge was enabled, leave it (it
  will not fire on red) or disable it if you will not fix the failure. Read the
  failing job's logs, report the failing check, the cause, and a suggested fix.
  Fix and push only if the cause is clearly in this PR's own changes and the fix
  is small; then go back to step 3. Never skip, disable, or quarantine a test to
  get green.
- After the merge (or a stop), unsubscribe from PR activity if you subscribed.

## 5. Final report

One short message: PR URL, the commit(s) shipped, each check's result, and
whether it merged (with the merge commit) or why it did not. Include the
step 0 scan summary (fixed, approved, accepted, skipped); if a critical or
high finding was skipped, lead with **Open security findings**. Include the
step 0b summary for `/cicero` and `/jerome` (verified, fixed, open, or nothing to
check); if either left an error or unverified item open, lead with **Open Latin
findings** or **Open Christian findings**. If there were merge
conflicts, say which were resolved and how; if any were risky, lead with
**Needs review** and the conflict summary.
