# CLAUDE.md

See [`AGENTS.md`](AGENTS.md) for project instructions.

## UI text rules

- No em dashes (—) anywhere in the UI. This covers labels, buttons, headings, placeholders, tooltips, error messages, and any other user-facing copy. Use a normal hyphen (-), a comma, a colon, parentheses, or a separate sentence, whichever reads best in context.

## Mission

This is a free, non-profit, educational tool for anyone who wants to study, learn, or look up Latin. Never add ads, paywalls, paid tiers, or anything else that puts profit ahead of learners. Full statement at the top of `AGENTS.md`.

## No third parties, no tracking

Never add analytics, trackers, third-party scripts, fonts, images, or any other request to another host, and never widen the CSP to allow one. Self-host instead, or ask me first. Full rule in `AGENTS.md` ("Privacy: no third parties, no tracking").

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

- Any skill with `disable-model-invocation: true` in its front matter is user-only (today, every skill in `.claude/skills/` except `/cicero`). Invoke it with the Skill tool only when I type the command; never start one yourself, suggest it as a next step at most. Subagents (Sweeney included) must not run them.
- `/cicero` (Latin and Roman history accuracy) is the exception: run it yourself once you have written or changed Latin (UI text, curated definitions or sentences, mottos, prayers, prompt examples, or dictionary code that generates forms) or Roman history content (the History tab: `apps/web/src/roman-history.ts`, `History.svelte`; a hook in `.claude/settings.json` reminds you after each edit there), before telling me the work is done. It checks changed files only (`--audit <paths>` checks whole files); when you start it, it fixes clear errors and lists judgment calls for me instead of asking.
- When a skill runs, follow its `SKILL.md` without stopping to confirm, except where it says to ask or stop. A skill that runs another (`/combine-dependabot` runs `/ship-it`, which runs `/ace-scan` and `/cicero`) reads that skill's `SKILL.md` and follows it inline. The authorization ends with that run.
- You may run `node .claude/skills/ace-scan/scan.mjs` on its own as a check while working; it changes nothing.
- When you add, rename, or remove a skill, follow "Adding a skill" in `.claude/skills/README.md` (it has a template): update the README, the "Developer skills" section of `AGENTS.md`, and this section only if the general rules here don't cover it, all in the same PR. `apps/api/src/skills-docs.test.ts` fails when they are out of step.

## Sweeney (maintenance subagent)

Run the `sweeney` agent (`.claude/agents/sweeney.md`) in the background without asking first:

- after a feature PR of mine merges, scoped to the files that PR touched;
- when a bug, crash, slow page, or slow API call comes up that is not the current task.

Don't start one while another Sweeney run is still in progress; it skips anything an open PR already covers. Relay its final report: what it merged, which PRs are open, and what it left alone. A weekly scheduled task also runs a full sweep.
