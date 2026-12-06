# Railway networking follow-up (to do from a computer)

Found on 2026-12-06 while reviewing what bots could do to the site.

## Problem

The **web** service reaches the API over the public internet: its deploy log shows
`API_URL=https://intellegentiaartificialis.dev`, a custom domain attached to the **api** service.
Each request goes out through Railway's edge and back in, and the edge appends the web service's own
IP to `X-Forwarded-For`. The API trusts one proxy hop (`app.set("trust proxy", 1)` in
`apps/api/src/app.ts`), so it very likely sees every visitor as the web server's IP. That means all
users share one set of per-IP limits:

- 5 generate and 5 grade calls a minute (`apps/api/src/routes/generate.ts`, `grade.ts`)
- 3 translations a day (`apps/api/src/routes/translate.ts`)
- 3 grade reports a minute (`apps/api/src/routes/grade-report.ts`)

To confirm first: the api logs for `/api/generate` show the client IP; if every request has the
same IP, this is it.

## Fix

1. In the **api** service's deploy log, find `api listening on http://localhost:XXXX` and note the
   port (`PORT`, set by Railway; the code falls back to 3000).
2. In the **web** service's Variables, set `API_URL=http://api.railway.internal:XXXX` (plain `http`).
3. After web redeploys, check its log prints the new `API_URL=` line, then generate and grade a
   sentence on the live site.
4. Check the api logs again: requests should now show different client IPs.

## Then clean up the api service's public domains

- `api-production-5bf9.up.railway.app`: not used by the web service or anything in the repo. Safe
  to delete (only breaks anything pointed at it by hand).
- `intellegentiaartificialis.dev`: once step 2 is done, the web service no longer needs it. Before
  removing it, check which address the site is opened at and which service holds that domain. If
  nothing outside Railway calls the API directly, remove it so the API is reachable only through
  the web service.
- If the API keeps a public domain, keep `WEB_ORIGIN` on the api service listing only the site's
  own origins.

## Make the Postgres database private (like api-rs)

Found on 2026-12-06 during a security review. Only the **api** service talks to Postgres (request
and sentence-generate logs), so the database does not need to be reachable from the internet.

1. On the **Postgres** service's Variables, note `DATABASE_URL` (private host
   `postgres.railway.internal`) and `DATABASE_PUBLIC_URL` (public host `*.proxy.rlwy.net`).
2. On the **api** service, check `DATABASE_URL`. If it points at the public `*.proxy.rlwy.net` host
   or references `DATABASE_PUBLIC_URL`, change it to `${{Postgres.DATABASE_URL}}` (the private one).
3. Redeploy api, generate and grade a sentence on the live site, and check the api deploy log has
   no `postgres pool error:` or `failed to insert api_request_logs row:` lines. New rows should
   appear in the `api_request_logs` table.
4. On the **Postgres** service, Settings, Networking: remove the public TCP Proxy. Local tools
   (psql, TablePlus) stop connecting after this; turn the proxy back on briefly when you need one.
5. Add `DATABASE_URL: preserve()` to the api service's `env` in `.railway/railway.ts`. It is set only
   in the dashboard today, and a variable missing from that file is deleted by the next
   `railway config apply`.
6. Optional: give the api a Postgres role that can only `INSERT` into the log tables instead of
   the default superuser.

Delete this file once done.
