import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isAttestedDegreeForm, warmDegreeForms } from "./dictionary/degree-attestation.ts";

describe("warmDegreeForms", () => {
  // Checks that the scan of the dictionary text for comparatives and superlatives runs in slices.
  // Done in one piece at server start, it held every request for more than a second.
  it("lets other work run while it reads the dictionary", async () => {
    let warming = true;
    const warmed = warmDegreeForms().finally(() => {
      warming = false;
    });
    let turns = 0;
    while (warming) {
      await new Promise((resolve) => setImmediate(resolve));
      turns += 1;
    }
    await warmed;
    assert.ok(turns > 5, `other work had ${turns} turns`);
    assert.equal(isAttestedDegreeForm("fortior"), true);
    assert.equal(isAttestedDegreeForm("fortissimus"), true);
    assert.equal(isAttestedDegreeForm("romanior"), false);
  });
});
