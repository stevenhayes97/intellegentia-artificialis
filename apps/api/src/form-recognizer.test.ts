import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isRecognizedLatinForm } from "./dictionary/form-recognizer.ts";

function rejected(words: string): string[] {
  return words.split(/\s+/).filter((word) => word && !isRecognizedLatinForm(word));
}

function accepted(words: string): string[] {
  return words.split(/\s+/).filter((word) => word && isRecognizedLatinForm(word));
}

describe("isRecognizedLatinForm", () => {
  it("accepts the irregular verbs", () => {
    assert.deepEqual(
      rejected(`est sunt erat fuit esse fuerunt potest possunt poterat potuit posse adest aberant
        vult volunt noluit malle it ibant iit redit exeunt fert tulit latus fit facta inquit ait`),
      [],
    );
  });

  it("accepts pronouns and other closed-class words", () => {
    assert.deepEqual(
      rejected("mihi tibi sibi nobis eius eorum quem quibus haec illud ipsi huic cuius aliquid nemo nihil duo tria"),
      [],
    );
  });

  it("accepts every declension", () => {
    assert.deepEqual(
      rejected(`puellam agricolarum servos pueri agrum bella urbem milites regis nomina corpora matris
        itinere civium maria manus manibus exercitum cornua rem diebus spei`),
      [],
    );
  });

  it("accepts adjectives and their comparison", () => {
    assert.deepEqual(
      rejected(`bonam pulchram pulchri miseros fortem omnia acris ingentes felicibus
        fortior fortissimus pulcherrima facillimus altius melius optimus maximam plurimi`),
      [],
    );
  });

  it("accepts the perfect system, passive, subjunctive and verbal nouns", () => {
    assert.deepEqual(
      rejected(`dixit amavit monuerunt audiverat cepit fecit vidit venit misit dedit cucurrit scripsisset
        laudatur amaretur ducuntur capti missus auditi laudare moneri regi scribens amantis
        faciendum videndi venturus amavisse amasse audierunt`),
      [],
    );
  });

  it("accepts deponent verbs", () => {
    assert.deepEqual(rejected("loquitur locutus sequuntur secuti hortatur mortuus natus profecti ingressi patitur"), []);
  });

  it("reads principal parts that continue in the first sense", () => {
    // "ā-verto (arch. -vorto …)" ends at the parenthesis; "ti, sum, 3" opens the first sense.
    assert.deepEqual(rejected("avertit tradidit tradiderunt obsidibus ancipiti coniugem suspicionem reliquias"), []);
  });

  it("accepts words defined inside another article", () => {
    assert.deepEqual(rejected("Romanus Romanorum Hispaniam Graecis"), []);
  });

  it("accepts spellings the dictionary files under another", () => {
    assert.deepEqual(rejected("adfert inperium conlocat autumno coelum volnera quotiens"), []);
  });

  it("accepts a compound whose simple verb is in the dictionary", () => {
    assert.deepEqual(rejected("resistit resistere detulit satisfecit"), []);
  });

  it("ignores macrons and capitals", () => {
    assert.deepEqual(rejected("Rōma puellās AMĀVIT"), []);
  });

  it("rejects made-up words and wrong endings", () => {
    assert.deepEqual(
      accepted(`puellax forums puellibus amabint militos regos rexes scribavit facivit videvit
        servibus flumenem tangavit garagium computatrum televisio`),
      [],
    );
  });

  it("rejects English words that are not also Latin", () => {
    assert.deepEqual(accepted("the and girl walks farmer water house beautiful quickly s of"), []);
  });
});
