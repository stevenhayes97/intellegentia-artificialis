# api-rs

A Rust port of the dictionary endpoints from `apps/api`, as a first step in deciding whether to move the API to Rust:

- `GET /api/paradigm?q=&kind=noun|verb&letterform=i|j`: the declension or conjugation table for a headword
- `GET /api/words?q=&mode=dictionary|latin|english&pos=&letterform=i|j`: type-ahead suggestions
- `GET /api/search?q=&mode=dictionary|latin|english&pos=&letterform=i|j`: search by Latin form or English gloss
- `GET /api/lookup?q=&mode=&context=&letterform=i|j`: curated learner glosses for a query, ranked with an optional Latin context sentence
- `GET /api/words/:key?letterform=i|j`: the word page (summary, pronunciation, tables, adjective degrees, verb government, curated definitions and sentence, Lewis & Short senses)
- `GET /api/word-of-the-day?letterform=i|j`
- `GET /health`

Every dictionary route is ported; the tutor and other non-dictionary routes stay in the TypeScript API. `src/dictionary/form_recognizer.rs` also ports the form recognizer behind the tutor's generate check (`is_recognized_latin_form`: is this token a headword or an inflected form of one). No route serves it yet, and the TypeScript generate check still uses its own copy. The web app still calls only the Express API, which forwards the dictionary routes here when `DICTIONARY_API_URL` is set (see [Deploy](#deploy)).

## Layout

Each file in `src/dictionary/` ports the TypeScript module of the same name in `apps/api/src/dictionary/` (`paradigm.rs` is `paradigm.ts`, and so on), and keeps its structure and comments so the two can be read side by side. A change to the grammar in one must be made in the other until the TypeScript version is retired.

- `src/js.rs`: string helpers with JavaScript semantics (`slice` with negative indexes, `indexOf`, `trim`), indexed by char
- `src/regex_js.rs`: backtracking regexes (`fancy-regex`) for the patterns that need lookahead, with match positions in chars
- `src/server.rs`: routes, the `WEB_ORIGIN` CORS rule and the 100-requests-a-minute limit, as in `apps/api/src/app.ts`

The service reads `apps/api/lewis_short.db` read-only. That file is joined from its committed parts by `npm install`; after a pull that changed them, run `npm run db:join` (the golden check does it itself). Set `LEWIS_SHORT_DB` to use another path, and `PORT` for the port (default 3000). `RATE_LIMIT=off` turns off the 100-requests-a-minute limit, for when only the Express API reaches the service (Express already limits every request).

## Run

```sh
cargo run --release            # http://localhost:3000
cargo test
```

## Behind the Express API

`apps/api/src/dictionary-proxy.ts` forwards `GET /api/paradigm`, `/api/words`, `/api/words/:key`, `/api/search`, `/api/lookup` and `/api/word-of-the-day` to `DICTIONARY_API_URL` with the query string unchanged, and passes back the status, body, `Content-Type` and `Cache-Control`. `/health` and the tutor routes stay in Express.

- Unset `DICTIONARY_API_URL` and Express answers the dictionary routes itself, as before. That is the rollback.
- If the Rust service refuses the connection or takes longer than `DICTIONARY_API_TIMEOUT_MS` (default 10000), Express answers that request itself and logs `"component":"dictionary-proxy"`, `"event":"dictionary_proxy.failed"`.
- CORS and the rate limit run in Express before the request is forwarded, so the browser sees the same `WEB_ORIGIN` rule and one shared 100-a-minute budget for dictionary and tutor routes, as today. Express sends the client address it trusts as the only `X-Forwarded-For` entry and drops `Origin`. Set `RATE_LIMIT=off` on the Rust service so each request is counted once, not twice.

To try it locally:

```sh
(cd apps/api-rs && PORT=3001 RATE_LIMIT=off cargo run --release) &
DICTIONARY_API_URL=http://localhost:3001 npm run dev:api
curl 'localhost:3000/api/words/amo'                 # answered by Rust through Express
```

## Deploy

`Dockerfile` makes a release build. The build context is the repository root, because the image includes the dictionary, joined from `apps/api/lewis_short.db.part*` and checked against `lewis_short.db.sha256`:

```sh
docker build -f apps/api-rs/Dockerfile -t api-rs .
docker run --rm -p 3001:3000 -e RATE_LIMIT=off api-rs
```

