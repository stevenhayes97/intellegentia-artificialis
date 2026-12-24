# Multi-word lookup

A page for looking up many words at once. It runs only on your computer: it is not part of the website, is never deployed, and needs no API key.

From the repository root:

```
npm install
npx tsx multi-lookup/server.ts
```

Then open `http://localhost:4000` (set `PORT` to use another port). Startup takes about 10 seconds.

- Type one search per line, in Latin or English. A line can be a phrase (`young girl`, `to run`).
- Every line gets its own table, in the order you typed them. Each line is a separate request, so tables fill in as answers arrive and one failed search does not affect the rest.
- Latin words can be inflected: `agricolae` finds agricola, `amaverunt`, `amare`, `amantem`, and `amandi` find amo.
- Only words with curated definitions are listed. When there are none, the table says "No relevant results".

It reads the site's own dictionary code (`apps/api/src/dictionary/`), so fixes there apply here too.

Tests: `npx tsx --test multi-lookup/lookup.test.ts`
