# Tutor contract

This directory holds what the API sends to Claude on every generate and grade call (`src/magister-model.ts`).

Railway’s API service root is `apps/api`, so the deploy does not include the monorepo root. The contract in this folder travels with the API:

- `AGENTS.md` - tutor-only framing: Magister persona, the JSON reply contract, and untrusted-data rules. It is not a copy of the repo-root `AGENTS.md`, which describes a coding agent.
- `.cursor/rules/magister.mdc` - the magister skill's rules. The API strips the frontmatter and sends `AGENTS.md` plus this rule body as one cached system prompt. Built from `.cursor/skills/magister/SKILL.md` by `npm run tutor:sync`. Edit the skill, then re-run the sync.
- `agent/schemas/` - copies of the repo-root schemas. The `success` definitions become the structured-output schemas for generate and grade.

Changing any of these files changes the cached prompt, so the first call after a deploy pays a one-time cache write.

`src/tutor-context.test.ts` checks the rule and schemas against the repo-root originals when both trees are present.
