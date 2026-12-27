# intellegentia-artificialis

**Magister** is the Latin-tutor test contract: it generates English or Latin practice sentences and grades the opposite-language translation.

The contract lives in [`AGENTS.md`](AGENTS.md), [`.cursor/skills/magister/SKILL.md`](.cursor/skills/magister/SKILL.md), [`.cursor/rules/magister.mdc`](.cursor/rules/magister.mdc), and [`agent/schemas/`](agent/schemas/). It runs only when the caller sends one JSON object (`workflow: "generate"` or `"grade"`) and expects one JSON object back. Any other message in this repo is a normal Cursor coding agent - prose, tools, and file edits. The rule is not always applied.

The HTTP API and one-page UI are separate apps: [`apps/api`](apps/api) (Express) and [`apps/web`](apps/web) (Svelte 5, Vite, and TypeScript). Each one installs and starts from its own directory. The web service serves its own build; it does not run inside Express. [`BUILD.md`](BUILD.md) is the original build plan, kept for history (it predates the move to Claude).

## Run the multi-word lookup locally

[`multi-lookup/`](multi-lookup/README.md) is a small page that looks up a list of Latin or English words at once. It runs only on your computer, is not deployed, and needs no API key. With Node.js 22.13+, from the repository root:

```
npm install
npx tsx multi-lookup/server.ts
```

Wait about 10 seconds for the address to appear, then open `http://localhost:4000`. Type one search per line and press **Look up**. Press Ctrl+C in the terminal to stop it.

