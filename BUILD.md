# Latin tutor: agent, API, UI, Railway

Step-by-step playbook for this repo. Goal: a student can request a Latin or English sentence, type a translation, and get a grade plus feedback.

> **Historical document.** This is the original build plan. It describes an earlier setup in which the tutor ran on xAI Grok. The tutor now calls Claude through `apps/api/src/magister-model.ts`. For current setup, scripts, and environment variables, see [`README.md`](README.md) and [`AGENTS.md`](AGENTS.md).

---

## Two different uses of Grok 4.7

Do not mix these up. They look similar and they are not the same system.

| Role | Where | What it does | Billing |
| --- | --- | --- | --- |
| **Coding agent** | Cursor model picker → Grok 4.7 | Writes this app with you | Cursor usage (the quota you still have) |
| **Latin tutor agent** | Your Railway API → xAI `grok-4.7` | Generates sentences and grades translations | xAI API key ([console.x.ai](https://console.x.ai)) |

Cursor Cloud Agents (`POST https://api.cursor.com/v1/agents`) are for working on a git repo (branches, PRs, code edits). They spin up a VM. They are the wrong runtime for “give me a sentence / grade this translation.” Do not wire the UI to Cursor Cloud Agents.

Keep Grok 4.7 selected in Cursor while you build. That is how you use the remaining Cursor quota. The live product should call xAI so student traffic does not depend on Cursor remaining usage.

```
Student  →  Web UI (Railway)  →  API (Railway)  →  xAI Grok 4.7
                 ↑
         you build this in Cursor with Grok 4.7
```

---

## What you will ship

1. **Agent contract** - system prompts + JSON shapes for generate and grade.
2. **API** - `POST /api/generate` and `POST /api/grade`. The API is the only process that holds `XAI_API_KEY`.
3. **UI** - pick direction, request a sentence, type a translation, submit for a grade.
4. **Railway** - one project, two public services (`api` and `web`).

Student loop:

1. Choose **English → Latin** or **Latin → English** (optional difficulty).
2. UI calls generate. Student sees the source sentence.
3. Student types a translation.
4. UI calls grade. Student sees score, correction, and feedback.

---

## Suggested repo layout

```
intellegentia-artificialis/
  BUILD.md
  apps/
    api/
      package.json
      src/
        index.ts           # Express process entry
        grok.ts            # xAI client
        prompts.ts         # system prompts
        schemas.ts         # request/response types
    web/
      package.json
      src/
        App.tsx
        api.ts
  railway.toml             # optional; or configure in the dashboard
```

v1 can stay in-memory (no database). Persist later if you want history.

---

## Phase 0 - Accounts and keys (do this first)

### 0.1 Cursor (already done)

- Model: **Grok 4.7**
- Use this chat (or a new Grok 4.7 chat) to implement each phase below

### 0.2 xAI key for the live tutor

1. Create an account at [console.x.ai](https://console.x.ai)
2. Create an API key
3. Confirm `grok-4.7` is available:

```powershell
curl https://api.x.ai/v1/models -H "Authorization: Bearer $env:XAI_API_KEY"
```

4. Keep the key out of git. Locally:

```powershell
$env:XAI_API_KEY = "xai-..."
```

On Railway you will set the same variable on the **api** service only. Never put it in the frontend or in `VITE_*` variables (those get baked into the browser bundle).

### 0.3 Railway

1. Account: [railway.com](https://railway.com) (GitHub login is fine)
2. CLI on Windows:

```powershell
npm i -g @railway/cli
railway login
railway --version
```

You do not need a project yet. Create it when you deploy (Phase 4).

---

## Phase 1 - Define the Latin tutor agent

The generate/grade JSON contract for Magister now lives in `AGENTS.md` and `agent/schemas/`.

This is a **prompt + JSON contract**, not a Cursor Cloud Agent.

Create `apps/api/src/prompts.ts` and `apps/api/src/schemas.ts` (names can vary). The model is always `grok-4.7`. Ask it for **JSON only** (no markdown fences) so the API can parse the result.

### Generate contract

Request body from the UI:

```json
{
  "direction": "en-la",
  "difficulty": "beginner"
}
```

- `direction`: `en-la` or `la-en`
- `difficulty`: `beginner` | `elementary` | `intermediate` | `upper-intermediate` | `advanced`

Agent JSON response (API returns this to the UI):

```json
{
  "id": "sent_01",
  "direction": "en-la",
  "difficulty": "beginner",
  "sourceLanguage": "en",
  "sourceText": "The girl walks into the forum.",
  "targetLanguage": "la",
  "hints": ["subject nominative", "present tense"],
  "referenceTranslation": "Puella in forum ambulat."
}
```

Keep `referenceTranslation` on the **server** if you do not want to leak the answer to the browser before grading. v1 can send it to the client for simplicity; v2 should store it in memory/session and only use it on `/api/grade`.

### Grade contract

Request body from the UI:

```json
{
  "direction": "en-la",
  "sourceText": "The girl walks into the forum.",
  "studentTranslation": "Puella forum ambulat.",
  "referenceTranslation": "Puella in forum ambulat.",
  "difficulty": "beginner"
}
```

Agent JSON response:

```json
{
  "score": 7,
  "verdict": "mostly_correct",
  "correctedTranslation": "Puella in forum ambulat.",
  "feedback": "Meaning is clear. You dropped the preposition in before forum (accusative of motion toward).",
  "errors": [
    {
      "span": "forum",
      "issue": "missing preposition for motion toward",
      "fix": "in forum"
    }
  ]
}
```

- `score`: integer `0`–`10`
- `verdict`: `correct` | `mostly_correct` | `partial` | `incorrect` | `needs_attempt`

### System prompt (copy into `prompts.ts`)

```
You are a Latin instructor for a web tutor.

Rules:
- Return a single JSON object. No markdown. No extra keys.
- Classical Latin spelling and macrons optional; do not require macrons to mark a student wrong if case, tense, and word choice are right.
- Prefer common textbook vocabulary (Wheelock / Cambridge / Ecce Romani range) unless the request asks otherwise.
- Grade meaning first, then grammar. A fully grammatical sentence that misses the meaning is not "correct".
- Be specific. Name the case, tense, or construction. Do not say "almost" without saying what to fix.
- If the student answer is empty or a non-attempt (“idk”, “I don’t know”, “give me the answer”, “unsure”), do not grade or reveal the key: `verdict` `needs_attempt`, score 0, empty `correctedTranslation`, polite nudge to try even a couple of words. Fragmentary translations still count as attempts.
- English→Latin: accept reasonable word-order variation (SOV vs SVO) when endings are correct.
- Latin→English: accept natural English; do not demand word-for-word calques.
- The reference is one valid rendering. Accept near-synonyms (cano / canto for “I sing in the garden”) and context-fitting senses of broad verbs (carpo: pick, pluck, gather, harvest, enjoy, seize). Acknowledge alternatives in nuanceNotes; do not mark them wrong.
```

Generate user prompt template:

```
Create one practice item.
direction: {en-la|la-en}
difficulty: {beginner|elementary|intermediate|upper-intermediate|advanced}

Return JSON:
{
  "id": string,
  "direction": "en-la" | "la-en",
  "difficulty": "...",
  "sourceLanguage": "en" | "la",
  "sourceText": string,
  "targetLanguage": "la" | "en",
  "hints": string[],
  "referenceTranslation": string
}
```

Grade user prompt template:

```
Grade this translation.
direction: {en-la|la-en}
difficulty: {beginner|elementary|intermediate|upper-intermediate|advanced}
sourceText: "..."
referenceTranslation: "..."
studentTranslation: "..."

Return JSON:
{
  "score": 0-10,
  "verdict": "correct" | "mostly_correct" | "partial" | "incorrect" | "needs_attempt",
  "correctedTranslation": string,
  "feedback": string,
  "errors": [{ "span": string, "issue": string, "fix": string }]
}
```

### Checkpoint

You can test the agent with curl against xAI before any UI exists:

```powershell
curl https://api.x.ai/v1/chat/completions `
  -H "Content-Type: application/json" `
  -H "Authorization: Bearer $env:XAI_API_KEY" `
  -d '{
    "model": "grok-4.7",
    "messages": [
      {"role": "system", "content": "You are a Latin instructor. Return JSON only."},
      {"role": "user", "content": "Create one beginner English-to-Latin sentence as JSON with sourceText and referenceTranslation."}
    ]
  }'
```

When that returns valid JSON, move on.

---

## Phase 2 - API that invokes the agent

Stack suggestion: **Node + TypeScript + Fastify** in `apps/api`. Python FastAPI is fine if you prefer; keep the same routes.

### 2.1 xAI call

OpenAI-compatible client, base URL `https://api.x.ai/v1`, model `grok-4.7`.

```ts
import OpenAI from "openai";

export const xai = new OpenAI({
  apiKey: process.env.XAI_API_KEY,
  baseURL: "https://api.x.ai/v1",
});

export async function runTutor(system: string, user: string) {
  const response = await xai.chat.completions.create({
    model: "grok-4.7",
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  });
  const text = response.choices[0]?.message?.content ?? "";
  return JSON.parse(text);
}
```

Parse defensively: if the model wraps JSON in fences, strip them. If parse fails, return `502` with a short error the UI can show.

### 2.2 Routes

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Railway healthcheck. Return `{ "ok": true }` |
| `POST` | `/api/generate` | Body: `{ direction, difficulty }`. Returns generate JSON |
| `POST` | `/api/grade` | Body: source + student translation. Returns grade JSON |

Details:

- Listen on `process.env.PORT` (Railway injects this). Default `3000` locally.
- Enable CORS for the web origin. Locally allow `http://localhost:5173`. In production set `WEB_ORIGIN` to the Railway web URL.
- Validate input (`direction` enum). Empty or non-attempt translations return `needs_attempt` instead of calling the model.
- Do not log full student answers if you care about privacy later; fine for a personal v1.
- Timeouts: Grok can take several seconds. Set a 60s route timeout so Railway does not kill the request early.

### 2.3 Local run

```powershell
cd apps\api
npm install
$env:XAI_API_KEY = "xai-..."
$env:PORT = "3000"
npm run dev
```

Smoke test:

```powershell
curl http://localhost:3000/health

curl http://localhost:3000/api/generate `
  -H "Content-Type: application/json" `
  -d '{"direction":"en-la","difficulty":"beginner"}'
```

### Checkpoint

- `/health` returns 200
- `/api/generate` returns a sentence
- `/api/grade` with a wrong translation returns a score below 10 and a useful `feedback` string

---

## Phase 3 - UI

The shipped UI is **Svelte 5 + Vite + TypeScript** in `apps/web`. It stays its own Railway service: root `apps/web`, start `npm start`, healthcheck `GET /health`. `server.mjs` injects `API_URL` at runtime through `/config.js`. Do not bake the API host in with `VITE_API_URL`, and do not fold this app into the Express process.

### 3.1 Screens (one page is enough)

1. Direction toggle: English → Latin / Latin → English
2. Difficulty select
3. **New sentence** button → `POST /api/generate`
4. Source sentence shown large
5. Optional hints (toggle)
6. Textarea for the student’s translation
7. **Grade** button → `POST /api/grade`
8. Results: score, verdict, corrected sentence, feedback, error list
9. **Another sentence** resets the form and generates again

Empty / error states:

- Loading generate
- Generate failed (show retry)
- Grade with empty textarea or “idk” / “I don’t know” (show a try-first nudge; do not reveal the answer)
- Grade failed (keep the student’s text so they do not lose work)

### 3.2 Talking to the API

```ts
const API_BASE = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

export function generate(direction: "en-la" | "la-en", difficulty: string) {
  return fetch(`${API_BASE}/api/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ direction, difficulty }),
  }).then((r) => {
    if (!r.ok) throw new Error("generate failed");
    return r.json();
  });
}
```

Local `.env`:

```
VITE_API_URL=http://localhost:3000
```

Railway: set `VITE_API_URL` to the **public** API URL (`https://….up.railway.app`) as a **build** variable on the web service. Vite inlines it at build time.

