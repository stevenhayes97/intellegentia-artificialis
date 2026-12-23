import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import type Anthropic from "@anthropic-ai/sdk";
import { callMagisterModel, magisterMaxRetries, magisterModelTestHooks } from "./magister-model.ts";
import { generateSentences, gradeTranslation } from "./magister.ts";

function reply(text: string, stop: Anthropic.Beta.BetaStopReason = "end_turn"): Anthropic.Beta.BetaMessage {
  return {
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: "claude-sonnet-5-6",
    content: [{ type: "text", text, citations: null }],
    stop_reason: stop,
    stop_sequence: null,
    usage: {
      input_tokens: 400,
      cache_read_input_tokens: 7000,
      cache_creation_input_tokens: 0,
      output_tokens: 300,
    },
  } as unknown as Anthropic.Beta.BetaMessage;
}

describe("callMagisterModel", () => {
  afterEach(() => {
    magisterModelTestHooks.create = undefined;
    mock.restoreAll();
  });

  // Checks that callMagisterModel returns the model's text and logs a magister.usage line with cache-read and output token counts.
  // Token usage logs are how we watch cost and confirm that the system prompt cache is working.
  it("returns the reply text and logs token usage", async () => {
    const lines: string[] = [];
    mock.method(console, "error", (line: unknown) => lines.push(String(line)));
    magisterModelTestHooks.create = async () => reply('{"ok":true}');

    assert.equal(await callMagisterModel("grade", "x"), '{"ok":true}');
    const usage = lines.map((line) => JSON.parse(line)).find((entry) => entry.event === "magister.usage");
    assert.equal(usage.cacheReadTokens, 7000);
    assert.equal(usage.outputTokens, 300);
  });

  // Checks that a refusal stop reason makes the call fail with a declined error instead of trying to parse an empty reply.
  // Parsing a refusal would give a confusing JSON error and hide the real reason the call failed.
  it("fails a refusal instead of parsing it", async () => {
    mock.method(console, "error", () => {});
    magisterModelTestHooks.create = async () => reply("", "refusal");
    await assert.rejects(callMagisterModel("grade", "x"), /declined/);
  });

  // Checks that a schema_enforcement_failed stop reason fails the call even when the text happens to be valid JSON.
  // Claude 5.6 ends a reply this way when it never matched the schema, so its text must not reach a student.
  it("fails a reply that never matched the schema", async () => {
    mock.method(console, "error", () => {});
    magisterModelTestHooks.create = async () =>
      reply('{"ok":true}', "schema_enforcement_failed" as Anthropic.Beta.BetaStopReason);
    await assert.rejects(callMagisterModel("grade", "x"), /could not be read/);
  });

  // Checks that gradeTranslation sends a structured-output (json_schema) request with the student's translation and returns the model's verdict.
  // This covers the full path from grade request to model call and back, which unit tests of each piece would miss.
  it("grades end to end through the Claude call", async () => {
    mock.method(console, "error", () => {});
    let sent: Anthropic.Beta.MessageCreateParamsNonStreaming | undefined;
    magisterModelTestHooks.create = async (params) => {
      sent = params;
      return reply(
        JSON.stringify({
          ok: true,
          workflow: "grade",
          score: 10,
          verdict: "correct",
          correctedTranslation: "Puella poetam amat.",
          feedback: "Well done: every ending is right.",
          nuanceNotes: [],
          errors: [],
        }),
      );
    };

    const grade = await gradeTranslation({
      direction: "en-la",
      sourceText: "The girl loves the poet.",
      studentTranslation: "Puella poetam amat.",
      referenceTranslation: "Puella poetam amat.",
    });
    assert.equal(grade.verdict, "correct");
    assert.equal(sent?.output_config?.format?.type, "json_schema");
    const content = String(sent?.messages[0]?.content);
    assert.match(content, /"studentTranslation":"Puella poetam amat\."/);
  });
});

