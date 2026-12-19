import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { allowedWebOrigins, publicOrigin } from "./origin.ts";

describe("publicOrigin", () => {
  // Checks that a full URL is kept and its trailing slash is removed.
  // Browsers send origins without a trailing slash, so a slash in config would make CORS reject the web app.
  it("keeps a full URL and drops a trailing slash", () => {
    assert.equal(publicOrigin("https://web.example.com/", "http://localhost:5173"), "https://web.example.com");
  });

  // Checks that a bare Railway public domain becomes an https origin.
  // Railway gives the domain without a scheme, and the deployed site is only served over https.
  it("treats a Railway public domain as https", () => {
    assert.equal(
      publicOrigin("web-production.up.railway.app", "http://localhost:5173"),
      "https://web-production.up.railway.app",
    );
  });

  // Checks that a bare localhost host becomes an http origin.
  // Local development runs without TLS, so treating localhost as https would block the dev web app.
  it("uses http for a bare localhost host", () => {
    assert.equal(publicOrigin("localhost:5173", "http://localhost:3000"), "http://localhost:5173");
  });

  // Checks that a blank value falls back to the default origin.
  // An empty WEB_ORIGIN must still leave the local web app allowed rather than allowing nothing.
  it("falls back when the value is blank", () => {
    assert.equal(publicOrigin("  ", "http://localhost:5173"), "http://localhost:5173");
  });
});

describe("allowedWebOrigins", () => {
  // Checks that a comma-separated WEB_ORIGIN gives a list of normalized origins.
  // The API may need to accept several web front ends at once, such as a custom domain and the Railway domain.
  it("accepts comma-separated hosts", () => {
    assert.deepEqual(
      allowedWebOrigins("https://a.example.com, web-production.up.railway.app", "http://localhost:5173"),
      ["https://a.example.com", "https://web-production.up.railway.app"],
    );
  });
});
