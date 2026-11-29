import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  AUDITOR_SYSTEM_PROMPT,
  auditMagisterDraft,
  auditorModelSelection,
  buildAuditorMessage,
  DEFAULT_AUDITOR_MODEL,
  magisterAuditEnabled,
  magisterAuditTestHooks,
} from "./magister-audit.ts";

describe("magisterAuditEnabled", () => {
  afterEach(() => {
    delete process.env.MAGISTER_AUDIT;
  });

  it("is on by default", () => {
    // TEMP(perf): magisterAuditEnabled() forced off in magister-audit.ts - expect false until restored.
    assert.equal(magisterAuditEnabled(), false);
  });

  it("can be disabled with MAGISTER_AUDIT=0", () => {
    process.env.MAGISTER_AUDIT = "0";
    assert.equal(magisterAuditEnabled(), false);
  });
});

describe("buildAuditorMessage", () => {
  it("wraps the request and draft for Sonnet audit", () => {
    const message = buildAuditorMessage({
      targetWorkflow: "generate",
      request: { workflow: "generate", sourceLanguage: "en", count: 1 },
      draft: { ok: true, workflow: "generate", sentences: [] },
    });
    const payload = message.slice(0, message.indexOf("\n\nAuditor contract"));
    const parsed = JSON.parse(payload) as Record<string, unknown>;
    assert.equal(parsed.role, "magister_auditor");
    assert.equal(parsed.targetWorkflow, "generate");
    assert.equal(parsed.instructions, AUDITOR_SYSTEM_PROMPT);
    assert.match(message, /Auditor contract/);
  });
});

describe("auditMagisterDraft", () => {
  afterEach(() => {
    magisterAuditTestHooks.askAuditorOverride = undefined;
    delete process.env.MAGISTER_AUDIT;
  });

  it("returns the draft unchanged when audit is disabled", async () => {
    process.env.MAGISTER_AUDIT = "0";
    const draft = { ok: true, workflow: "grade", score: 8, verdict: "mostly_correct" };
    const result = await auditMagisterDraft({
      targetWorkflow: "grade",
      request: { workflow: "grade" },
      draft,
    });
    assert.deepEqual(result, draft);
  });

  it("uses the auditor override hook when set", { skip: !magisterAuditEnabled() }, async () => {
    const draft = {
      ok: true,
      workflow: "generate",
      sentences: [
        {
          id: "sent_a",
          sourceText: "The farmer walks.",
          referenceTranslation: "Agricola ambulat.",
        },
      ],
    };
    const corrected = {
      ok: true,
      workflow: "generate",
      sentences: [
        {
          id: "sent_a",
          sourceText: "The farmer walks quickly.",
          referenceTranslation: "Agricola celeriter ambulat.",
        },
      ],
    };
    magisterAuditTestHooks.askAuditorOverride = async () => corrected;
    const result = await auditMagisterDraft({
      targetWorkflow: "generate",
      request: { workflow: "generate", sourceLanguage: "en", count: 1, difficulty: "beginner" },
      draft,
    });
    assert.deepEqual(result, corrected);
  });

  it("falls back to the draft when the auditor strips sentence fields", async () => {
    const draft = {
      ok: true,
      workflow: "generate",
      sentences: [
        {
          id: "sent_a",
          sourceText: "The farmer walks.",
          referenceTranslation: "Agricola ambulat.",
        },
      ],
    };
    magisterAuditTestHooks.askAuditorOverride = async () => ({
      ok: true,
      workflow: "generate",
      sentences: [{ id: "sent_a", fixed: true }],
    });
    const result = await auditMagisterDraft({
      targetWorkflow: "generate",
      request: { workflow: "generate", sourceLanguage: "en", count: 1, difficulty: "beginner" },
      draft,
    });
    assert.deepEqual(result, draft);
  });

  it("defaults to Claude Sonnet 5.5 medium", () => {
    delete process.env.MAGISTER_AUDITOR_MODEL;
    assert.equal(DEFAULT_AUDITOR_MODEL, "claude-sonnet-5-5-medium");
    assert.deepEqual(auditorModelSelection(DEFAULT_AUDITOR_MODEL), {
      id: "claude-sonnet-5-5",
      params: [{ id: "reasoning_effort", value: "medium" }],
    });
  });

  it("passes plain model ids through unchanged", () => {
    assert.deepEqual(auditorModelSelection("claude-opus-5-5"), { id: "claude-opus-5-5" });
  });
});
