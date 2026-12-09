# Contributing

Thanks for helping. Setup is in [`README.md`](README.md). Project rules for people and coding agents are in [`AGENTS.md`](AGENTS.md) and [`CLAUDE.md`](CLAUDE.md).

## Before you open a pull request

Run the same checks as CI from the repository root:

```
npm install
npm test
npm run check -w web
```

If you change `apps/api-rs`, also run these in that folder:

```
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked --release
```

## House rules

- Work on a branch and open a pull request against `main`.
- **Dictionary data:** never edit `apps/api/lewis_short.db` by hand. Add a numbered, idempotent script to `apps/api/db-fixes/`, then run `npm run db:fix` and `npm run db:audit` and commit the refreshed audit report. See `AGENTS.md`.
- **Tutor rules:** the files under `apps/api/tutor/` are a cached system prompt. Run `npm run tutor:sync` after changing shared rules, and keep per-request content out of them.
- **Dictionary logic:** `apps/api-rs` mirrors `apps/api/src/dictionary/`. A fix in one belongs in the other.
- **UI text:** no em dashes in user-facing copy. Use a hyphen, comma, colon, parentheses, or a new sentence.
- Do not skip or weaken tests to get a green build.

## Reporting a grading problem

If the tutor graded a translation wrongly, use the report button in the Sentences tab, or open an issue with the `tutor-grading` label. For security problems, see [`SECURITY.md`](SECURITY.md).
