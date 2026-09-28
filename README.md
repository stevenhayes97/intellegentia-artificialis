# intellegentia-artificialis

**Magister** is the Latin-tutor test contract: it generates English or Latin practice sentences and grades the opposite-language translation.

The contract lives in [`AGENTS.md`](AGENTS.md), [`.cursor/skills/magister/SKILL.md`](.cursor/skills/magister/SKILL.md), [`.cursor/rules/magister.mdc`](.cursor/rules/magister.mdc), and [`agent/schemas/`](agent/schemas/). It runs only when the caller sends one JSON object (`workflow: "generate"` or `"grade"`) and expects one JSON object back. Any other message in this repo is a normal Cursor coding agent — prose, tools, and file edits. The rule is not always applied.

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

[`examples/sdk-example.ts`](examples/sdk-example.ts) is a minimal `@cursor/sdk` script: it asks Grok 4.7 for one beginner English sentence, then submits a (deliberately imperfect) Latin translation for a grade. The HTTP API in `apps/api` uses the same Cursor Agent SDK loop.

The example runs a **local** agent against this repo (`settingSources: ["project"]`, `tools: []`). The prompt is the generate/grade JSON object, so the Magister test contract applies and `tools: []` keeps that run from editing files.
