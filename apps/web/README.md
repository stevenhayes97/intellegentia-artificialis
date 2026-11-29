# Magister web

Svelte 5 + Vite + TypeScript page for the Latin tutor.

This service stays separate from the Express API in `apps/api`. Railway runs it with `npm start` (`node server.mjs`).

- `GET /health` - healthcheck
- `GET /config.js` - sets `window.API_URL` to `""` so the browser calls same-origin `/api/…`
- `/api/*` - reverse-proxied to the upstream `API_URL` (server env only; not exposed in config.js)
- `POST /api/client-report` - browser fetch failures logged on stderr (`component":"tutor-web"`)
- everything else - the built tutor page

`npm run dev` starts Vite on port 5173 and expects the API at `http://localhost:3000`. `npm run build` writes `dist/`, which `npm start` serves.
