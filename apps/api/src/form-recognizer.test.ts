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
  // Checks that forms of the irregular verbs (sum, possum, volo, nolo, malo, eo, fero, fio, inquam, aio) are recognized.
  // The dictionary check on generated Latin uses this, and irregular verbs cannot be built from regular endings.
  it("accepts the irregular verbs", () => {
    assert.deepEqual(
      rejected(`est sunt erat fuit esse fuerunt potest possunt poterat potuit posse adest aberant
        vult volunt noluit malle it ibant iit redit exeunt fert tulit latus fit facta inquit ait`),
      [],
    );
  });

  // Checks that pronouns, numerals and other closed-class words are recognized.
  // These words appear in almost every sentence, and rejecting them would fail nearly every generated passage.
  it("accepts pronouns and other closed-class words", () => {
    assert.deepEqual(
      rejected("mihi tibi sibi nobis eius eorum quem quibus haec illud ipsi huic cuius aliquid nemo nihil duo tria"),
      [],
    );
  });

  // Checks that inflected nouns from all five declensions are recognized.
  // Generated passages use every case and declension, and each must pass the dictionary check.
  it("accepts every declension", () => {
    assert.deepEqual(
      rejected(`puellam agricolarum servos pueri agrum bella urbem milites regis nomina corpora matris
        itinere civium maria manus manibus exercitum cornua rem diebus spei`),
      [],
    );
  });

  // Checks that adjective forms, including regular and irregular comparatives and superlatives, are recognized.
  // Comparison forms like melius and optimus are not in the dictionary as headwords and must be derived.
  it("accepts adjectives and their comparison", () => {
    assert.deepEqual(
      rejected(`beneficentior beneficentissimi maleficentissimus honorificentissimis honorificentius
        maledicentiorem mirificentissima veterrimus felicior acerrimi sapientissimis`),
      [],
    );
    assert.deepEqual(
      rejected(`bonam pulchram pulchri miseros fortem omnia acris ingentes felicibus
        fortior fortissimus pulcherrima facillimus altius melius optimus maximam plurimi`),
      [],
    );
  });

  // Checks that perfect, passive, subjunctive, participle, gerund, gerundive, infinitive and syncopated forms are recognized.
  // These are built from principal parts, and the check must accept every form a correct passage may use.
  it("accepts the perfect system, passive, subjunctive and verbal nouns", () => {
    assert.deepEqual(
      rejected(`dixit amavit monuerunt audiverat cepit fecit vidit venit misit dedit cucurrit scripsisset
        laudatur amaretur ducuntur capti missus auditi laudare moneri regi scribens amantis
        faciendum videndi venturus amavisse amasse audierunt`),
      [],
    );
  });

  // Checks that deponent verb forms (loquitur, locutus, sequuntur and others) are recognized.
  // Deponents use passive forms with active meaning, and a regular verb pattern would miss them.
  it("accepts deponent verbs", () => {
    assert.deepEqual(
      rejected("loquitur locutus sequuntur secuti hortatur mortuus natus profecti ingressi patitur"),
      [],
    );
  });

  // Checks that principal parts written at the start of the first sense, after a parenthesis in the headword, are read (averto, trado and others).
  // Lewis & Short layouts vary, and missing these parts would reject correct perfect forms.
  it("reads principal parts that continue in the first sense", () => {
    // "ā-verto (arch. -vorto …)" ends at the parenthesis; "ti, sum, 3" opens the first sense.
    assert.deepEqual(rejected("avertit tradidit tradiderunt obsidibus ancipiti coniugem suspicionem reliquias"), []);
  });

  // Checks that words defined inside another article (Romanus, Hispania, Graecus) are recognized.
  // Some common words have no headword of their own, and passages that use them must still pass.
  it("accepts words defined inside another article", () => {
    assert.deepEqual(rejected("Romanus Romanorum Hispaniam Graecis"), []);
  });

  // Checks that alternative spellings the dictionary files under another form (adfert, inperium, coelum and others) are recognized.
  // Latin spelling varied, and a correct variant spelling must not count as a made-up word.
  it("accepts spellings the dictionary files under another", () => {
    assert.deepEqual(rejected("adfert inperium conlocat autumno coelum volnera quotiens"), []);
  });

  // Checks that a compound verb is recognized when its simple verb is in the dictionary (resistit, detulit, satisfecit).
  // Many compounds lack full entries, but they inflect like their base verb.
  it("accepts a compound whose simple verb is in the dictionary", () => {
    assert.deepEqual(rejected("resistit resistere detulit satisfecit"), []);
  });

  // Checks that macrons and capital letters do not stop recognition.
  // Generated text can carry macrons and capitals at the start of sentences.
  it("ignores macrons and capitals", () => {
    assert.deepEqual(rejected("Rōma puellās AMĀVIT"), []);
  });

  // Checks that made-up words, wrong endings and modern coinages are rejected.
  // This is the point of the check: invented or misspelled Latin must be caught before a student sees it.
  it("rejects made-up words and wrong endings", () => {
    assert.deepEqual(
      accepted(`puellax forums puellibus amabint militos regos rexes scribavit facivit videvit
        servibus flumenem tangavit garagium computatrum televisio`),
      [],
    );
  });

  // Checks that English words that are not also Latin are rejected.
  // English leaking into a Latin sentence is a common model mistake that must be caught.
  it("rejects English words that are not also Latin", () => {
    assert.deepEqual(accepted("the and girl walks farmer water house beautiful quickly s of"), []);
  });
});
