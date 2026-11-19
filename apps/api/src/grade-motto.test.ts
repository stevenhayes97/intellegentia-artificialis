import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { after, before, describe, it } from "node:test";
import { createApp } from "./app.ts";
import { CORRECT_GRADE_FEEDBACK } from "./grade-pedagogy.ts";
import { coerceMagisterReply, extractJsonObject, magisterTestHooks } from "./magister.ts";
import { MOTTOS, PERFECT_MOTTOS } from "./phrases.ts";

function assertMottoForVerdict(
  motto: { latin: string; english: string } | null,
  verdict: keyof typeof MOTTOS,
  score: number,
) {
  assert.ok(motto, "expected a motto");
  const allowed =
    verdict === "correct" && score === 10 ? PERFECT_MOTTOS : MOTTOS[verdict];
  assert.ok(
    allowed.some((entry) => entry.latin === motto.latin && entry.english === motto.english),
    `unexpected motto ${motto.latin}`,
  );
}

describe("coerceMagisterReply", () => {
  it("wraps alternate grade keys into the Magister contract", () => {
    const prompt = { workflow: "grade" };
    const coerced = coerceMagisterReply(
      {
        score: 8,
        grade: "mostly_correct",
        correctedTranslation: "In horto cano.",
        errors: [{ student: "canto", expected: "cano", reason: "Use cano under literal grading." }],
      },
      prompt,
    ) as Record<string, unknown>;

    assert.equal(coerced.ok, true);
    assert.equal(coerced.workflow, "grade");
    assert.equal(coerced.verdict, "mostly_correct");
    assert.equal(coerced.score, 8);
    assert.match(String(coerced.feedback), /cano/i);
  });

  it("uses encouraging feedback when a perfect grade omits feedback", () => {
    const coerced = coerceMagisterReply(
      {
        score: 10,
        verdict: "correct",
        correctedTranslation: "Pastor aquam ad oves portat.",
        errors: [],
      },
      { workflow: "grade" },
    ) as Record<string, unknown>;

    assert.equal(coerced.feedback, CORRECT_GRADE_FEEDBACK);
  });
});

describe("extractJsonObject", () => {
  it("parses prose before a JSON grade object", () => {
    const json = extractJsonObject(
      'I will grade this now.\n{"ok":true,"workflow":"grade","score":8,"verdict":"mostly_correct","correctedTranslation":"","feedback":"Good.","nuanceNotes":[],"errors":[]}',
    );
    assert.deepEqual(JSON.parse(json), {
      ok: true,
      workflow: "grade",
      score: 8,
      verdict: "mostly_correct",
      correctedTranslation: "",
      feedback: "Good.",
      nuanceNotes: [],
      errors: [],
    });
  });

  it("strips markdown fences", () => {
    const json = extractJsonObject('```json\n{"ok":true,"workflow":"grade","score":10,"verdict":"correct"}\n```');
    assert.deepEqual(JSON.parse(json), { ok: true, workflow: "grade", score: 10, verdict: "correct" });
  });

  it("ignores trailing prose after a leading JSON object", () => {
    const json = extractJsonObject(
      '{"ok":true,"workflow":"generate","sentences":[]}\n\nHere is your practice sentence.',
    );
    assert.deepEqual(JSON.parse(json), { ok: true, workflow: "generate", sentences: [] });
  });
});

describe("POST /api/grade motto (stubbed Magister)", () => {
  let server: Server;
  let base: string;

  before(async () => {
    server = createApp().listen(0, "127.0.0.1");
    await once(server, "listening");
    const { port } = server.address() as AddressInfo;
    base = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    magisterTestHooks.askMagisterOverride = undefined;
    server.close();
    await once(server, "close");
  });

  async function grade(body: Record<string, unknown>) {
    const res = await fetch(`${base}/api/grade`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": "203.0.113.55",
      },
      body: JSON.stringify(body),
    });
    assert.equal(res.status, 200);
    return (await res.json()) as {
      verdict: string;
      score: number;
      motto: { latin: string; english: string } | null;
    };
  }

  it("returns a mostly_correct motto for a close translation", async () => {
    magisterTestHooks.askMagisterOverride = async () => ({
      ok: true,
      workflow: "grade",
      score: 8,
      verdict: "mostly_correct",
      correctedTranslation: "In horto cano.",
      feedback: "Nearly there.",
      nuanceNotes: [],
      errors: [{ span: "canto", issue: "synonym", fix: "cano" }],
    });

    const result = await grade({
      direction: "en-la",
      sourceText: "I sing in the garden.",
      studentTranslation: "In horto canto.",
      referenceTranslation: "In horto cano.",
      grading: "literal",
    });

    assert.equal(result.verdict, "mostly_correct");
    assert.equal(result.score, 8);
    assertMottoForVerdict(result.motto, "mostly_correct", 8);
  });

  it("returns a partial motto", async () => {
    magisterTestHooks.askMagisterOverride = async () => ({
      ok: true,
      workflow: "grade",
      score: 5,
      verdict: "partial",
      correctedTranslation: "In horto cano.",
      feedback: "Some gaps remain.",
      nuanceNotes: [],
      errors: [],
    });

    const result = await grade({
      direction: "en-la",
      sourceText: "I sing in the garden.",
      studentTranslation: "In horto.",
      referenceTranslation: "In horto cano.",
    });

    assert.equal(result.verdict, "partial");
    assertMottoForVerdict(result.motto, "partial", 5);
  });

  it("returns a perfect-score motto only when the score is 10", async () => {
    magisterTestHooks.askMagisterOverride = async () => ({
      ok: true,
      workflow: "grade",
      score: 10,
      verdict: "correct",
      correctedTranslation: "In horto cano.",
      feedback: "Excellent.",
      nuanceNotes: [],
      errors: [],
    });

    const perfect = await grade({
      direction: "en-la",
      sourceText: "I sing in the garden.",
      studentTranslation: "In horto cano.",
      referenceTranslation: "In horto cano.",
    });
    assertMottoForVerdict(perfect.motto, "correct", 10);

    magisterTestHooks.askMagisterOverride = async () => ({
      ok: true,
      workflow: "grade",
      score: 9,
      verdict: "correct",
      correctedTranslation: "In horto cano.",
      feedback: "Very good.",
      nuanceNotes: [],
      errors: [],
    });

    const almost = await grade({
      direction: "en-la",
      sourceText: "I sing in the garden.",
      studentTranslation: "In horto cano.",
      referenceTranslation: "In horto cano.",
    });
    assert.equal(almost.score, 9);
    assert.equal(almost.motto, null);
  });

  it("returns null motto for incorrect grades", async () => {
    magisterTestHooks.askMagisterOverride = async () => ({
      ok: true,
      workflow: "grade",
      score: 2,
      verdict: "incorrect",
      correctedTranslation: "In horto cano.",
      feedback: "Try again.",
      nuanceNotes: [],
      errors: [],
    });

    const result = await grade({
      direction: "en-la",
      sourceText: "I sing in the garden.",
      studentTranslation: "In foro ambulo.",
      referenceTranslation: "In horto cano.",
    });
    assert.equal(result.verdict, "incorrect");
    assert.equal(result.motto, null);
  });
});
