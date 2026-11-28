---
name: ship
description: Commit the current changes, open a pull request against main, wait for CI, and merge it automatically once every check passes. Run only when the user invokes /ship.
disable-model-invocation: true
argument-hint: "[optional PR title or note]"
allowed-tools:
  - Bash(git *)
  - Bash(gh *)
  - Bash(sleep *)
  - Bash(npm run db:fix*)
  - Bash(npm run db:audit*)
  - Read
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

# /ship — PR to main, auto-merge on green

Invoking `/ship` is the user's standing authorization for this whole run: commit,
push, open the PR, and merge it when CI is green. **Do not stop to ask for
confirmation** at any step below. Stop and report only on the failure cases
named here. `$ARGUMENTS`, if given, is a title or note for the PR.

The authorization covers this one run and this one PR. It never covers
force-pushing, rewriting history, pushing to `main` directly, skipping or
disabling tests, or merging with a failing or pending check.

## GitHub access

Use the GitHub MCP tools (`mcp__github__*`; load them with ToolSearch if they are
deferred) when they exist; otherwise use the `gh` CLI. Repository:
`stevenhayes97/intellegentia-artificialis`, base branch `main`.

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
4. If `apps/api/lewis_short.db` or `apps/api/db-fixes/` changed, follow
   `AGENTS.md`: run `npm run db:fix` and `npm run db:audit` and include the
   refreshed `apps/api/db-audit/REPORT.md` and `metrics.json`.
5. Stage the relevant files and commit with a concise imperative message that
   describes the diff (read `git diff --staged` first). Let the pre-commit hook
   run; if it fails, fix the cause and commit again (never `--no-verify`).
6. Push: `git push -u origin <branch>`, retrying network errors up to 4 times
   with backoff (2s, 4s, 8s, 16s). If the push is rejected because the remote
   has commits you lack, `git fetch origin <branch> && git merge --no-edit
   FETCH_HEAD` and push again. Never force-push.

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
files change) run on every pull request.

1. **Preferred:** try to enable GitHub auto-merge (squash) on the PR
   (`mcp__github__enable_pr_auto_merge` or `gh pr merge <n> --auto --squash`).
   If it succeeds, GitHub merges the PR itself once required checks pass. Still
   watch the checks (step 2) so you can report the result.
2. Poll the checks on the PR's **current head SHA every 10–15 seconds**. The
   checks usually finish in under a minute, so stay in the turn and keep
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
  `gh pr update-branch <n>`), and return to step 3 for the new head. If it is
  blocked by a required review or another rule you cannot satisfy, stop and
  report what is required.
- **Any check failed:** do not merge. If auto-merge was enabled, leave it (it
  will not fire on red) or disable it if you will not fix the failure. Read the
  failing job's logs, report the failing check, the cause, and a suggested fix.
  Fix and push only if the cause is clearly in this PR's own changes and the fix
  is small; then go back to step 3. Never skip, disable, or quarantine a test to
  get green.
- After the merge (or a stop), unsubscribe from PR activity if you subscribed.

## 5. Final report

One short message: PR URL, the commit(s) shipped, each check's result, and
whether it merged (with the merge commit) or why it did not.
