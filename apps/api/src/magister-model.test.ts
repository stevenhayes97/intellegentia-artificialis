import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import type Anthropic from "@anthropic-ai/sdk";
import { callMagisterModel, magisterModelTestHooks } from "./magister-model.ts";
import { gradeTranslation } from "./magister.ts";

function reply(text: string, stop: Anthropic.Beta.BetaStopReason = "end_turn"): Anthropic.Beta.BetaMessage {
  return {
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: "claude-sonnet-5-5",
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

  it("returns the reply text and logs token usage", async () => {
    const lines: string[] = [];
    mock.method(console, "error", (line: unknown) => lines.push(String(line)));
    magisterModelTestHooks.create = async () => reply('{"ok":true}');

    assert.equal(await callMagisterModel("grade", "x"), '{"ok":true}');
    const usage = lines.map((line) => JSON.parse(line)).find((entry) => entry.event === "magister.usage");
    assert.equal(usage.cacheReadTokens, 7000);
    assert.equal(usage.outputTokens, 300);
  });

  it("fails a refusal instead of parsing it", async () => {
    mock.method(console, "error", () => {});
    magisterModelTestHooks.create = async () => reply("", "refusal");
    await assert.rejects(callMagisterModel("grade", "x"), /declined/);
  });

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
