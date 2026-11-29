# Tutor project

This directory is the Cursor project root for the API process. `src/magister.ts` and `src/magister-audit.ts` point the SDK here (`cwd`, `settingSources: ["project"]`, `tools: []`).

Railway’s API service root is `apps/api`, so the deploy does not include the monorepo root. The contract in this folder travels with the API:

- `AGENTS.md` - tutor-only framing: Magister persona, the JSON reply contract, and auditor requests. It is not a copy of the repo-root `AGENTS.md`, which describes a coding agent.
- `.cursor/rules/magister.mdc` - the magister skill's rules as an `alwaysApply` rule. The agents have no tools, so they cannot fetch a skill on demand; only `AGENTS.md` and always-applied rules reach the model. Built from `.cursor/skills/magister/SKILL.md` by `npm run tutor:sync`. Edit the skill, then re-run the sync.
- `agent/schemas/` - copies of the repo-root schemas.

`src/tutor-context.test.ts` checks the rule and schemas against the repo-root originals when both trees are present.