To run the full site instead, see [Run the API and UI](#run-the-api-and-ui).

## Railway

[`.railway/railway.ts`](.railway/railway.ts) describes the whole project: the two services below, the private Rust dictionary service `api-rs`, and the `Postgres` database.

| Service | Install | Start | Health | Redeploys on |
| --- | --- | --- | --- | --- |
| `api` | `npm ci -w api` | `npm start -w api` | `GET /health` | `apps/api/**`, root `package.json`, `package-lock.json` |
| `web` | `npm ci -w web`, then `npm run build -w web` | `npm start -w web` | `GET /health` | `apps/web/**`, root `package.json`, `package-lock.json` |

Both services build from the repository root, so production installs the exact versions in the root `package-lock.json` (set through `RAILPACK_NODE_NPM_INSTALL`; Railpack would otherwise run `npm install`). Each installs only its own workspace's packages. A service redeploys only when its watch paths change, so keep runtime code inside its own app: the API carries its own tutor contract in `apps/api/tutor` (the system prompt and response schemas it sends to Claude), and the UI does not import the API package.

Set these after each service has a public domain. A bare hostname is fine; the apps add `https://`.

- **api** `ANTHROPIC_API_KEY` - Claude API key from the [Claude Console](https://platform.claude.com/settings/keys). Set a monthly spend limit there.
- **api** `WEB_ORIGIN` - the web service’s public origin (`https://…`), so CORS allows the browser; comma-separate if you use more than one URL
- **api** `REQUEST_TIMEOUT_MS` - optional HTTP socket timeout for long generate/grade calls (default `300000`, max `600000`)
- **api / web** async tutor jobs - the Sentences UI sends `X-Tutor-Async: 1` on generate/grade, gets `202` + `jobId`, and polls `GET /api/tutor/job/:jobId` so work continues if the mobile browser drops the connection; in-memory jobs need a single API replica (or sticky routing)
- **api** `MAGISTER_MODEL` - optional Claude model id for both workflows (default `claude-sonnet-5-6`)
- **api** `MAGISTER_GENERATE_MODEL` - optional Claude model id for sentence generation only (`/api/generate`); overrides `MAGISTER_MODEL`
- **api** `MAGISTER_GRADE_MODEL` - optional Claude model id for grading only (`/api/grade`); overrides `MAGISTER_MODEL`
- **api** `MAGISTER_EFFORT` - optional effort level (default `medium`; `low` | `medium` | `high` | `xhigh` | `max`)
- **api** `MAGISTER_MAX_RETRIES` - extra Claude calls allowed when a reply fails the app's own checks (generated Latin not in the dictionary, empty or off-task content). Each retry is a full paid call. Default `0`: the student sees an error and can ask again. Set `1` or `2` to retry automatically
- **api** cost - every generate and grade call logs `"event":"magister.usage"` with `inputTokens`, `cacheReadTokens`, `cacheWriteTokens`, and `outputTokens`. The Magister rules are a cached system prompt, so after the first call within five minutes `cacheReadTokens` should be about 7,000 and `inputTokens` small
- **api** `MAGISTER_LOG=1` - optional verbose Magister timing on stderr (`component":"magister"`); tutor HTTP and failures always log as `"component":"tutor"` (search deploy logs for `"event":"generate.no_sentences"`, `"event":"magister.parse_failed"`, or `"event":"http.generate.failed"`)
- **api** `TUTOR_GLOBAL_HOURLY_LIMIT` - ceiling on paid tutor calls (`/api/generate`, `/api/grade`, and `/api/translate`) across all users per hour, on top of the 5-per-minute per-IP limits (default `600`). Requests that end in an error do not count. Over the ceiling the API answers `429` with code `tutor_busy`. The count is in memory, so each API replica has its own
- **api** `TUTOR_GLOBAL_DAILY_LIMIT` - second ceiling on the same paid tutor calls across all users per 24 hours (default `3000`), so a client that keeps the hourly ceiling full all day cannot run up more than this. Requests that end in an error, including a `tutor_busy` rejection, do not count. Over the ceiling the API answers `429` with code `tutor_daily_limit`. In memory like the hourly count, so a restart or redeploy resets it
- **api** Translate tab - `POST /api/translate` with `{ "text": "..." }` (at most 500 characters) makes one Claude call and returns `{ latin, notes, remaining }`. Each client IP gets 3 translations per 24 hours; over that the API answers `429` with code `translate_limit`. Rejected input and failed calls do not use a translation. The count is in memory, so it resets when the API restarts and each replica keeps its own. Translations also count toward `TUTOR_GLOBAL_HOURLY_LIMIT`. Each call logs `"event":"translate.usage"`
- **api / web** human check - `POST /api/generate`, `/api/grade`, and `/api/translate` answer only the site's own pages. The request must carry `Sec-Fetch-Site: same-origin` (the proxied calls) or an `Origin` listed in `WEB_ORIGIN`, else `403` with code `forbidden_origin`. It must also carry an ALTCHA proof of work in `X-Altcha`: the page fetches a signed challenge from `GET /api/altcha/challenge`, solves it in background workers (about half a second on a laptop, solved ahead of time so students rarely wait), and each challenge is good for one call within 10 minutes. Without a valid, unused proof the API answers `403` with code `human_check_failed`, and the page solves a fresh one and retries once. No visible CAPTCHA and no third party: the API makes and checks challenges itself with the open-source `altcha-lib`. This raises the cost of scripted calls; it cannot stop an agent that drives a real browser, so the per-IP and global limits still apply
- **api** `ALTCHA_HMAC_SECRET` - optional secret that signs the challenges. Unset, each API process makes a random one at startup (fine for one replica; a restart only makes open pages solve a fresh proof). Set it, the same on every replica, before running more than one
- **api** `HUMAN_CHECK=off` - optional; drops both checks and the challenge route, for local scripts (such as `curl`) that call the tutor routes without a browser. The page then sends no proof
- **api** `TRANSLATE_MODEL` - optional Claude model id for the Translate tab (default `claude-sonnet-5-6`)
- **api** `TRANSLATE_EFFORT` - optional effort level for the Translate tab (default `medium`; `low` | `medium` | `high` | `xhigh` | `max`)
- **api** `GRADE_REPORT_GITHUB_TOKEN` - fine-scoped token with `issues: write` on this repo so Sentences can file `tutor-grading` disputes via `POST /api/grade-report` (falls back to a pre-filled GitHub draft in the browser when unset)
- **api** `GRADE_REPORT_GITHUB_REPO` - optional `owner/repo` override (default `stevenhayes97/intellegentia-artificialis`)
- **api** `GRADE_REPORT_GLOBAL_DAILY_LIMIT` - ceiling on disputes filed through `POST /api/grade-report` across all users per 24 hours (default `20`), on top of the 3-per-minute per-IP limit. Each filed dispute starts a `claude-issue` workflow run, so this bounds those runs too. Rejected reports and failed GitHub calls do not count. Over the ceiling the API answers `429` with code `report_limit`. In memory, so a restart or redeploy resets it
- **label** `tutor-grading` - create once with `npm run labels:tutor-grading` (same token env as above), or let the API create it on the first filed dispute after the label-bootstrap deploy
- **api** `DICTIONARY_API_URL` - optional URL of the Rust dictionary service (`apps/api-rs`); when set, Express forwards the dictionary routes there and still answers them itself if it cannot be reached. Unset to roll back. Setup: [`apps/api-rs/README.md`](apps/api-rs/README.md#railway)
- **api** `DICTIONARY_API_TIMEOUT_MS` - optional wait for the Rust dictionary service before Express answers a request itself (default `10000`)
- **web** `API_URL` - upstream tutor API host (server-side proxy target; the browser uses same-origin `/api/…`)
- **web** `WEB_TRUSTED_PROXY_HOPS` - how many reverse proxies in front of the web service append to `X-Forwarded-For` (default `1`, Railway's edge). The proxy forwards the client IP from that hop, never the leftmost entry a browser can set, so the API's per-IP limits cannot be dodged with a made-up header. The proxy also rejects API bodies over 100 KB and client reports over 8 KB with `413`
- **web** deploy logs - search `"component":"tutor-web"` for `proxy.in`, `proxy.failed`, and `client.report` when the UI shows a generic tutor error

`WEB_ORIGIN` is still the **page** origin the API should allow when requests include an `Origin` header (including proxied tutor calls). If the UI is at `https://intellegentiaartificialis.ai`, set `WEB_ORIGIN=https://intellegentiaartificialis.ai` on **api** (comma-separate every URL you use to open the site).

### Rolling back the Claude switch

The move from Cursor to Claude for the tutor is one commit, and `CURSOR_API_KEY` stays set on the api service, so the previous build still runs as is.

1. **Fastest:** in Railway, open the **api** service, then **Deployments**, find the last deploy before the switch, and choose **Redeploy** (or **Rollback**). No code change is needed.
2. **In git:** revert the merge (`git revert -m 1 <merge commit>`) or the commit itself, and push to `main`.

The api and web services can be rolled back separately. The old web app still works against the new API (it skips its warm-session call when the API no longer offers one), and the new web app works against the old API.

`PORT` comes from Railway. When the CLI is linked to the project, preview the file with `railway config plan`, then apply it with `railway config apply`.

**Read the plan before every apply.** Railway deletes any service, database, or variable that is on Railway but not in the file, including the data in a database. Stop if the plan lists anything to destroy that you did not mean to remove. When you add a resource or variable in the Railway dashboard, add it to the file too (`preserve()` keeps a variable's value out of the repository).

## Run the API and UI

Needs Node.js 22.13+ and a Claude API key from the [Claude Console](https://platform.claude.com/settings/keys).

Put the API key in gitignored `apps/api/.env`. `npm run dev:api` loads that file. `npm start` does not, so production still uses the service environment.

```
ANTHROPIC_API_KEY=sk-ant-...
```

```powershell
npm install
npm run dev:api
```

In a second terminal:

```powershell
npm run dev:web
```

Open `http://localhost:5173`. Vite serves the Svelte page, which talks to `http://localhost:3000`. `npm start` in `apps/web` serves the production build and still reads `API_URL` at runtime.

## Run the example

Requires Node.js 22.13+ and a Claude API key.

```powershell
npm install
npm run example
```

The example reads `ANTHROPIC_API_KEY` from `apps/api/.env`, or from the environment when that variable is already set.

[`examples/sdk-example.ts`](examples/sdk-example.ts) asks Magister (Claude Sonnet 5.6, medium effort) for one beginner English sentence, then submits a deliberately imperfect Latin translation for a grade. It uses the same code as `/api/generate` and `/api/grade`, so it prints the `magister.usage` token lines too.

## Artwork

All artwork on the site must be tasteful and honor the people and events it depicts. Jesus was crucified, and Christians have been martyred in every age: art that shows their suffering is welcome, as long as it does not mock them. It must also be free to use, with its source and license listed in [`apps/web/images/SOURCES.md`](apps/web/images/SOURCES.md).

## Claude Code skills and agents

The repo carries its own tooling for coding agents:

- **Skills** (`.claude/skills/`), run as slash commands: `/ace-scan` (security scan), `/cicero` (classical Latin and Roman history check), `/jerome` (Church Latin, Christian history, and artwork check), `/praetor` (dictionary data quality scan), `/ship-it` (PR, CI, merge), and `/combine-dependabot`. `/cicero` and `/jerome` also run in CI on Sweeney's and other contributors' pull requests that touch Latin, history, or artwork ([workflow](.github/workflows/latin-check.yml)).
- **Subagents** (`.claude/agents/`): `mus` (reads attachments), `praetor` (reads data for `/praetor`), `sweeney` (maintenance), and `aquila` (security review of a branch's changes).

[`.claude/skills/README.md`](.claude/skills/README.md) is the guide to all of them. The rules agents follow are in [`AGENTS.md`](AGENTS.md) and [`CLAUDE.md`](CLAUDE.md).

## Contributing and security

See [`CONTRIBUTING.md`](CONTRIBUTING.md) for the checks to run before a pull request. Report vulnerabilities privately as described in [`SECURITY.md`](SECURITY.md).

## License

[MIT](LICENSE)
