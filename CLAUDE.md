# CLAUDE.md

## Mission

This is a free, non-profit, educational tool for anyone who wants to study, learn, or look up Latin. Nothing may put profit ahead of learners: no ads, paywalls, or paid tiers. When there is a choice to make, favor what helps learners (accuracy, clear explanations, accessibility, fast pages).

[`AGENTS.md`](AGENTS.md) holds the detailed project rules and is not loaded automatically. Read the section that covers your task before you start:

- the tutor, its prompts, or the Claude API calls: the opening section and "Magister test contract"
- anything the browser loads, or anything logged or stored about visitors: "Privacy: no third parties, no tracking"
- any picture the site shows: "Artwork"
- `apps/api/lewis_short.db`, word origins, or `apps/api/db-fixes/`: "Dictionary data"
- skills or subagents: "Developer skills" and "Developer agents"

## UI text rules

User-facing copy (labels, buttons, headings, placeholders, tooltips, error messages) has no em dashes. Use a hyphen (-), a comma, a colon, parentheses, or a separate sentence, whichever reads best. This covers `apps/web/src/`, `apps/web/public/`, `apps/web/index.html`, and `apps/api/src/`, test files excepted.

## No third parties, no tracking

Visitors' browsers load and contact only this site, and the app does not track them. Self-host fonts, scripts, and images, and keep both CSPs same-origin. If something seems to need another host, ask me first. `apps/web/server.test.mjs` is the backstop.

## Artwork

All artwork on the site must be tasteful and honor the people and events it depicts. Jesus was crucified, and Christians have been martyred in every age: art that shows their suffering is welcome, as long as it does not mock them. Run `/jerome` on any artwork you add or replace, before telling me it is done. `AGENTS.md`, "Artwork", has the details.

## How to approach a feature request

- Find the real cause in the code before designing, and tell me in a line or two what it is (for example: "scenes are picked at random from one flat list, whatever the level").
- When I name a model to follow (such as LLPSI), apply its principles with original content, not a copy of its material.
- Keep one source of truth for data (one JSON file) and wire it through the existing pipelines (`npm run tutor:sync`, tests) instead of scattering constants.
- Put fixed content in the cached Magister system prompt and only the small per-request part in `context`; otherwise the prompt cache stops hitting and every call costs full price.
- When restructuring, keep what already works: reassign existing items (scenes, examples) instead of dropping them, and keep the old tests' guarantees.
- Validate data in tests: every Latin word a dictionary headword, no duplicates, coverage of the old lists.
- Make defaults structured and level-appropriate. Anything the student customizes (`theme`, `vocabulary`, `notes`, and the other custom fields) overrides them, at the student's own risk.
- Send a short progress update while working. End with what changed, the trade-offs (cost, what is not enforced), and what was not verified.

## Write human-readable code

Write code that I can read and follow. If I can understand it, so can you, and it takes fewer tokens to read and maintain.

- Give each file, component, and function one job, and a name that says what it is. When one grows a second job, split it. Split by meaning, not to reach a line count.
- Before writing a helper, component, or style, look for one that exists and use it (`apps/web/src/json.ts`, `Button.svelte`, and `WordSection.svelte` in the web app; `errors.ts` and `json-values.ts` in `apps/api/src/`). When the same code appears a second time, share it.
- Prefer plain, direct code to clever code: full words for names, early returns over deep nesting, and a list or table over a long chain of near-identical branches or markup.
- Keep data (word lists, labels, options) apart from the logic that uses it.
- Comment on why, not what. Delete dead code instead of leaving it or commenting it out.
- Tidy the code your task touches; ask before a wider refactor. A refactor keeps behavior the same: leave existing tests unmodified, compare before and after, and tell me about any difference.
- `apps/api/src/dictionary/` is mirrored file by file in `apps/api-rs`, so change its structure only together with the Rust port.

## Skills

Project skills live in `.claude/skills/`. A skill's `SKILL.md` is authoritative: follow it without stopping to confirm, except where it says to ask or stop. Starting a skill authorizes that run only. When one skill runs another (`/combine-dependabot` runs `/ship-it`, which runs `/ace-scan`, `/cicero`, and `/jerome`), read the inner `SKILL.md` and follow it inline.

**User-only skills.** A skill with `disable-model-invocation: true` in its front matter runs only when I type its command; otherwise suggest it as a next step at most. Today that is every skill except `/cicero`, `/jerome`, and `/praetor`. You may still run `node .claude/skills/ace-scan/scan.mjs` on its own as a check: it changes nothing.

**Latin and history checks.** Once you have written or changed Latin or history content, run the matching check yourself before telling me the work is done:

- `/cicero`: classical Latin and general Roman history
- `/jerome`: Church Latin and Christian history, and all artwork

