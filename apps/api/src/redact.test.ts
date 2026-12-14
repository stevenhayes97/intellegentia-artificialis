import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { afterEach, describe, it } from "node:test";
import Anthropic from "@anthropic-ai/sdk";
import express from "express";
import { callMagisterModel, magisterModelTestHooks } from "./magister-model.ts";
import { installLogRedaction, REDACTED, redactResponses, redactSecrets, secretValues } from "./redact.ts";
import { sendError } from "./validate.ts";

// Built at runtime so the repository never holds a string shaped like a real key.
const FAKE_KEY = ["sk", "ant", "api03", "TESTONLY0123456789abcdefghijklmnop"].join("-");
const FAKE_GITHUB = `${"ghp"}_${"T".repeat(36)}`;
const FAKE_DB = "postgresql://postgres:hunter2hunter2@postgres.railway.internal:5432/railway";

const env = {
  ANTHROPIC_API_KEY: `  ${FAKE_KEY}\n`,
  GRADE_REPORT_GITHUB_TOKEN: "custom-token-without-a-known-prefix",
  DATABASE_URL: FAKE_DB,
  CURSOR_API_KEY: "short",
} as NodeJS.ProcessEnv;

describe("redactSecrets", () => {
  it("replaces every configured secret value, trimmed or not", () => {
    const out = redactSecrets(`key=${FAKE_KEY} gh=custom-token-without-a-known-prefix`, env);
    assert.equal(out, `key=${REDACTED} gh=${REDACTED}`);
  });

  it("hides the database password and the full connection string", () => {
    assert.ok(secretValues(env).includes("hunter2hunter2"));
    assert.equal(redactSecrets(FAKE_DB, env), REDACTED);
    assert.equal(redactSecrets("password hunter2hunter2 failed", env), `password ${REDACTED} failed`);
  });

  it("catches known token shapes and URL passwords even when they are not this server's", () => {
    const out = redactSecrets(`a ${FAKE_KEY} b ${FAKE_GITHUB} c postgres://u:pw12345@h/db`, {});
    assert.equal(out, `a ${REDACTED} b ${REDACTED} c postgres://u:${REDACTED}@h/db`);
  });

  it("ignores values too short to be secrets and leaves ordinary text alone", () => {
    const text = "short words: amo, amas, amat. See https://example.org/path?x=1";
    assert.equal(redactSecrets(text, env), text);
  });
});

describe("secrets never leave the api", () => {
  const saved = process.env.ANTHROPIC_API_KEY;
  afterEach(() => {
    if (saved === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = saved;
    delete magisterModelTestHooks.create;
  });

  it("does not pass Claude API error text to the student", async () => {
    magisterModelTestHooks.create = async () => {
      throw new Anthropic.APIError(400, { error: { message: `bad header ${FAKE_KEY}` } }, undefined, new Headers());
    };
    await assert.rejects(callMagisterModel("grade", "x"), (err: Error & { status?: number }) => {
      assert.equal(err.message, "The tutor is unavailable right now. Try again in a moment.");
      assert.equal(err.status, 502);
      return true;
    });
  });

  it("redacts the key from any JSON or text response", async () => {
    process.env.ANTHROPIC_API_KEY = FAKE_KEY;
    const app = express();
    app.use(redactResponses());
    app.get("/json", (_req, res) => sendError(res, new Error(`failed with ${FAKE_KEY}`)));
    app.get("/text", (_req, res) => res.send(`env ${process.env.ANTHROPIC_API_KEY}`));
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
      const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      for (const path of ["/json", "/text"]) {
        const body = await (await fetch(`${base}${path}`)).text();
        assert.ok(!body.includes(FAKE_KEY), `${path} leaked the key: ${body}`);
        assert.ok(body.includes(REDACTED), `${path}: ${body}`);
      }
    } finally {
      server.close();
      await once(server, "close");
    }
  });

  it("redacts the key from everything written to stderr", () => {
    process.env.ANTHROPIC_API_KEY = FAKE_KEY;
    const original = process.stderr.write;
    const captured: string[] = [];
    process.stderr.write = ((chunk: unknown) => {
      captured.push(typeof chunk === "string" ? chunk : Buffer.from(chunk as Uint8Array).toString("utf8"));
      return true;
    }) as typeof process.stderr.write;
    const stdoutWrite = process.stdout.write;
    try {
      installLogRedaction();
      console.error("leak?", process.env.ANTHROPIC_API_KEY);
      process.stderr.write(Buffer.from(`raw ${FAKE_KEY}\n`));
    } finally {
      process.stderr.write = original;
      process.stdout.write = stdoutWrite;
    }
    assert.equal(captured.length, 2);
    for (const line of captured) {
      assert.ok(!line.includes(FAKE_KEY), line);
      assert.ok(line.includes(REDACTED), line);
    }
  });
});