### 3.3 Local run

```powershell
cd apps\web
npm install
npm run dev
```

Open `http://localhost:5173`. Exercise both directions, a correct translation, a wrong translation, and an empty submit.

### Checkpoint

You can complete a full loop without touching Railway: request → translate → grade → see feedback.

---

## Phase 4 - Host API and UI on Railway

One Railway **project**, two **services**, same GitHub repo, different root directories.

```
Railway project: intellegentia-artificialis
  service api  →  apps/api   PORT from Railway, XAI_API_KEY secret
  service web  →  apps/web   VITE_API_URL = public API URL
```

### 4.1 Push the repo

```powershell
git add .
git commit -m "Add Latin tutor API and UI"
git push -u origin HEAD
```

(Only after you have real code. Do not commit `.env` or the xAI key.)

### 4.2 Create the project from the API folder

From the repo root, after `railway login`:

```powershell
cd apps\api
railway init --name intellegentia-artificialis
railway up --detach -m "Initial API deploy"
```

`railway up` creates the project + first service if none exists. In the [Railway dashboard](https://railway.com/dashboard):

1. Rename that service to `api` if needed
2. **Settings → Root Directory** = `apps/api` if you later connect GitHub from the repo root
3. **Variables**
   - `XAI_API_KEY` = your xAI key (secret)
   - `WEB_ORIGIN` = you will fill this after the web service has a domain
4. **Settings → Networking → Generate Domain**
5. Copy the public URL, e.g. `https://api-production-xxxx.up.railway.app`
6. Confirm `https://<api-domain>/health` returns `{ "ok": true }`

If the deploy is still building, wait until status is **SUCCESS**. A queued build is not live yet.

### 4.3 Add the web service

The implemented web service reads `API_URL` when the process starts. A rebuild is not required when the API host changes. `VITE_API_URL` is not used.

In the same project:

1. **New → GitHub Repo** (same repo) **or** `railway add --service web` then deploy from `apps/web`
2. Root Directory = `apps/web`
3. Variables (must exist **before** the first successful frontend build):
   - `VITE_API_URL` = `https://<api-domain>` (no trailing slash)
4. Generate a public domain
5. Build: Vite default (`npm run build`, output `dist`). If Railway does not detect it, set:
   - Build command: `npm run build`
   - Start / static: serve `dist` (Railway’s Nixpacks often uses `npx serve dist` or you add a `start` script)

Simplest web `package.json` start script if you need an explicit server:

```json
{
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "start": "npx --yes serve dist -s -l $PORT"
  }
}
```

On Windows locally `$PORT` is a Railway-ism; the start script only matters on Railway. You can use `serve dist -s -l tcp://0.0.0.0:$PORT` if the platform docs ask for it.

### 4.4 CORS and origins

On the **api** service set:

```
WEB_ORIGIN=https://<web-domain>
```

Redeploy api if it was already up. Browser calls go **student → public API URL**, so CORS must allow the web origin.

Do not point the browser at `*.railway.internal`. Private hostnames only work service-to-service inside Railway, not from the user’s laptop.

### 4.5 Verify on the public URLs

1. `GET https://<api-domain>/health` → `{ "ok": true }`
2. Open `https://<web-domain>`
3. New sentence → translate → grade
4. Check **api → Deployments → HTTP Logs** if generate hangs or 500s

Common failures:

| Symptom | Likely cause |
| --- | --- |
| Web loads, generate fails CORS | `WEB_ORIGIN` on **api** must include the **browser tab URL origin** (scheme + host), not the API hostname. In api logs search for `"event":"cors.rejected"` - the `origin` field is what to add (comma-separate if you use several URLs, e.g. custom domain and `*.up.railway.app`). Redeploy api after changing `WEB_ORIGIN`. |
| Generate 401/403 from xAI | `XAI_API_KEY` not set on **api**, or set on web by mistake |
| Web calls `localhost:3000` in production | `VITE_API_URL` missing at **build** time; rebuild web after setting it |
| Build succeeds, site 404 on refresh | Static server not using SPA fallback (`serve -s`) |
| Deploy CRASHED | App bound to `3000` instead of `process.env.PORT` |

---

## Phase 5 - Optional hardening (after it works)

- Store generate results in memory keyed by `id`; `/api/grade` looks up `referenceTranslation` so the browser never sees the key
- Rate-limit `/api/generate` and `/api/grade` (per IP) so a leaked URL cannot burn xAI budget
- Structured output: if xAI supports a JSON schema / response format on your account, use it instead of free-form JSON
- Add a third direction later (Latin sentence generation only: “write a sentence about X”) as `POST /api/generate` with `mode: "compose"`
- Split nothing else until the loop is reliable

---

## Prompt you can paste into a new Grok 4.7 Cursor chat

Use this when you are ready to implement rather than plan:

```
Implement the Latin tutor in this repo using BUILD.md as the spec.

- apps/api: Fastify + TypeScript, Grok 4.7 via https://api.x.ai/v1 and XAI_API_KEY
- Routes: GET /health, POST /api/generate, POST /api/grade
- apps/web: Svelte 5 + Vite + TypeScript, one page: direction, difficulty, generate, translate, grade
- Do not use Cursor Cloud Agents or @cursor/sdk at runtime
- Listen on process.env.PORT
- CORS via WEB_ORIGIN
- No database
- Do not commit secrets

When the local loop works, stop and I will deploy to Railway.
```

---

## Checklist

- [ ] xAI key works against `grok-4.7`
- [ ] Generate JSON contract implemented
- [ ] Grade JSON contract implemented
- [ ] API `/health`, `/api/generate`, `/api/grade` work locally
- [ ] UI completes request → translate → grade locally
- [ ] API deployed on Railway with `XAI_API_KEY` and public domain
- [ ] Web deployed with `VITE_API_URL` pointing at the API domain
- [ ] `WEB_ORIGIN` set; production CORS works
- [ ] Full loop works on the Railway web URL