Such content includes UI text, curated definitions or sentences, mottos, prayers, the liturgical calendar, prompt examples, dictionary code that generates forms, and the History tab. If unsure which check applies, `npx tsx .claude/skills/cicero/cicero.ts route` says; read only that one. They check changed files only (`--audit <paths>` checks whole files). When you start one yourself, fix clear errors and list the judgment calls for me instead of asking.

**Changing skills.** When you add, rename, or remove one, follow "Adding a skill" in `.claude/skills/README.md`, which lists the docs to update in the same PR. Change this section only if its general rules don't cover the new skill.

## Subagents

Project subagents live in `.claude/agents/`:

- `mus` reads attachments: see "Attachments"
- `praetor` reads batches of dictionary data: see "Praetor"
- `sweeney` does maintenance: see "Sweeney"
- `aquila` reviews the branch's changes for security. Start it only when I ask for it or for a security review of my changes. Relay its findings and fix nothing until I pick.

When you add, rename, or remove an agent, update "Developer agents" in `AGENTS.md`, "Subagents" in `.claude/skills/README.md`, the root `README.md`, and this file in the same PR. `apps/api/src/skills-docs.test.ts` checks these docs and the skill docs.

## Attachments: read them with a Haiku subagent

This section is for the main agent. If you are a subagent, including `mus`, open the files you were given yourself.

To save main-model usage, have the `mus` subagent (Haiku, Read only) read any attachment that arrives as a file: a screenshot, image, PDF, log, or anything else. Start it with `run_in_background: false`, one agent for all the attachments in a message, and give it the paths and what you need from them. Then work from its report.

- Ask for exact transcriptions of visible text, errors, and code; the UI state, layout, and anything that looks wrong; for a long file, a summary plus quotes of the parts that bear on the task; and a plain statement of what it could not read or is unsure of.
- If the report leaves out something the task depends on, follow up with `SendMessage`. If that still falls short, tell me what is missing.
- An image placed inline in my message is already in your context, so use it directly. Read source files and test output yourself, as usual.

## Praetor (data quality scans)

To save main-model usage, bulk reading of dictionary data for quality problems goes through the `/praetor` skill, whose `praetor` subagents (Sonnet, Read only) do the reading. Don't do that bulk reading yourself or with another kind of agent, and don't open the batch pages in the main context.

- You may start a run yourself (main agent only) when I ask for a scan in my own words or the task needs bulk reading of dictionary data. Do one run per request or task, with the fewest batches that will do, and tell me in a line what it will read.
- A run has at most 3 `praetor` agents at once and 6 in all, retries included. If more is left to read, give me the command for the next run instead of starting another.
- Findings are leads: check each against its entry before you report it, and change no data until I have picked the findings to fix.
- To look up single entries, use `node --no-warnings .claude/skills/praetor/batches.mjs show`. For counts of structural problems, use `npm run db:audit`, which needs no model.

## Sweeney (maintenance subagent)

Start the `sweeney` agent in the background, without asking first:

- after every PR of mine merges, as a short post-merge run: give it only the PR number. It checks the files that PR touched for bugs, then for refactors that make the code more readable or smaller, even if the app gets no faster. Skip it for Sweeney's own PRs (`sweeney/*`), which would loop, and for PRs that changed no code;
- when a bug, crash, slow page, or slow API call comes up that is not the current task.

Run one at a time; if more PRs merge meanwhile, start one run for all of them when it finishes. It skips anything an open PR already covers, and a weekly scheduled task runs a full sweep of the repo. Relay its final report: what it merged, which PRs are open, and what it left alone.

## Enforced by hooks

Hooks in `.claude/settings.json` back up the rules above. When one refuses a call, follow its reason; don't reword the call to get past it.

- `.claude/hooks/guard-edits.mjs` (Edit, Write, MultiEdit): refuses an edit that adds an em dash to UI source, or a third-party request, tracking SDK, or wider CSP to the web client. Text already in a file never blocks an edit.
- `.claude/hooks/user-only-skills.mjs` (Skill): refuses a user-only skill unless my latest message typed its command, and always from a subagent.
- `.claude/hooks/delegate-attachments.mjs` (Read): refuses images and PDFs to the main agent.
- `.claude/hooks/aquila-bash.mjs` (Bash): holds the `aquila` agent to read-only `git` commands and `npm audit`. It affects no other agent.
- `.claude/hooks/guard-env-files.mjs` (Bash): refuses every agent a command that names a `.env` file, because those files hold API keys. `permissions.deny` in the same settings file refuses the Read and Edit tools. If you need a setting from one, ask me.
- `.claude/hooks/latin-check.mjs` (after an edit): reminds you to run `/cicero` or `/jerome` after edits to the History tab, the prayers, the calendar, or the artwork lists. It refuses nothing.
