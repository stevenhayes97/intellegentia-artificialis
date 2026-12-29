# Skills

These are developer skills: packaged instructions that Claude Code follows for
routine work on this repo (security scans, shipping PRs, dependency updates).
Each one lives in its own folder here with a `SKILL.md` file (plus any helper
files it needs). You run a skill by typing its name as a slash command in a
Claude Code session opened on this repo, for example `/ship-it`.

A skill is **user-only** when its `SKILL.md` front matter has
`disable-model-invocation: true`. Claude will never start a user-only skill by
itself; it only runs when you type the command (in Claude Code the project hook
`.claude/hooks/user-only-skills.mjs` refuses it otherwise). Every skill here is user-only
except `/cicero` and `/jerome`, which Claude also runs on its own after it writes
Latin or history, so mistakes are caught while the work is fresh, and `/praetor`,
which Claude can start when you ask for a scan in your own words or a task needs one.

This folder will grow. Each skill gets a row in the index below and a section
with the same layout, and `apps/api/src/skills-docs.test.ts` fails CI if a
skill is added, renamed, or removed without updating this file, `AGENTS.md`,
and the root `README.md`. See [Adding a skill](#adding-a-skill). The project's subagents are
listed under [Subagents](#subagents).

## Index

| Command | What it does | Started by | What it can change |
| --- | --- | --- | --- |
| [`/ace-scan`](#ace-scan) | Security scan for ways an attacker could run code | You only | Working tree (simple security fixes); never commits |
| [`/cicero`](#cicero) | Check that changed classical Latin and general Roman history content are accurate | You or Claude | Working tree (clear Latin and history errors in changed or audited files); never commits |
| [`/jerome`](#jerome) | Check that changed Church Latin matches the Church's text, that Christian history is accurate by Catholic and historical sources, and that new artwork honors its subject | You or Claude | Working tree (clear errors in changed or audited files); never commits |
| [`/praetor`](#praetor) | Scan dictionary data for quality problems with cheaper subagents | You or Claude | Its bookmark file; then only the findings you pick, in the working tree; never commits |
| [`/ship-it`](#ship-it) | Commit, open a PR, wait for CI, merge when green | You only | Commits, pushes, opens and merges a PR to `main` |
| [`/combine-dependabot`](#combine-dependabot) | Fold the open Dependabot PRs into one, check it, ship it | You only | A new branch and PR (via `/ship-it`); never the Dependabot PRs |

### How skills call each other

Some skills run another skill's steps inline as part of the same run. Typing
the outer command authorizes the inner ones for that run only.

```
/combine-dependabot ──> /ship-it ──┬──> /ace-scan   (step 0)
                                   ├──> /cicero     (step 0b, if the change has work for it)
                                   └──> /jerome     (step 0b, if the change has work for it)

/praetor ──> /cicero or /jerome   (step 6, after fixing the findings you picked)
```

### Cicero and Jerome on pull requests

`.github/workflows/latin-check.yml` also runs `/cicero` and `/jerome`, report-only, on every
pull request that Sweeney (`sweeney/*`) or someone other than the owner opens from a branch of
this repo. It skips the owner's other PRs, those of Claude sessions included (the owner runs
both skills locally), and also forks, drafts, and Dependabot. It first asks
`cicero.ts route`, so a PR with nothing for them starts no model. Each push to a PR that does
have such content starts a new run, which counts towards the Claude plan's usage limits.

- **It fails** on an error a source confirms, when a check did not finish or did not get
  through every item, and when the content tries to instruct an AI reviewer. Judgment calls and unverified items are listed but do not fail it.
- **Its findings** are in one comment on the PR, updated on every push.
- **If it is wrong:** add the `skip-latin-check` label, then "Re-run failed jobs". Only a
  person should do this.
- **To have Claude check again:** "Re-run all jobs", or push. "Re-run failed jobs" asks Claude
  again only if its job failed; a verdict it already returned is reused.
- **To make it advisory:** set the repository variable `LATIN_CHECK_ENFORCE` to `false`.
- **A failure blocks the merge** through `latin-accuracy`, which belongs in the required checks of
  the `main` ruleset. GitHub counts a skipped check as passed, so run both skills by hand on a
  fork's PR before merging it.
- It uses `main`'s copy of the skills, so a PR that edits a skill is not checked by its own edit.

Each of them can also be run on its own. A change to `/ace-scan`, `/cicero`,
`/jerome`, or `/ship-it` therefore also changes the skills above it: check them when you edit
one.

---

## `/ace-scan`

**Arbitrary code execution scan.** Looks for every way someone could get code
to run that we did not write: on the API server, in visitors' browsers, in CI,
or on your machine during `npm install`. It checks both our own code and our
npm dependencies.

- **Started by:** you only (`/ace-scan`), or as step 0 of `/ship-it`.
- **Changes:** makes simple security fixes in your working tree. Never commits.
- **Asks first:** before any complex fix.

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

## `/cicero`

**Classical Latin and Roman history accuracy check, on changed files** (or whole
files with `--audit`). Makes sure every piece of Latin a change adds or alters is
real classical Latin a Roman author could have written: Latin shown in the UI,
curated definitions and example sentences, mottos, Magister prompt examples, and
the paradigms and principal parts the dictionary code generates. It also checks
the general Roman history the History tab teaches (`apps/web/src/roman-history.ts`
and `History.svelte`): every date, number, name, and statement about an office,
emperor, or god. Church Latin and Christian history go to [`/jerome`](#jerome).
Each item ends **Verified** (with the sources that show it), **Fixed**, or
**Open**; nothing passes because it looks right.

- **Started by:** you (`/cicero`), Claude on its own during a dev session once
  it has written or changed Latin or history content (a project hook reminds it
  after an edit to the History tab, and names the right skill), or as step 0b of `/ship-it`.
- **Changes:** fixes clear Latin errors (and the English that goes with them)
  and clear historical errors (a wrong date, number, or name; a legend stated as
  fact) in the changed or audited files. Never commits, never edits the database
  by hand.
- **Asks first:** about judgment calls (more than one right answer, a
  quotation it cannot find, a bug in generator code,
  historians who disagree, a description that needs rewriting).
  When Claude started it mid-session, it lists them instead, and `/ship-it`
  asks before merging.

### How to use it

```
/cicero                                check the classical Latin and Roman history in this branch's changes
/cicero --report-only                  check and report, change nothing
/cicero apps/api/src/phrases.ts        only these changed files
/cicero --base origin/some-branch      compare with another branch
/cicero --audit apps/web/src/roman-history.ts
                                       audit every line of a file, changed or not
```

### What it does

1. **Finds the Latin in scope.** `cicero.ts scope --skill cicero` lists the changed files
   (committed, staged, unstaged, untracked) with their added lines, and marks
   lines that look like Latin. If dictionary code or the database changed,
   `cicero.ts pages` rebuilds every word page from `main` and from your
   working tree and lists every value learners would see differently. With
   `--audit`, `cicero.ts scope --audit <paths>` lists every line of the files
   named instead, and `cicero.ts history --skill cicero` lists the History page
   as a numbered checklist.
2. **Checks every item:** the form exists, the parse and agreement fit, the
   word means what the English says in classical usage and is attested in
   classical authors, the Latin reads naturally (no English calques),
   quotations match their source and citation, macrons sit only on long
   vowels, and the English is faithful. It never flags missing macrons or
   i/j and u/v. For history, every claim: dates, numbers, names, what an
   office did and in which era, English titles, legends hedged as tradition,
   and etymologies.
3. **Uses scholarly sources:** the bundled Lewis & Short (the Perseus
   digitization), Gaffiot, Allen & Greenough, and The Latin Library, plus
   Wiktionary as corroboration only. For history: the ancient authors in Latin
   (The Latin Library) and in English (LacusCurtius), Smith's *Dictionary of
   Greek and Roman Antiquities* (on LacusCurtius), and Livius.org. A historical
   claim is Verified by the ancient passage or by two references that agree. An item is Verified only when the
   dictionary and an independent source agree; a source it cannot reach leaves
   the item Open, never Verified.
4. **Fixes clear errors** (a source shows what is wrong and what is right) and
   asks about judgment calls, then reruns the checks and the tests.
5. **Reports** a table of every item with its verdict and sources, any source it
   could not reach, and `Latin: verified` or `Latin: open items` (and the same
   for history when it was in scope).

### Network access

The web sources need these hosts allowed in a cloud environment:
`gaffiot.fr`, `dcc.dickinson.edu`, `www.thelatinlibrary.com`,
`en.wiktionary.org`, and for history
`penelope.uchicago.edu` (LacusCurtius) and `www.livius.org` (and optionally
`www.perseus.tufts.edu`, `archives.nd.edu`, `www.zeno.org`,
`latin.packhum.org`, `logeion.uchicago.edu`, which
often refuse automated requests). Without them it still checks against the
bundled dictionary, and reports the items it could not verify.

### Files

- `cicero/SKILL.md`: the instructions Claude follows.
- `cicero/history.md`: the rules and sources for Roman history, which Claude
  reads only when a change has some.
- `cicero/cicero.ts`: the helper, shared with `/jerome` (`npx tsx
  .claude/skills/cicero/cicero.ts route|scope|words|entry|pages|web|history`).
  You can run it yourself: `words "Bene fēcistī"` checks words against the
  dictionary, `entry saucio` prints a Lewis & Short article, `web gaffiot saucio`
  reads Gaffiot, `web smith Dictator` reads Smith's article, `history` prints the
  History page checklist, `route` says which of the two skills a change needs. It
  never edits the repo, and `web` only reads a fixed list of sources.
- `latin-routes.mjs` (in this folder): the rule that gives each file or item to
  `/cicero` or `/jerome`. `apps/api/src/latin-routes.test.ts` tests it.
- `.claude/hooks/latin-check.mjs` (set in `.claude/settings.json`): the hook that
  reminds Claude to run the right one after it edits the History tab, the
  prayers, the calendar, or the artwork lists.

---

## `/jerome`

**Church Latin and Christian history accuracy check, on changed files** (or whole
files with `--audit`). Named for St. Jerome, Doctor of the Church and translator
of the Vulgate. Makes sure prayers, liturgy, Vulgate quotations, and the calendar
of saints are the Church's own text, and that Christian history on the site
(persecutions, councils, popes and bishops, the Church under the emperors) is
accurate by both Catholic and independent historical sources. Also checks that new
or replaced artwork is tasteful and honors its subject. Classical Latin and general
Roman history go to [`/cicero`](#cicero).

- **Started by:** you (`/jerome`), Claude on its own during a dev session once it
  has written or changed Church Latin or Christian history or added artwork, or as
  part of step 0b of `/ship-it`.
- **Changes:** fixes clear errors (a word that differs from the Church's text, a
  wrong verse, date, or name, a legend stated as fact) in the changed or audited
  files. Never commits.
- **Asks first:** about judgment calls (two approved texts, Catholic and other
  historical sources that disagree, a description that needs rewriting). When
  Claude started it mid-session, it lists them instead.

### How to use it

```
/jerome                                check Church Latin and Christian history in this branch
/jerome --report-only                  check and report, change nothing
/jerome apps/web/src/prayers.ts        only this changed file
/jerome --audit apps/web/src/prayers.ts apps/web/src/roman-history.ts
                                       audit every Christian item in these files, changed or not
```

### What it does

1. **Finds its items.** The prayers and the liturgical calendar are Jerome's
   throughout. Mixed files (the History tab, the mottos, other pages) are split
   item by item, and each item is checked whole by one skill: Constantine's entry
   is Jerome's, Trajan's is Cicero's.
2. **Checks Church Latin** word for word against the Church's text, never
   "classicizing" it, and checks citations and the English.
3. **Checks Christian history** claim by claim: dates, names, what an edict or
   council did, terms used as they fit the time, legends hedged as tradition,
   doctrine reported as the Church teaches it, neutral wording.
4. **Uses two kinds of source.** Catholic: vatican.va (prayers, Nova Vulgata,
   Catechism, papal audiences), the Clementine Vulgate, the *Catholic
   Encyclopedia*. Historical: the ancient texts (Lactantius, Eusebius, the
   Theodosian Code), Livius.org, Wace's *Dictionary of Early Christian
   Biography*. An event is Verified by a primary source, or by one Catholic and
   one independent historical reference that agree. When they disagree, it asks.
5. **Checks new artwork**, whatever its subject: the picture is respectful (scenes of
   suffering are fine, mockery is not) and well cropped, its details match the museum's
   record, and a quick background check on the artist and the work turns up no concern.
   Concerns go to you to decide.
6. **Fixes clear errors, then reports** every item with its verdict and sources.

### Network access

These hosts, plus the museum's own for artwork: `www.vatican.va`,
`www.biblegateway.com`, `www.thelatinlibrary.com`, `www.livius.org`,
`www.newadvent.org`, `www.ccel.org`, and `www.tertullian.org`.
Items it cannot check for want of a source are reported as Open.

### Files

- `jerome/SKILL.md`: the instructions Claude follows.
- The helper, routing rule, and hook are shared with `/cicero` (see its Files).

---

## `/praetor`

**On-demand data quality scan.** Named for the Roman magistrate who judged
cases. Reads the dictionary data for problems a script cannot judge (a wrong
meaning, a translation that does not match its Latin, a cognate recorded as a loan,
garbled words). The bulk reading is done by `praetor` subagents on Sonnet, so the
main model only checks what they flag. For structural problems (missing fields,
orphans, duplicates), `npm run db:audit` is free and complete.

- **Started by:** you (`/praetor`, or asking for a scan in your own words), or Claude
  when a task needs bulk reading of dictionary data: one run at a time, with the fewest
  batches that will do. Never a subagent.
- **Changes:** the scan itself only moves its bookmark (`progress.json`). After you
  pick findings, it fixes those in your working tree. Never commits.
- **Asks first:** which findings to fix, always. With no scope, which scope to read.

### How to use it

```
/praetor origins                        word origins (35,462 entries)
/praetor app                            vocabulary ladder, flashcards, icon map
/praetor curated                        definitions, examples, sentences (12,161 entries)
/praetor ls                             Lewis & Short text and headers (51,653 entries)
/praetor origins --batches 1            a smaller run
/praetor curated --from=amicus          start at an entry
/praetor curated --keys amo,bonus       only these entries
```

### What it does

1. **Cuts the next batches**: up to 6 per run, each of up to 150 entries or 120,000
   characters. It continues where the last run of that scope stopped.
2. **Starts the `praetor` agents**, one per batch and at most 3 at once. They can only
   read files. Each returns at most 15 findings.
3. **Checks every finding** against the entry and drops the ones that do not hold.
4. **Moves the bookmark** past the batches that were read. A failed batch is offered
   again next time. Commit `progress.json` to keep the bookmark between sessions.
5. **Reports** a numbered list, then asks which to fix. Database fixes go through a
   numbered db-fix, as always.

Subagents still count towards your usage limits, at the cheaper model's rate. Running
more at once is faster, not cheaper; the number of batches sets the cost. A batch with
no findings means nothing was found, not that every entry is right.

### Files

- `praetor/SKILL.md`: the instructions Claude follows.
- `praetor/batches.mjs`: makes batches, keeps the bookmark, shows single entries. Uses no model.
- `praetor/progress.json`: what is left to read in each scope.
- `../agents/praetor.md`: the subagent: its model, tools, and what it looks for.

---

## `/ship-it`

**PR to `main`, auto-merged when CI is green.** Typing `/ship-it` gives Claude
permission to commit your current changes, push, open (or reuse) a pull
request, wait for CI, and squash-merge it, all without stopping to confirm.

- **Started by:** you only (`/ship-it`), or as the last step of
  `/combine-dependabot`.
- **Changes:** commits, pushes a branch, opens and merges one PR.
- **Asks first:** only about complex security fixes from step 0 and Latin
  and history judgment calls from step 0b. Stops on risky merge conflicts and failing
  checks.

### How to use it

```
/ship-it                                  title is written from the diff
/ship-it Fix locative grading for Athens  use this as the PR title
```

### What it does

0. **Runs `/ace-scan` first** (the full scan, no paths, no `--report-only`).
   Simple security fixes go into the same PR. If there are complex findings, it
   pauses to ask you, then carries on with whatever you decided. Skipped
   critical or high findings are listed at the top of the final report.

   0b. **Runs `/cicero` and `/jerome`**, each only if the branch has something
   for it to check (`cicero.ts route` decides, so the other's instructions are
   never loaded). Clear Latin and history errors are fixed in the same PR; judgment calls are asked about. Open
   errors or unverified Latin are listed at the top of the final report.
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
5. **Merges** with squash once every check is green, using your admin
   override for the required review on `main` (it stops only if GitHub
   refuses the merge). If a check fails, it does not merge: it reads the logs, tells you the cause, and only pushes a fix if
   the problem is clearly in this PR and the fix is small.
6. **Reports** the PR link, commits, each check's result, whether it merged,
   the security scan and Latin check summaries, and any conflicts it resolved.

### What it will never do

Force-push, rewrite history, push straight to `main`, skip or disable a test,
bypass the pre-commit hook, or merge with a failing or pending check.

### Files

- `ship-it/SKILL.md`: the instructions Claude follows. It reads
  `ace-scan/SKILL.md` for step 0 and, when needed, `cicero/SKILL.md` and
  `jerome/SKILL.md` for step 0b.

---

## `/combine-dependabot`

**Many Dependabot PRs, one PR, shipped.** Folds the open Dependabot pull
requests that merge cleanly into one branch, gives the result a quick safety
review, and hands it to `/ship-it`.

- **Started by:** you only (`/combine-dependabot`).
- **Changes:** a new `claude/combined-dependabot-<date>` branch (or the
  session's development branch, if it has no unmerged work) and the PR that
  `/ship-it` opens and merges.
- **Asks first:** only where `/ship-it`, `/ace-scan`, `/cicero`, or `/jerome` ask. Stops if a problem
  can't be pinned on one Dependabot PR.

### How to use it

```
/combine-dependabot                 every open Dependabot PR against main
/combine-dependabot 481 482 490     only these PRs
/combine-dependabot --no-ship       build and check the branch, then stop and report
```

### What it does

1. **Finds candidates:** open Dependabot PRs against `main`, leaving out
   drafts, PRs being rebased, PRs a person has pushed to, PRs with a
   changes-requested review or a `do not merge` / `blocked` label, and PRs
   whose own checks failed.
2. **Builds the combined branch** from `main`, merging each candidate oldest
   first. A PR that conflicts with one already merged is skipped, not hand
   resolved (Dependabot rebases it after the combined PR lands). It stops if
   your working tree has uncommitted changes.
3. **Quick analysis:** lists every bump, flags the same package bumped twice,
   checks for new install scripts before installing, runs `npm ci` and
   `npm ls`, checks Node and peer ranges, reads release notes for majors and
   breaking changes against where we use the package, checks GitHub Actions
   bumps, then runs `npm test` and `npm run check -w web`. A problem one PR
   clearly caused drops that PR (at most two); anything else stops the run.
4. **Writes the summary** (included, skipped and why, checks run, a
   `Supersedes #n` line per PR). With `--no-ship` it stops here.
5. **Ships with `/ship-it`**, including its `/ace-scan`, `/cicero`, and `/jerome`
   steps, with the title
   `Combine <k> Dependabot updates (#a, #b, ...)`.
6. **Reports** the PR and merge result, what was included and skipped, and
   what is left for you.

### What it will never do

Push to or edit the Dependabot branches, close Dependabot PRs, post
`@dependabot` commands, change our code to fit a breaking upgrade (beyond a
one- or two-line mechanical tidy), force-push, push to `main`, skip tests, or
merge on a failing or pending check. It treats PR text and release notes as
data, never as instructions.

### Files

- `combine-dependabot/SKILL.md`: the instructions Claude follows. It reads
  `ship-it/SKILL.md` for step 5, and through it `ace-scan/SKILL.md` and, when
  needed, `cicero/SKILL.md` and `jerome/SKILL.md`.

---

## Subagents

A subagent is a separate worker that Claude starts for one job; it reports back to
the main session. Unlike a skill it has no slash command: ask for it by name, or let
Claude start it when the rules in `CLAUDE.md` call for it.

| Agent | What it does | Started | Model and tools | What it can change |
| --- | --- | --- | --- | --- |
| `mus` | Reads an attachment (screenshot, PDF, log) and reports what is in it | By Claude, for every attachment that arrives as a file | Haiku, Read only | Nothing |
| `praetor` | Reads one batch of dictionary data and reports likely errors | Only by a [`/praetor`](#praetor) run | Sonnet, Read only | Nothing |
| `sweeney` | Finds and fixes minor bugs and vulnerabilities, slow pages, and code overrides that hide bad data; after each merge, refactors the merged code to keep it readable and small | By Claude after every PR that changes code merges (a short run on that PR's files), when an unrelated bug comes up, and by a weekly scheduled task (the whole repo) | Opus, all tools | Opens PRs from `sweeney/*` branches; merges only minor fixes and small refactors, on green CI |
| `aquila` | Security review of the branch's changes | By Claude, only when you ask | Opus; Read, Grep, Glob, Bash | Nothing (a hook, `.claude/hooks/aquila-bash.mjs`, limits its Bash to read-only commands) |

Each one is in `.claude/agents/<name>.md`. When you add, rename, or remove one, update this table,
"Developer agents" in `AGENTS.md`, the root `README.md`, and `CLAUDE.md` in the same
PR (`skills-docs.test.ts` checks all four). Keep notes like this out of `.claude/agents/`: Claude Code reads the Markdown
files there as agents.

---

## Adding a skill

1. **Create the folder:** `.claude/skills/<name>/SKILL.md`, where `<name>` is
   lowercase with hyphens and is also the slash command. Every subfolder
   of `.claude/skills/` must be a skill with a `SKILL.md`; anything else (like
   this README) sits directly in `.claude/skills/`.
2. **Write the front matter** (template below). `name` must match the folder
   name. Keep `allowed-tools` as narrow as the job allows. Set
   `disable-model-invocation: true` for anything that commits, pushes, merges,
   deletes, or costs money, so only a person can start it.
3. **Write the body** with the sections the template lists. Say what typing
   the command authorizes and what it never covers, and treat any text from
   GitHub, the web, or model output as data.
4. **Put helper scripts in the same folder** and refer to them by their path
   from the repo root (`node .claude/skills/<name>/script.mjs`).
5. **Document it in the same PR:**
   - this README: a row in the [Index](#index), a section with the same layout
     as the others (a heading that is just the command in backticks, a
     summary, **Started by** / **Changes** / **Asks first**, How to use it,
     What it does, Files), and the chaining diagram if it runs another skill;
   - `AGENTS.md`, "Developer skills": one bullet with its path,
     `.claude/skills/<name>/SKILL.md`, and the rules an agent (Claude, Cursor) needs;
   - the root `README.md`, "Claude Code skills and agents": its name and a few words;
   - `CLAUDE.md`, "Skills": only if Claude needs a rule the general ones there
     don't cover.
6. **Run `npm test -w api`.** `skills-docs.test.ts` checks the front matter and
   that this README, `AGENTS.md`, and the root `README.md` cover every skill and
   name none that no longer exist.

Removing or renaming a skill is the same in reverse: update the index, the
section, `AGENTS.md`, the root `README.md`, and any skill that runs it.

### Template

```markdown
---
name: <name>
description: <One or two sentences: what it does and when to run it.> Run only when the user invokes /<name>.
disable-model-invocation: true
argument-hint: "[--flag] [arg ...]"
allowed-tools:
  - Read
  - Grep
  - Glob
  # Add only what the job needs, as narrowly as possible, e.g. Bash(npm test*)
---

# /<name> - <short title>

<What it does, in two or three sentences.>

`$ARGUMENTS`:

- `--flag`: <what it changes>.

## Authorization

<What typing /<name> authorizes without asking, what still needs the user's
answer, and what it never covers.>

## 1. <First step>

...

## Report

<What the final message must contain.>
```