`Dockerfile.dockerignore` limits the context to the Rust sources and the database.

### Railway

Nothing in `.railway/railway.ts` changes yet. To add the service:

1. Create a service `api-rs` from this repository with **no root directory** (the repository root), builder **Dockerfile**, Dockerfile path `apps/api-rs/Dockerfile` (or the variable `RAILWAY_DOCKERFILE_PATH=apps/api-rs/Dockerfile`), healthcheck path `/health`, and watch path `apps/api-rs/**` (every database change updates `lewis_short.db.sha256` there). Do not give it a public domain: only the api service needs to reach it, over the private network.
2. On **api-rs** set `PORT=8080` and `RATE_LIMIT=off`.
3. Once api-rs is healthy, on **api** set `DICTIONARY_API_URL=http://${{api-rs.RAILWAY_PRIVATE_DOMAIN}}:8080` and redeploy api. Check the api deploy log for `dictionary_proxy.config`, and make sure no `dictionary_proxy.failed` lines follow.
4. Add the two to `.railway/railway.ts`. A variable set only in the dashboard is deleted by the next `railway config apply`:

```ts
const apiRs = service("api-rs", {
  // Repository root: the image needs apps/api/lewis_short.db.part*.
  source: github(repo),
  build: {
    builder: "DOCKERFILE",
    dockerfilePath: "apps/api-rs/Dockerfile",
    watchPatterns: ["apps/api-rs/**"],
  },
  healthcheck: "/health",
  env: { PORT: "8080", RATE_LIMIT: "off" },
});
// In the api service's env:
//   DICTIONARY_API_URL: preserve(),
// and add apiRs to the project's resources.
```

To roll back, delete `DICTIONARY_API_URL` on api (and from `railway.ts`) and redeploy api.

## Checking it against the TypeScript API

`golden/dump.ts` records what the TypeScript code returns for every headword in the dictionary (as a noun and as a verb, a tenth of them in both letterforms), the word page for every entry key (a tenth in both letterforms), suggestions and search for edge cases in every mode and part-of-speech filter and for Latin and English queries drawn from the dictionary, lookups of the words of the curated sentences with each sentence as context, lists of typed-query and raw-key edge cases, the whole word-of-the-day pool and two years of word-of-the-day dates, and whether the form recognizer accepts each word of every sense, every alternate title, every headword and made-up forms built on each headword (about 430,000 words). The `golden` binary recomputes each answer in Rust and prints any that differ.

`golden/run.mjs` does both in one step: it runs the dump in one shard per core, caches the TypeScript answers, builds and runs the `golden` binary, and prints the first differences (all of them go to `target/golden-cache/diff.jsonl`). It exits with status 1 if any record differs.

```sh
npm ci                                       # from the repository root, once
node apps/api-rs/golden/run.mjs              # quick: every edge case plus one item in 13 (6 minutes cold, 1.5 warm)
node apps/api-rs/golden/run.mjs --full       # all 700,000 records (50 minutes cold, 10 warm)
node apps/api-rs/golden/run.mjs --full --only=word,recognize   # some record types (20 seconds cold, 5 warm)
```

Record types for `--only` are `paradigm`, `word`, `list` (`/api/words` and `/api/search`), `lookup`, `daily` (the pool and the dates) and `recognize`. `--sample=S` picks another sample size (no factor 2, 5 or 7, so the sample keeps the mix of letterforms, filters and modes); `--jobs=N` sets the number of shards; `--no-cache` keeps nothing.

The TypeScript answers are cached per record type under a hash of `golden/dump.ts`, every non-test file in `apps/api/src`, the database and the Node version ("cold" above means dumping afresh, "warm" reusing the cache; times are on 4 cores, where the TypeScript dump is most of a cold run). Porting work changes only the Rust code, so after the first run only the Rust half runs again; a change to the TypeScript API or the database dumps afresh. Use the quick run while iterating and `--full` once before merging a change that reaches beyond one record type.

By hand, the two halves are:

```sh
npx tsx apps/api-rs/golden/dump.ts --only=word --shard=0/1 > /tmp/word.jsonl   # see the options in dump.ts
cargo run --release --bin golden -- /tmp/word.jsonl                             # several files allowed
```
