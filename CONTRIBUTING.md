# Contributing

Thanks for helping. Setup is in [`README.md`](README.md). Project rules for people and coding agents are in [`AGENTS.md`](AGENTS.md) and [`CLAUDE.md`](CLAUDE.md).

## Before you open a pull request

Run the same checks as CI from the repository root:

```
npm install
npm run lint
npm test
npm run check -w web
```

`npm run lint` checks formatting with Prettier (settings in `.prettierrc.json`, skipped paths in `.prettierignore`). Run `npm run format` to fix it.

If you change `apps/api-rs`, also run these in that folder:

```
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked --release
```

## Sentences and Translate tabs: bring your own key

The Sentences and Translate tabs call the Claude API (`/api/generate`, `/api/grade`, and `/api/translate`). The project does not share its API key, so to run or test these tabs locally you need your own Anthropic API key:

1. Create a key in the [Claude Console](https://platform.claude.com/settings/keys) and set a monthly spend limit there. You pay for the calls you make.
2. Put it in the gitignored `apps/api/.env` file, which `npm run dev:api` loads (see [`README.md`](README.md#run-the-api-and-ui)):

   ```
   ANTHROPIC_API_KEY=sk-ant-...
   ```

3. Never commit the key or paste it into an issue or pull request.

Without a key, those routes answer `503` ("Set ANTHROPIC_API_KEY to call the Claude API."). The other tabs work without one.

## House rules

- Work on a branch and open a pull request against `main`.
- **Dictionary data:** never edit `apps/api/lewis_short.db` by hand. Add a numbered, idempotent script to `apps/api/db-fixes/`, then run `npm run db:fix` and `npm run db:audit` and commit the updated `lewis_short.db.part*` files, their checksum, and the refreshed audit report. See `AGENTS.md`.
- **Tutor rules:** the files under `apps/api/tutor/` are a cached system prompt. Run `npm run tutor:sync` after changing shared rules, and keep per-request content out of them.
- **Dictionary logic:** `apps/api-rs` mirrors `apps/api/src/dictionary/`. A fix in one belongs in the other.
- **UI text:** no em dashes in user-facing copy. Use a hyphen, comma, colon, parentheses, or a new sentence.
- Do not skip or weaken tests to get a green build.

## Reporting a grading problem

If the tutor graded a translation wrongly, use the report button in the Sentences tab, or open an issue with the `tutor-grading` label. For security problems, see [`SECURITY.md`](SECURITY.md).
