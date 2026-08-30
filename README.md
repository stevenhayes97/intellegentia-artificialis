# intellegentia-artificialis

**Magister** is a Cursor agent that generates English or Latin practice sentences and grades the opposite-language translation.

The agent contract lives in [`AGENTS.md`](AGENTS.md), [`.cursor/skills/magister/SKILL.md`](.cursor/skills/magister/SKILL.md), and [`agent/schemas/`](agent/schemas/). Callers send one JSON object (`workflow: "generate"` or `"grade"`) and get one JSON object back.

The HTTP API and one-page UI live in `apps/api` and `apps/web`. See [`BUILD.md`](BUILD.md) for Railway later.

## Run the API and UI

Needs Node.js 22.13+ and a Cursor API key from [Cursor Dashboard → Integrations](https://cursor.com/dashboard/integrations).

```powershell
npm install
$env:CURSOR_API_KEY = "cursor_..."
npm run dev:api
```

In a second terminal:

```powershell
npm run dev:web
```

Open `http://localhost:5173`. The page talks to `http://localhost:3000`.

## Run the SDK example

Requires Node.js 22.13+ and a Cursor API key from [Cursor Dashboard → Integrations](https://cursor.com/dashboard/integrations).

```powershell
$env:CURSOR_API_KEY = "cursor_..."
npm install
npm run example
```

[`examples/sdk-example.ts`](examples/sdk-example.ts) is a minimal `@cursor/sdk` script: it asks Grok 4.6 for one beginner English sentence, then submits a (deliberately imperfect) Latin translation for a grade. The HTTP API in `apps/api` uses the same Cursor Agent SDK loop.

The example runs a **local** agent against this repo (`settingSources: ["project"]`, `tools: []`) so Magister's instructions load and the model cannot edit files.
