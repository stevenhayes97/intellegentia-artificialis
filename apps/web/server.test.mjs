import assert from "node:assert/strict";
import { once } from "node:events";
import { chmod, mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { apiUrlFrom, createWebServer, HEADERS_TIMEOUT_MS, REQUEST_TIMEOUT_MS, SECURITY_HEADERS } from "./server.mjs";
import { acceptedEncodings } from "./accepted-encodings.mjs";
import { brotliCompressSync, brotliDecompressSync, gunzipSync, gzipSync } from "node:zlib";

describe("apiUrlFrom", () => {
  // Checks that the API URL defaults to the local API when unset or blank.
  // Local development should work without setting any variables.
  it("defaults to the local API", () => {
    assert.equal(apiUrlFrom(undefined), "http://localhost:3000");
    assert.equal(apiUrlFrom("  "), "http://localhost:3000");
  });

  // Checks that an explicit API origin is kept and its trailing slash is removed.
  // A trailing slash would produce double slashes in proxied paths.
  it("keeps an explicit origin and strips a trailing slash", () => {
    assert.equal(apiUrlFrom("http://localhost:3000/"), "http://localhost:3000");
    assert.equal(apiUrlFrom("https://api.example.com/"), "https://api.example.com");
  });

  // Checks that a bare host gets http for localhost and https for anything else.
  // Hosting dashboards often give the host without a scheme, and the proxy needs a full URL.
  it("adds a scheme to a bare host", () => {
    assert.equal(apiUrlFrom("localhost:4000"), "http://localhost:4000");
    assert.equal(apiUrlFrom("api.example.com"), "https://api.example.com");
  });
});

describe("web server", () => {
  let server;
  let base;
  let distDir;
  const apiUrl = 'https://api.example.com/path?"<script>';

  before(async () => {
    distDir = await mkdtemp(join(tmpdir(), "magister-web-"));
    await mkdir(join(distDir, "assets"));
    await writeFile(join(distDir, "index.html"), "<!doctype html><title>Magister</title>");
    await writeFile(join(distDir, "assets", "app.js"), "console.log(1)\n");

    server = createWebServer({ distDir, apiUrl });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const { port } = server.address();
    base = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    server.close();
    await once(server, "close");
    await rm(distDir, { recursive: true, force: true });
  });

  /** GET with the path sent as written; fetch would remove the dot segments first. */
  function rawGet(path) {
    return new Promise((resolvePromise, reject) => {
      const { port } = server.address();
      const req = request({ host: "127.0.0.1", port, path, method: "GET" }, (res) => {
        res.resume();
        res.on("end", () => resolvePromise(res));
      });
      req.on("error", reject);
      req.end();
    });
  }

  // Checks that a static file that exists but cannot be read answers 500 and the server stays up.
  // An unhandled read stream error used to throw and take the whole web process down.
  it("answers 500 for an unreadable static file and keeps serving", { skip: process.getuid?.() === 0 }, async () => {
    const file = join(distDir, "assets", "locked.js");
    await writeFile(file, "console.log(2)\n");
    await chmod(file, 0o000);
    try {
      const res = await fetch(`${base}/assets/locked.js`);
      assert.equal(res.status, 500);
      await res.text();
      const ok = await fetch(`${base}/health`);
      assert.equal(ok.status, 200);
    } finally {
      await chmod(file, 0o644);
    }
  });

  // Checks that GET /health answers 200 with ok true.
  // The host uses this route to decide whether the web server is up.
  it("GET /health", async () => {
    const res = await fetch(`${base}/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });
  });

  // Checks that /deploy-info reports the environment, build time and commit link, uncached.
  // This is how we confirm which version is live after a deploy.
  it("GET /deploy-info", async () => {
    await writeFile(join(distDir, "build-meta.json"), JSON.stringify({ builtAt: "2026-03-20T12:00:00.000Z" }) + "\n");
    const prev = {
      RAILWAY_ENVIRONMENT_NAME: process.env.RAILWAY_ENVIRONMENT_NAME,
      RAILWAY_GIT_COMMIT_SHA: process.env.RAILWAY_GIT_COMMIT_SHA,
      RAILWAY_SERVICE_NAME: process.env.RAILWAY_SERVICE_NAME,
    };
    process.env.RAILWAY_ENVIRONMENT_NAME = "production";
    process.env.RAILWAY_GIT_COMMIT_SHA = "d0beb8f5c55b36df7d674d55965a23b8d54ad69b";
    process.env.RAILWAY_SERVICE_NAME = "web";
    try {
      const res = await fetch(`${base}/deploy-info`);
      assert.equal(res.status, 200);
      assert.equal(res.headers.get("cache-control"), "no-store");
      const body = await res.json();
      assert.equal(body.ok, true);
      assert.equal(body.status, "live");
      assert.equal(body.environment, "production");
      assert.equal(body.deployedAt, "2026-03-20T12:00:00.000Z");
      assert.match(body.github.commitUrl, /d0beb8f5/);
    } finally {
      for (const [key, value] of Object.entries(prev)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });

  // Checks that /config.js sets an empty, same-origin API_URL as uncached JavaScript, even when the configured API URL contains script-like text.
  // The browser must call the API through this server's /api proxy, and the configured URL must never be written into a script where it could inject code.
  it("injects a same-origin API_URL for the browser", async () => {
    const res = await fetch(`${base}/config.js`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") ?? "", /javascript/);
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.equal(await res.text(), `window.API_URL = "";\n`);
  });

  // Checks that robots.txt is served as plain text.
  // Crawlers expect text/plain and may ignore the file otherwise.
  it("serves robots.txt as plain text", async () => {
    await writeFile(join(distDir, "robots.txt"), "User-agent: *\nAllow: /\n");
    const res = await fetch(`${base}/robots.txt`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "text/plain; charset=utf-8");
    assert.match(await res.text(), /Allow: \//);
  });

  // Checks that .jpg files are served with the image/jpeg content type.
  // The site's photographs would not display with the wrong content type under the strict security headers.
  it("serves jpeg photographs with an image content type", async () => {
    await writeFile(join(distDir, "assets", "photo.jpg"), "not-a-real-jpeg");
    const res = await fetch(`${base}/assets/photo.jpg`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "image/jpeg");
  });

  // Checks that the built page and its assets are served.
  // This is the basic job of the web server.
  it("serves the built page and assets", async () => {
    const page = await fetch(`${base}/`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /Magister/);

    const asset = await fetch(`${base}/assets/app.js`);
    assert.equal(asset.status, 200);
    assert.match(await asset.text(), /console\.log/);
  });

  // Checks that hashed /assets/ files are cached for a year and the page is revalidated.
  // Repeat visits then skip re-downloading the bundle, while a deploy still shows up on reload.
  it("caches hashed assets and revalidates the page", async () => {
    const asset = await fetch(`${base}/assets/app.js`);
    await asset.text();
    assert.equal(asset.headers.get("cache-control"), "public, max-age=31536000, immutable");
    for (const path of ["/", "/some/route"]) {
      const page = await fetch(`${base}${path}`);
      await page.text();
      assert.equal(page.headers.get("cache-control"), "no-cache", path);
    }
  });

  // Checks that a dot-segment path under /assets/ that resolves to the page is not cached for a year.
  // Otherwise a CDN could pin an old index.html under that URL and never show a new deploy there.
  it("does not cache the page for a year through /assets/../", async () => {
    for (const path of ["/assets/../index.html", "/assets/%2e%2e/index.html"]) {
      const res = await rawGet(path);
      assert.equal(res.statusCode, 200, path);
      assert.equal(res.headers["cache-control"], "no-cache", path);
    }
  });

  // Checks that static files carry an ETag and Last-Modified, and a matching revalidation gets 304.
  // With no-cache on the page, the browser asks on every load; a 304 avoids sending the page again.
  it("answers revalidation with 304", async () => {
    const first = await fetch(`${base}/`);
    await first.text();
    const etag = first.headers.get("etag");
    const lastModified = first.headers.get("last-modified");
    assert.ok(etag);
    assert.ok(lastModified);

    const byEtag = await fetch(`${base}/`, { headers: { "If-None-Match": etag } });
    assert.equal(byEtag.status, 304);
    assert.equal(byEtag.headers.get("cache-control"), "no-cache");

    const byDate = await fetch(`${base}/some/route`, { headers: { "If-Modified-Since": lastModified } });
    assert.equal(byDate.status, 304);

    const stale = await fetch(`${base}/`, { headers: { "If-None-Match": 'W/"stale"' } });
    assert.equal(stale.status, 200);
    assert.match(await stale.text(), /Magister/);
  });

  // Checks that routes without a file extension fall back to the app page, while a missing asset gets 404.
  // The single-page app handles its own routes, but a missing script must not be answered with HTML.
  it("falls back to the page for extensionless routes and 404s missing assets", async () => {
    const route = await fetch(`${base}/practice`);
    assert.equal(route.status, 200);
    assert.match(await route.text(), /Magister/);

    const missing = await fetch(`${base}/assets/missing.js`);
    assert.equal(missing.status, 404);
  });

  // Checks that an encoded path traversal outside the build folder gets 404.
  // Files outside the build, such as package.json, must never be served.
  it("rejects path traversal", async () => {
    const res = await fetch(`${base}/%2e%2e/%2e%2e/package.json`);
    assert.equal(res.status, 404);
  });

  // Checks that the security headers, including a CSP with script-src self and frame-ancestors none, are sent on the page, assets, config and errors.
  // These headers block injected scripts and clickjacking, and they must cover every response.
  it("sends security headers on the page, assets, and errors", async () => {
    for (const path of ["/", "/assets/app.js", "/config.js", "/assets/missing.js"]) {
      const res = await fetch(`${base}${path}`);
      await res.text();
      for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
        assert.equal(res.headers.get(name), value, `${path} ${name}`);
      }
    }
    const csp = SECURITY_HEADERS["Content-Security-Policy"];
    assert.match(csp, /script-src 'self';/);
    assert.match(csp, /frame-ancestors 'none'/);
  });

  // The app is a free tool with no analytics or trackers: the browser may load and contact only
  // this site. A third-party host in the policy or the page (fonts, CDN, badge, analytics) fails.
  it("allows no third-party hosts in the CSP or the page", async () => {
    const csp = SECURITY_HEADERS["Content-Security-Policy"];
    assert.doesNotMatch(csp, /https?:|\*|\.[a-z]{2,}\b/i, csp);
    const html = await readFile(new URL("./index.html", import.meta.url), "utf8");
    assert.doesNotMatch(html, /(src|href)=["'](https?:)?\/\//i);
  });

  // Checks that POST to a non-API route gets 405.
  // Only the /api proxy accepts writes, and other routes should refuse them clearly.
  it("rejects POST to non-API routes", async () => {
    const res = await fetch(`${base}/`, { method: "POST" });
    assert.equal(res.status, 405);
  });
});

describe("web server timeouts", () => {
  // Checks that the server sets header and request timeouts, with the header timeout no longer than the request timeout.
  // Without limits, slow clients could hold connections open and exhaust the server.
  it("bounds how long a client may take to send its request", () => {
    const server = createWebServer({ distDir: process.cwd(), apiUrl: "http://localhost:3000" });
    assert.equal(server.headersTimeout, HEADERS_TIMEOUT_MS);
    assert.equal(server.requestTimeout, REQUEST_TIMEOUT_MS);
    assert.ok(HEADERS_TIMEOUT_MS <= REQUEST_TIMEOUT_MS);
  });
});

describe("web server without a build", () => {
  // Checks that without a build folder the server still answers /health, and the page gets 404.
  // Health checks must pass during a partial deploy so the host can report the real problem.
  it("still answers /health", async () => {
    const distDir = await mkdtemp(join(tmpdir(), "magister-web-empty-"));
    const server = createWebServer({ distDir, apiUrl: "http://localhost:3000" });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const { port } = server.address();

    try {
      const health = await fetch(`http://127.0.0.1:${port}/health`);
      assert.equal(health.status, 200);
      const page = await fetch(`http://127.0.0.1:${port}/`);
      assert.equal(page.status, 404);
    } finally {
      server.close();
      await once(server, "close");
      await rm(distDir, { recursive: true, force: true });
    }
  });
});

describe("acceptedEncodings", () => {
  // Checks that Accept-Encoding is read as a set of codings, with q=0 meaning refused.
  // Sending brotli to a client that refused it would leave the page unreadable.
  it("reads codings and drops refused ones", () => {
    assert.deepEqual([...acceptedEncodings("gzip, deflate, br")], ["gzip", "deflate", "br"]);
    assert.deepEqual([...acceptedEncodings("br;q=0, gzip;q=0.5")], ["gzip"]);
    assert.deepEqual([...acceptedEncodings("BR ; q=1")], ["br"]);
    assert.deepEqual([...acceptedEncodings(undefined)], []);
  });
});

describe("web server precompressed files", () => {
  let server;
  let base;
  let distDir;
  const source = `console.log(${JSON.stringify("x".repeat(4000))});\n`;

  before(async () => {
    distDir = await mkdtemp(join(tmpdir(), "magister-web-gz-"));
    await mkdir(join(distDir, "assets"));
    await writeFile(join(distDir, "index.html"), "<!doctype html><title>Magister</title>");
    await writeFile(join(distDir, "assets", "app.js"), source);
    await writeFile(join(distDir, "assets", "app.js.br"), brotliCompressSync(source));
    await writeFile(join(distDir, "assets", "app.js.gz"), gzipSync(source));
    await writeFile(join(distDir, "assets", "only-plain.js"), source);

    server = createWebServer({ distDir, apiUrl: "http://localhost:3000" });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    base = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    server.close();
    await once(server, "close");
    await rm(distDir, { recursive: true, force: true });
  });

  /** GET with exact headers; fetch would add its own Accept-Encoding and decode the body. */
  function get(path, headers = {}) {
    return new Promise((resolvePromise, reject) => {
      const req = request(`${base}${path}`, { headers }, (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () =>
          resolvePromise({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }),
        );
      });
      req.on("error", reject);
      req.end();
    });
  }

  // Checks that the brotli copy is sent when the browser accepts it, and gzip when only gzip is accepted.
  // The bundle is several times smaller compressed, which matters most on slow phone connections.
  it("sends the brotli or gzip copy the client accepts", async () => {
    const br = await get("/assets/app.js", { "accept-encoding": "gzip, deflate, br" });
    assert.equal(br.status, 200);
    assert.equal(br.headers["content-encoding"], "br");
    assert.equal(br.headers["content-type"], "text/javascript; charset=utf-8");
    assert.equal(br.headers.vary, "Accept-Encoding");
    assert.equal(br.headers["cache-control"], "public, max-age=31536000, immutable");
    assert.equal(brotliDecompressSync(br.body).toString(), source);

    const gz = await get("/assets/app.js", { "accept-encoding": "gzip, br;q=0" });
    assert.equal(gz.headers["content-encoding"], "gzip");
    assert.equal(gunzipSync(gz.body).toString(), source);
  });

  // Checks that the plain file is sent when no coding is accepted or the build made no copy.
  // A client that cannot decode brotli or gzip must still get a readable file.
  it("falls back to the plain file", async () => {
    const plain = await get("/assets/app.js");
    assert.equal(plain.headers["content-encoding"], undefined);
    assert.equal(plain.headers.vary, "Accept-Encoding");
    assert.equal(plain.body.toString(), source);

    const noCopy = await get("/assets/only-plain.js", { "accept-encoding": "br" });
    assert.equal(noCopy.headers["content-encoding"], undefined);
    assert.equal(noCopy.body.toString(), source);
  });

  // Checks that each coding has its own ETag and a matching revalidation gets a 304.
  // A shared ETag could let a cache answer a gzip-only client with brotli bytes.
  it("gives each coding its own validator", async () => {
    const br = await get("/assets/app.js", { "accept-encoding": "br" });
    const plain = await get("/assets/app.js");
    assert.notEqual(br.headers.etag, plain.headers.etag);

    const again = await get("/assets/app.js", { "accept-encoding": "br", "if-none-match": br.headers.etag });
    assert.equal(again.status, 304);
    assert.equal(again.headers["content-encoding"], undefined);
  });
});
