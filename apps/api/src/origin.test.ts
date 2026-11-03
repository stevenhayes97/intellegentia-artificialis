import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { allowedWebOrigins, publicOrigin } from "./origin.ts";

describe("publicOrigin", () => {
  it("keeps a full URL and drops a trailing slash", () => {
    assert.equal(publicOrigin("https://web.example.com/", "http://localhost:5173"), "https://web.example.com");
  });

  it("treats a Railway public domain as https", () => {
    assert.equal(publicOrigin("web-production.up.railway.app", "http://localhost:5173"), "https://web-production.up.railway.app");
  });

  it("uses http for a bare localhost host", () => {
    assert.equal(publicOrigin("localhost:5173", "http://localhost:3000"), "http://localhost:5173");
  });

  it("falls back when the value is blank", () => {
    assert.equal(publicOrigin("  ", "http://localhost:5173"), "http://localhost:5173");
  });
});

describe("allowedWebOrigins", () => {
  it("accepts comma-separated hosts", () => {
    assert.deepEqual(
      allowedWebOrigins("https://a.example.com, web-production.up.railway.app", "http://localhost:5173"),
      ["https://a.example.com", "https://web-production.up.railway.app"],
    );
  });
});
