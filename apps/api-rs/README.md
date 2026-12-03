# api-rs

A Rust port of two endpoints from `apps/api`, as a first step in deciding whether to move the API to Rust:

- `GET /api/paradigm?q=&kind=noun|verb&letterform=i|j`: the declension or conjugation table for a headword
- `GET /api/word-of-the-day?letterform=i|j`
- `GET /health`

Every other route stays in the TypeScript API. Nothing is deployed from here yet: the web app and Railway still use `apps/api`.

## Layout

Each file in `src/dictionary/` ports the TypeScript module of the same name in `apps/api/src/dictionary/` (`paradigm.rs` is `paradigm.ts`, and so on), and keeps its structure and comments so the two can be read side by side. A change to the grammar in one must be made in the other until the TypeScript version is retired.

- `src/js.rs`: string helpers with JavaScript semantics (`slice` with negative indexes, `indexOf`, `trim`), indexed by char
- `src/regex_js.rs`: backtracking regexes (`fancy-regex`) for the patterns that need lookahead, with match positions in chars
- `src/server.rs`: routes, the `WEB_ORIGIN` CORS rule and the 100-requests-a-minute limit, as in `apps/api/src/app.ts`

The service reads `apps/api/lewis_short.db` read-only. Set `LEWIS_SHORT_DB` to use another path, and `PORT` for the port (default 3000).

## Run

```sh
cargo run --release            # http://localhost:3000
cargo test
```

## Checking it against the TypeScript API

`golden/dump.ts` records what the TypeScript code returns for every headword in the dictionary (as a noun and as a verb, a tenth of them in both letterforms), a list of typed-query edge cases, the whole word-of-the-day pool and two years of word-of-the-day dates. The `golden` binary recomputes each answer in Rust and prints any that differ:

```sh
npm ci                                                         # from the repository root
npx tsx apps/api-rs/golden/dump.ts > /tmp/ts.jsonl             # slow: about an hour (see --shard in dump.ts)
cargo run --release --bin golden -- /tmp/ts.jsonl > /tmp/diff.jsonl
```

It exits with status 1 if any line differs.
