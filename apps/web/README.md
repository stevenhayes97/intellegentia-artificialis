# Magister web

Svelte 5 + Vite + TypeScript page for the Latin tutor.

This service stays separate from the Express API in `apps/api`. Railway runs it with `npm start` (`node server.mjs`).

- `GET /health` — healthcheck
- `GET /config.js` — sets `window.API_URL` from the `API_URL` environment variable
- everything else — the built tutor page, which calls `POST /api/generate` and `POST /api/grade`

`npm run dev` starts Vite on port 5173 and expects the API at `http://localhost:3000`. `npm run build` writes `dist/`, which `npm start` serves.
