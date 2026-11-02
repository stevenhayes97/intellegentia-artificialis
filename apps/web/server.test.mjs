import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { apiUrlFrom, createWebServer } from "./server.mjs";

describe("apiUrlFrom", () => {
  it("defaults to the local API", () => {
    assert.equal(apiUrlFrom(undefined), "http://localhost:3000");
    assert.equal(apiUrlFrom("  "), "http://localhost:3000");
  });

  it("keeps an explicit origin and strips a trailing slash", () => {
    assert.equal(apiUrlFrom("http://localhost:3000/"), "http://localhost:3000");
    assert.equal(apiUrlFrom("https://api.example.com/"), "https://api.example.com");
  });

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

  it("GET /health", async () => {
    const res = await fetch(`${base}/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });
  });

  it("injects API_URL without letting the value break out of the script", async () => {
    const res = await fetch(`${base}/config.js`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") ?? "", /javascript/);
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.equal(await res.text(), `window.API_URL = ${JSON.stringify(apiUrl)};\n`);
  });

  it("serves robots.txt as plain text", async () => {
    await writeFile(join(distDir, "robots.txt"), "User-agent: *\nAllow: /\n");
    const res = await fetch(`${base}/robots.txt`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "text/plain; charset=utf-8");
    assert.match(await res.text(), /Allow: \//);
  });

  it("serves jpeg photographs with an image content type", async () => {
    await writeFile(join(distDir, "assets", "photo.jpg"), "not-a-real-jpeg");
    const res = await fetch(`${base}/assets/photo.jpg`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "image/jpeg");
  });

  it("serves the built page and assets", async () => {
    const page = await fetch(`${base}/`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /Magister/);

    const asset = await fetch(`${base}/assets/app.js`);
    assert.equal(asset.status, 200);
    assert.match(await asset.text(), /console\.log/);
  });

  it("falls back to the page for extensionless routes and 404s missing assets", async () => {
    const route = await fetch(`${base}/practice`);
    assert.equal(route.status, 200);
    assert.match(await route.text(), /Magister/);

    const missing = await fetch(`${base}/assets/missing.js`);
    assert.equal(missing.status, 404);
  });

  it("rejects path traversal", async () => {
    const res = await fetch(`${base}/%2e%2e/%2e%2e/package.json`);
    assert.equal(res.status, 404);
  });

  it("rejects methods other than GET and HEAD", async () => {
    const res = await fetch(`${base}/`, { method: "POST" });
    assert.equal(res.status, 405);
  });
});

describe("web server without a build", () => {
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
