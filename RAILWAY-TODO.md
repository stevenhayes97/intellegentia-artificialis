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

Delete this file once done.
