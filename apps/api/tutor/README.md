# Tutor project

This directory is the Cursor project root for the API process. `src/magister.ts` points the SDK here (`cwd`, `settingSources: ["project"]`).

Railway’s API service root is `apps/api`, so the deploy does not include the monorepo root. The contract in this folder (`AGENTS.md`, the magister skill, and `agent/schemas`) travels with the API.

Keep these copies aligned with the repo-root originals. `src/tutor-context.test.ts` checks that when both trees are present.
