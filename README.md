# intellegentia-artificialis

**Magister** is a Cursor agent that generates English or Latin practice sentences and grades the opposite-language translation.

The agent contract lives in [`AGENTS.md`](AGENTS.md), [`.cursor/skills/magister/SKILL.md`](.cursor/skills/magister/SKILL.md), and [`agent/schemas/`](agent/schemas/). Callers send one JSON object (`workflow: "generate"` or `"grade"`) and get one JSON object back.

A later HTTP API and UI can reuse those schemas; see [`BUILD.md`](BUILD.md).

## Run the SDK example

Requires Node.js 22.13+ and a Cursor API key from [Cursor Dashboard → Integrations](https://cursor.com/dashboard/integrations).

```powershell
$env:CURSOR_API_KEY = "cursor_..."
npm install
npm run example
```

[`examples/sdk-example.ts`](examples/sdk-example.ts) is a minimal `@cursor/sdk` script: it asks Grok 4.6 for one beginner English sentence, then submits a (deliberately imperfect) Latin translation for a grade. It is only a demo; a real API would own this loop.

The example runs a **local** agent against this repo (`settingSources: ["project"]`, `tools: []`) so Magister's instructions load and the model cannot edit files.
