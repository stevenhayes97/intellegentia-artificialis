# intellegentia-artificialis

**Magister** is the Latin-tutor test contract: it generates English or Latin practice sentences and grades the opposite-language translation.

The contract lives in [`AGENTS.md`](AGENTS.md), [`.cursor/skills/magister/SKILL.md`](.cursor/skills/magister/SKILL.md), [`.cursor/rules/magister.mdc`](.cursor/rules/magister.mdc), and [`agent/schemas/`](agent/schemas/). It runs only when the caller sends one JSON object (`workflow: "generate"` or `"grade"`) and expects one JSON object back. Any other message in this repo is a normal Cursor coding agent — prose, tools, and file edits. The rule is not always applied.

The HTTP API and one-page UI are separate apps: [`apps/api`](apps/api) (Express) and [`apps/web`](apps/web) (Svelte 5, Vite, and TypeScript). Each one installs and starts from its own directory. The web service serves its own build; it does not run inside Express. See [`BUILD.md`](BUILD.md) for the longer playbook.

## Railway

[`.railway/railway.ts`](.railway/railway.ts) describes two services in one project:

| Service | Root directory | Start | Health |
| --- | --- | --- | --- |
| `api` | `apps/api` | `npm start` | `GET /health` |
| `web` | `apps/web` | `npm start` | `GET /health` |

Railway only deploys the files inside a service’s root directory. The API carries its own tutor project in `apps/api/tutor` (the SDK working directory). The UI does not import the API package.

Set these after each service has a public domain. A bare hostname is fine; the apps add `https://`.

- **api** `CURSOR_API_KEY` — Cursor API key
- **api** `WEB_ORIGIN` — the web service’s public origin (`https://…`), so CORS allows the browser; comma-separate if you use more than one URL
- **api** `REQUEST_TIMEOUT_MS` — optional HTTP socket timeout for long generate/grade calls (default `300000`, max `600000`)
- **api** warm sessions — tutor agents live in process memory on a single API instance; keep the API service at one replica (or sticky routing) so `POST /api/tutor/session` and `X-Tutor-Session` on generate/grade hit the same pod
- **api / web** async tutor jobs — the Sentences UI sends `X-Tutor-Async: 1` on generate/grade, gets `202` + `jobId`, and polls `GET /api/tutor/job/:jobId` so work continues if the mobile browser drops the connection; in-memory jobs share the same single-replica constraint as warm sessions
- **api** `MAGISTER_MODEL` — optional primary Cursor model id (default `grok-4.7`)
- **api** `MAGISTER_FAST` — set to `0` to disable fast mode (default on; passed as SDK `model.params`)
- **api** `MAGISTER_LOG=1` — optional verbose Magister timing on stderr (`component":"magister"`); tutor HTTP and failures always log as `"component":"tutor"` (search deploy logs for `"event":"generate.no_sentences"`, `"event":"magister.parse_failed"`, or `"event":"http.generate.failed"`)
- **api** `MAGISTER_AUDIT=0` — skip the Sonnet auditor pass when isolating generate failures
- **api** `GRADE_REPORT_GITHUB_TOKEN` — fine-scoped token with `issues: write` on this repo so Sentences can file `tutor-grading` disputes via `POST /api/grade-report` (falls back to a pre-filled GitHub draft in the browser when unset)
- **api** `GRADE_REPORT_GITHUB_REPO` — optional `owner/repo` override (default `stevenhayes97/intellegentia-artificialis`)
- **label** `tutor-grading` — create once with `npm run labels:tutor-grading` (same token env as above), or let the API create it on the first filed dispute after the label-bootstrap deploy
- **web** `API_URL` — upstream tutor API host (server-side proxy target; the browser uses same-origin `/api/…`)
- **web** deploy logs — search `"component":"tutor-web"` for `proxy.in`, `proxy.failed`, and `client.report` when the UI shows a generic tutor error

`WEB_ORIGIN` is still the **page** origin the API should allow when requests include an `Origin` header (including proxied tutor calls). If the UI is at `https://intellegentiaartificialis.ai`, set `WEB_ORIGIN=https://intellegentiaartificialis.ai` on **api** (comma-separate every URL you use to open the site).

`PORT` comes from Railway. Apply the file with `railway config plan` and then `railway config apply` when the CLI is linked to the project.

## Run the API and UI

Needs Node.js 22.13+ and a Cursor API key from [Cursor Dashboard → Integrations](https://cursor.com/dashboard/integrations).

Put the Cursor API key in gitignored `apps/api/.env`. `npm run dev:api` loads that file. `npm start` does not, so production still uses the service environment.

```
CURSOR_API_KEY=cursor_...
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

## Run the SDK example

Requires Node.js 22.13+ and a Cursor API key from [Cursor Dashboard → Integrations](https://cursor.com/dashboard/integrations).

```powershell
npm install
npm run example
```

The example reads `CURSOR_API_KEY` from `apps/api/.env`, or from the environment when that variable is already set.

[`examples/sdk-example.ts`](examples/sdk-example.ts) is a minimal `@cursor/sdk` script: it asks Grok 4.7 for one beginner English sentence, then submits a (deliberately imperfect) Latin translation for a grade. The HTTP API in `apps/api` uses the same Cursor Agent SDK loop.

The example runs a **local** agent against this repo (`settingSources: ["project"]`, `tools: []`). The prompt is the generate/grade JSON object, so the Magister test contract applies and `tools: []` keeps that run from editing files.
