import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { after, before, describe, it } from "node:test";
import { createApp } from "./app.ts";
import { magisterTestHooks } from "./magister.ts";
import { MOTTOS, PERFECT_MOTTOS } from "./phrases.ts";

function assertMottoForVerdict(
  motto: { latin: string; english: string } | null,
  verdict: keyof typeof MOTTOS,
  score: number,
) {
  assert.ok(motto, "expected a motto");
  const allowed = verdict === "correct" && score === 10 ? PERFECT_MOTTOS : MOTTOS[verdict];
  assert.ok(
    allowed.some((entry) => entry.latin === motto.latin && entry.english === motto.english),
    `unexpected motto ${motto.latin}`,
  );
}

describe("POST /api/grade motto (stubbed Magister)", () => {
  let server: Server;
  let base: string;

  before(async () => {
    server = createApp({ humanCheck: false }).listen(0, "127.0.0.1");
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

  // Checks that a mostly_correct grade with score 8 comes back with a motto from the mostly_correct list.
  // The Latin motto is the encouraging line shown with each grade, so it must match how well the student did.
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

  // Checks that a partial grade gets a motto from the partial list.
  // Each verdict has its own set of mottos, and a partial answer should not get praise meant for a correct one.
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

  // Checks that a correct grade with score 10 gets a perfect-score motto, while a correct grade with score 9 gets a near-perfect one.
  // The perfect mottos are a reward kept for a full score, so they must not be handed out for anything less.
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
    assertMottoForVerdict(almost.motto, "correct", 9);
    assert.ok(
      !PERFECT_MOTTOS.some((entry) => entry.latin === almost.motto?.latin),
      "a 9 must not get a perfect-score motto",
    );
  });

  // Checks that an incorrect grade gets a motto from the incorrect list, not a celebratory one.
  // A wrong answer gets a line about persevering; praise meant for a correct answer would send the wrong message.
  it("returns a persevere motto for incorrect grades", async () => {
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
    assertMottoForVerdict(result.motto, "incorrect", 2);
  });
});
