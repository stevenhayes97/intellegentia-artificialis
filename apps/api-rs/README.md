# api-rs

A Rust port of the dictionary endpoints from `apps/api`, as a first step in deciding whether to move the API to Rust:

- `GET /api/paradigm?q=&kind=noun|verb&letterform=i|j`: the declension or conjugation table for a headword
- `GET /api/words?q=&mode=dictionary|latin|english&pos=&letterform=i|j`: type-ahead suggestions
- `GET /api/search?q=&mode=dictionary|latin|english&pos=&letterform=i|j`: search by Latin form or English gloss
- `GET /api/lookup?q=&mode=&context=&letterform=i|j`: curated learner glosses for a query, ranked with an optional Latin context sentence
- `GET /api/words/:key?letterform=i|j`: the word page (summary, pronunciation, tables, adjective degrees, verb government, curated definitions and sentence, Lewis & Short senses)
- `GET /api/word-of-the-day?letterform=i|j`
- `GET /health`

Every dictionary route is ported; the tutor and other non-dictionary routes stay in the TypeScript API. Nothing is deployed from here yet: the web app and Railway still use `apps/api`.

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

`golden/dump.ts` records what the TypeScript code returns for every headword in the dictionary (as a noun and as a verb, a tenth of them in both letterforms), the word page for every entry key (a tenth in both letterforms), suggestions and search for edge cases in every mode and part-of-speech filter and for Latin and English queries drawn from the dictionary, lookups of the words of the curated sentences with each sentence as context, lists of typed-query and raw-key edge cases, the whole word-of-the-day pool and two years of word-of-the-day dates. The `golden` binary recomputes each answer in Rust and prints any that differ:

```sh
npm ci                                                         # from the repository root
npx tsx apps/api-rs/golden/dump.ts > /tmp/ts.jsonl             # slow: about an hour (see --shard in dump.ts)
cargo run --release --bin golden -- /tmp/ts.jsonl > /tmp/diff.jsonl
```

It exits with status 1 if any line differs.

`--only=word` (or `paradigm`, `list`, `lookup`, `daily`, comma-separated) limits the dump to some record types. The word pages alone take about ten seconds across eight shards:

```sh
for k in 0 1 2 3 4 5 6 7; do npx tsx apps/api-rs/golden/dump.ts --only=word --shard=$k/8 > /tmp/word.$k.jsonl & done; wait
cat /tmp/word.*.jsonl > /tmp/word.jsonl
cargo run --release --bin golden -- /tmp/word.jsonl
```