describe("Magister retries", () => {
  const invented = JSON.stringify({
    ok: true,
    workflow: "generate",
    sentences: [
      {
        id: "sent_1",
        sourceLanguage: "en",
        targetLanguage: "la",
        difficulty: "beginner",
        sourceText: "The girl loves the poet.",
        hints: [],
        referenceTranslation: "Zzqxa blorpat.",
      },
    ],
  });

  afterEach(() => {
    magisterModelTestHooks.create = undefined;
    delete process.env.MAGISTER_MAX_RETRIES;
    mock.restoreAll();
  });

  // Checks that MAGISTER_MAX_RETRIES is read as 0 to 2, defaults to 0, and caps larger values at 2.
  // Each retry is a full paid call, so retries are off by default and cannot be set to a costly number.
  it("reads MAGISTER_MAX_RETRIES as 0 to 2, default 0", () => {
    assert.equal(magisterMaxRetries({}), 0);
    assert.equal(magisterMaxRetries({ MAGISTER_MAX_RETRIES: "1" }), 1);
    assert.equal(magisterMaxRetries({ MAGISTER_MAX_RETRIES: "9" }), 2);
    assert.equal(magisterMaxRetries({ MAGISTER_MAX_RETRIES: "nope" }), 0);
  });

  // Checks that by default a generated passage that fails the dictionary check is rejected after one model call.
  // Retries cost money, so the default must never make extra calls.
  it("makes one paid call by default when generated Latin fails the dictionary check", async () => {
    mock.method(console, "error", () => {});
    let calls = 0;
    magisterModelTestHooks.create = async () => {
      calls += 1;
      return reply(invented);
    };
    await assert.rejects(generateSentences({ direction: "en-la", difficulty: "beginner", count: 1 }), /dictionary/);
    assert.equal(calls, 1);
  });

  // Checks that with MAGISTER_MAX_RETRIES=2 a passage that keeps failing the dictionary check triggers three calls in total.
  // When operators turn retries on, the setting must be honored exactly, no more and no fewer calls.
  it("retries up to MAGISTER_MAX_RETRIES extra calls when it is set", async () => {
    mock.method(console, "error", () => {});
    process.env.MAGISTER_MAX_RETRIES = "2";
    let calls = 0;
    magisterModelTestHooks.create = async () => {
      calls += 1;
      return reply(invented);
    };
    await assert.rejects(generateSentences({ direction: "en-la", difficulty: "beginner", count: 1 }));
    assert.equal(calls, 3);
  });

  // Checks that a beginner passage using a word from a later level is still accepted after one call, and that a magister.vocab_ladder log names the word, its unit and the featured unit.
  // The vocabulary ladder is only monitored, not enforced, so this log is how we measure drift without paying for retries.
  it("logs words from beyond the level without retrying or rejecting the passage", async () => {
    const lines: string[] = [];
    mock.method(console, "error", (line: unknown) => lines.push(String(line)));
    let calls = 0;
    let context = "";
    magisterModelTestHooks.create = async (body) => {
      calls += 1;
      context = String(body.messages[0]?.content);
      return reply(
        JSON.stringify({
          ok: true,
          workflow: "generate",
          sentences: [
            {
              id: "sent_1",
              sourceLanguage: "la",
              targetLanguage: "en",
              difficulty: "beginner",
              sourceText: "Philosophus in horto ambulat.",
              hints: [],
              referenceTranslation: "The philosopher walks in the garden.",
            },
          ],
        }),
      );
    };
    const sentences = await generateSentences({ direction: "la-en", difficulty: "beginner", count: 1 });
    assert.equal(sentences.length, 1);
    assert.equal(calls, 1);
    const log = lines.map((line) => JSON.parse(line)).find((entry) => entry.event === "magister.vocab_ladder");
    assert.ok(log, "no magister.vocab_ladder line");
    assert.equal(log.difficulty, "beginner");
    assert.equal(log.aboveLevelCount, 1);
    assert.equal(log.aboveLevel, "philosophus=philosophus@20");
    const featured = /Feature unit (\d+), ([^(]+?) \(/.exec(context);
    assert.ok(featured, "prompt names no unit");
    assert.equal(log.unit, `${featured[1]} ${featured[2]}`);
  });
});
