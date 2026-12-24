# CLAUDE.md

See [`AGENTS.md`](AGENTS.md) for project instructions.

## UI text rules

- Where you might reach for an em dash in user-facing copy (labels, buttons, headings, placeholders, tooltips, error messages), use a normal hyphen (-), a comma, a colon, parentheses, or a separate sentence, whichever reads best in context. The `guard-edits.mjs` hook (see "Enforced by hooks") refuses any edit that adds an em dash to `apps/web/src/`, `apps/web/public/`, `apps/web/index.html`, or `apps/api/src/` (test files excepted).

## Mission

This is a free, non-profit, educational tool for anyone who wants to study, learn, or look up Latin. Never add ads, paywalls, paid tiers, or anything else that puts profit ahead of learners. Full statement at the top of `AGENTS.md`.

## No third parties, no tracking

The browser loads and contacts only this site: self-host fonts, scripts, and images, and keep both CSPs same-origin. If something seems to need another host, ask me first. The `guard-edits.mjs` hook refuses edits to the web client or either CSP that add a request to another host or an analytics or tracking SDK; `apps/web/server.test.mjs` is the backstop. Full rule in `AGENTS.md` ("Privacy: no third parties, no tracking").

## How to approach a feature request

This approach worked well (the vocabulary ladder, PR #423). Follow it for similar requests:

- Find the real cause in the code before designing, and tell the user in a line or two what it is (for example: "scenes are picked at random from one flat list, whatever the level").
- When the request names a model to follow (such as LLPSI), apply its principles with original content, not a copy of its material.
- Keep one source of truth for data (one JSON file) and wire it through the existing pipelines (`npm run tutor:sync`, tests) instead of scattering constants.
- Put fixed content in the cached Magister system prompt; send only the small per-request part in `context`.
- When restructuring, keep what already works: reassign existing items (scenes, examples) instead of dropping them, and keep the old tests' guarantees.
- Validate data in tests (every Latin word a dictionary headword, no duplicates, coverage of the old lists).
- Defaults should be structured and level-appropriate. Anything the student customizes (`theme`, `vocabulary`, `notes`, and the other custom fields) overrides them: use at your own risk.
- Send a short progress update while working, and end with what changed, the trade-offs (cost, what is not enforced), and what was not verified.

## Skills

Project skills live in `.claude/skills/`; full list and rules in `AGENTS.md` ("Developer skills"), human guide in `.claude/skills/README.md`.

- Any skill with `disable-model-invocation: true` in its front matter is user-only (today, every skill in `.claude/skills/` except `/cicero`, `/jerome`, and `/praetor`). It runs when I type its command; otherwise suggest it as a next step at most. The `user-only-skills.mjs` hook refuses the Skill tool for one unless my latest message typed its command, and always from a subagent (Sweeney included).
- `/cicero` (classical Latin and general Roman history) and `/jerome` (Church Latin and Christian history) are the exceptions: run the right one yourself once you have written or changed such content (UI text, curated definitions or sentences, mottos, prayers, the liturgical calendar, prompt examples, dictionary code that generates forms, or the History tab), before telling me the work is done. When unsure which, `npx tsx .claude/skills/cicero/cicero.ts route` says which the change needs; read only that one. A hook in `.claude/settings.json` reminds you after edits to the History tab, the prayers, or the calendar. They check changed files only (`--audit <paths>` checks whole files); when you start one, it fixes clear errors and lists judgment calls for me instead of asking.
- When a skill runs, follow its `SKILL.md` without stopping to confirm, except where it says to ask or stop. A skill that runs another (`/combine-dependabot` runs `/ship-it`, which runs `/ace-scan`, `/cicero`, and `/jerome`) reads that skill's `SKILL.md` and follows it inline. The authorization ends with that run.
- You may run `node .claude/skills/ace-scan/scan.mjs` on its own as a check while working; it changes nothing.
- When you add, rename, or remove a skill, follow "Adding a skill" in `.claude/skills/README.md` (it has a template): update that README, the "Developer skills" section of `AGENTS.md`, the root `README.md`, and this section only if the general rules here don't cover it, all in the same PR. `apps/api/src/skills-docs.test.ts` fails when they are out of step.

## Subagents

Project subagents live in `.claude/agents/`: `mus` (attachments), `praetor` (dictionary data scans), `sweeney` (maintenance), and `aquila` (security review of a branch's changes). The sections below say when to start the first three. Start `aquila` only when I ask for it or for a security review of my changes; relay its findings and fix nothing until I pick. When you add, rename, or remove an agent, update "Developer agents" in `AGENTS.md`, "Subagents" in `.claude/skills/README.md`, the root `README.md`, and this file, all in the same PR; the same test checks them.

## Attachments: read them with a Haiku subagent

This section is for the main agent only. If you are the `mus` subagent (or any other subagent), open the files you were given yourself: you are the reader this rule delegates to.

To save main-model usage, don't open an uploaded attachment yourself (a screenshot, image, PDF, log, or any other file). Instead, start the `mus` subagent (`.claude/agents/mus.md`: Haiku, Read only, so it costs far less to start than a general-purpose agent) with `run_in_background: false`, give it the file's path and what you need from it, and work from its report.

- Ask for a report you can act on: transcribe any visible text, error messages, and code exactly; describe the UI state, layout, and anything that looks wrong; for a long file, summarize it and quote the parts that bear on the task. Ask it to say plainly what it could not read or is unsure of.
- Send one subagent for all the attachments in a message, not one each.
- If the report is unclear or leaves out something the task depends on, ask it a follow-up with `SendMessage`. If that still falls short, tell me what is missing; don't try to get around the hook.
- A `PreToolUse` hook (`.claude/hooks/delegate-attachments.mjs`, wired in `.claude/settings.json`) enforces this for images and PDFs: it blocks the main agent from opening them with Read and lets subagents through.
- This only helps for attachments that arrive as files on disk. An image placed inline in my message is already in your context: use it directly; a subagent would only add cost.
- Don't use it for files you would read anyway as part of the code work (source files, test output you produced).

## Enforced by hooks

These `PreToolUse` hooks in `.claude/settings.json` turn rules above into hard denials. When one refuses a call, follow its reason; don't reword the call to get past it.

- `.claude/hooks/guard-edits.mjs` (Edit, Write, MultiEdit): refuses an edit that adds an em dash to UI source, or a third-party request, tracking SDK, or wider CSP to the web client. Text already in a file never blocks an edit.
- `.claude/hooks/user-only-skills.mjs` (Skill): refuses a user-only skill unless my latest message typed its command, and always from a subagent.
- `.claude/hooks/aquila-bash.mjs` (Bash): holds the `aquila` agent to read-only `git` commands, run with git hooks off, and `npm audit` (the list is in `aquila-commands.mjs`). It affects no other agent.
- `.claude/hooks/delegate-attachments.mjs` (Read): refuses images and PDFs to the main agent (see "Attachments").

## Praetor (data quality scans)

Bulk reading of dictionary data for quality problems belongs to the `praetor` subagent (`.claude/agents/praetor.md`: Sonnet, low effort, Read only), to save main-model usage. It runs only as part of a `/praetor` run. You may start that skill yourself (main agent only, never a subagent) when I ask for a scan in my own words or the task needs bulk reading of dictionary data: one run per request or task, with the fewest batches that will do, and tell me in a line what it will read.

- At most 3 `praetor` agents at once and 6 in one run, retries included. If more is left to read, tell me the command for the next run instead of starting another.
- Never open the batch pages in the main context, and never replace the scan with your own bulk read or another kind of agent. Look up single entries with `node --no-warnings .claude/skills/praetor/batches.mjs show`.
- Findings are leads: check each against the entry before you report it.
- Change no data until I have picked the findings to fix.
- For counts of structural problems, run `npm run db:audit` instead; it uses no model.

## Sweeney (maintenance subagent)

Run the `sweeney` agent (`.claude/agents/sweeney.md`) in the background without asking first:

- after a feature PR of mine merges, scoped to the files that PR touched;
- when a bug, crash, slow page, or slow API call comes up that is not the current task.

Don't start one while another Sweeney run is still in progress; it skips anything an open PR already covers. Relay its final report: what it merged, which PRs are open, and what it left alone. A weekly scheduled task also runs a full sweep.
