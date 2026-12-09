import assert from "node:assert/strict";
import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { createApp } from "./app.ts";
import { searchForms, suggestWithForms } from "./dictionary/search.ts";
import { SUGGESTION_LIMIT, type SuggestionList } from "./dictionary/suggest.ts";
import { loadWord, type SenseNode, type WordDetail } from "./dictionary/word.ts";

describe("dictionary word API", () => {
  let server: Server;
  let base: string;

  before(async () => {
    server = createApp().listen(0, "127.0.0.1");
    await once(server, "listening");
    const { port } = server.address() as AddressInfo;
    base = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    server.close();
    await once(server, "close");
  });

  it("returns puella with a first-declension table, custom text, and Lewis & Short", async () => {
    const body = await getWord(base, "puella");
    assert.equal(body.word.key, "puella");
    assert.equal(body.word.headword, "pŭella");
    assert.equal(body.word.principal, "pŭella, pŭellae");
    assert.deepEqual(body.word.principalHighlight, { genitiveStem: "pŭell", genitiveEnding: "ae" });
    assert.equal(body.word.class, "noun");
    assert.equal(body.word.gloss, "girl");
    assert.equal(body.word.declension, 1);
    assert.equal(body.word.conjugation, null);

    assert.equal(body.table?.kind, "declension");
    const nominative = body.table?.rows.find((row) => row.label === "Nominative");
    const accusative = body.table?.rows.find((row) => row.label === "Accusative");
    assert.deepEqual(nominative?.cells, ["puella", "puellae"]);
    assert.equal(accusative?.cells[0], "puellam");

    assert.deepEqual(
      body.customDefinition.map((item) => item.rank),
      [1, 2, 3],
    );
    assert.equal(body.customSentence?.latin, "Puella rosam in horto carpit");
    assert.equal(body.customSentence?.english, "The girl picks a rose in the garden");

    const literal = findSense(body.lewisShort, "Lit.");
    assert.ok(literal);
    assert.ok(literal.children.length > 0);

    assert.ok(body.pronunciation);
    assert.equal(body.pronunciation.syllables, "pu·el·la");
    assert.equal(body.pronunciation.syllableCount, 3);
    assert.equal(body.pronunciation.stressSyllable, 2);
    assert.equal(body.pronunciation.ipa, "[pʊˈɛl.la]");
    assert.equal(body.pronunciation.simplified, "pu-EHL-lah");
    assert.equal(body.pronunciation.stressCertain, true);
    assert.equal(body.pronunciation.source, "title_orthography");
  });

  it("accepts a unique case-insensitive key", async () => {
    const body = await getWord(base, "Puella");
    assert.equal(body.word.key, "puella");
  });

  it("returns adjective declension tables for a, um and e patterns", async () => {
    const bellus = await getWord(base, "bellus");
    assert.equal(bellus.word.class, "adjective");
    assert.equal(bellus.word.principal, "bellus, a, um");
    assert.equal(bellus.table?.kind, "declension");
    assert.equal(bellus.table?.columns.length, 7);
    const nom = bellus.table?.rows.find((row) => row.label === "Nominative");
    assert.deepEqual(nom?.cells.slice(0, 3), ["bellus", "bella", "bellum"]);

    const fortis = await getWord(base, "fortis");
    assert.equal(fortis.word.class, "adjective");
    assert.equal(fortis.word.principal, "fortis, e");
    assert.equal(fortis.table?.kind, "declension");
    const forte = fortis.table?.rows.find((row) => row.label === "Nominative")?.cells[2];
    assert.equal(forte, "forte");
  });

  it("returns comparative and superlative tables only for degrees the dictionary attests", async () => {
    const nominative = (table: { rows: Array<{ label: string; cells: string[] }> } | null | undefined) =>
      table?.rows.find((row) => row.label === "Nominative")?.cells;

    const fortis = (await getWord(base, "fortis")).degrees;
    assert.equal(nominative(fortis?.comparative)?.[0], "fortior");
    assert.equal(nominative(fortis?.superlative)?.[3], "fortissimī");

    const pulcher = (await getWord(base, "pulcher1")).degrees;
    assert.equal(nominative(pulcher?.superlative)?.[0], "pulcherrimus");

    const bonus = (await getWord(base, "bonus")).degrees;
    assert.equal(nominative(bonus?.comparative)?.[0], "melior");

    const novus = (await getWord(base, "novus")).degrees;
    assert.equal(novus?.comparative, null);
    assert.ok(nominative(novus?.superlative));

    for (const key of ["omnis", "aureus", "unus"]) {
      assert.equal((await getWord(base, key)).degrees, null, key);
    }
  });

  it("returns a fourth-conjugation table for audio", async () => {
    const body = await getWord(base, "audio");
    assert.equal(body.word.class, "verb");
    assert.equal(body.word.conjugation, 4);
    assert.equal(body.word.principal, "audĭo, īvi or ii, itum, 4");
    assert.equal(body.table?.kind, "conjugation");
    assert.deepEqual(body.table?.columns.slice(0, 7), [
      "Person",
      "Present",
      "Imperfect",
      "Future",
      "Perfect",
      "Pluperfect",
      "Future perfect",
    ]);
    assert.deepEqual(body.table?.groups?.map((group) => group.label), [
      "Indicative active",
      "Indicative passive",
      "Subjunctive active",
      "Subjunctive passive",
    ]);
    assert.equal(body.table?.rows[0]?.cells[3], "audīvi");
    assert.equal(body.table?.rows[0]?.cells[0], "audio");
    assert.equal(body.table?.rows[1]?.cells[0], "audis");
    assert.equal(body.table?.rows[2]?.cells[0], "audit");
  });

  it("conjugates verbs that were mislabelled as adverbs or participial adjectives", async () => {
    const nescio = await getWord(base, "nescio");
    assert.equal(nescio.word.class, "verb");
    assert.equal(nescio.word.partOfSpeech, "verb");
    assert.equal(nescio.word.conjugation, 4);
    assert.equal(nescio.table?.rows[1]?.cells[0], "nescis");

    const apto = await getWord(base, "apto");
    assert.equal(apto.word.conjugation, 1);
    // The long ā of āvi marks the perfect system, not the present: aptābam would be wrong.
    assert.equal(apto.table?.rows[0]?.cells[1], "aptabam");

    const meditor = await getWord(base, "meditor");
    assert.equal(meditor.word.partOfSpeech, "verb");
    // A deponent is passive in form with an active meaning, and has no passive voice of its own.
    assert.equal(meditor.table?.kind, "conjugation");
    assert.deepEqual(
      meditor.table?.groups?.map((group) => group.label),
      ["Indicative", "Subjunctive"],
    );
    assert.equal(meditor.table?.rows[0]?.cells[0], "meditor");
    assert.equal(meditor.table?.rows[0]?.cells[3], "meditātus sum");
  });

  it("returns puer as a second-declension masculine noun that keeps its e", async () => {
    const body = await getWord(base, "puer");
    assert.equal(body.word.class, "noun");
    assert.equal(body.word.partOfSpeech, "noun");
    assert.equal(body.word.headword, "pŭer");
    assert.equal(body.word.principal, "pŭer, pŭĕri");
    assert.deepEqual(body.word.principalHighlight, { genitiveStem: "pŭĕr", genitiveEnding: "i" });
    assert.equal(body.word.gender, "M");
    assert.equal(body.word.declension, 2);
    assert.equal(body.word.gloss, "boy");

    assert.equal(body.table?.kind, "declension");
    const rows = Object.fromEntries(body.table?.rows.map((row) => [row.label, row.cells]) ?? []);
    assert.deepEqual(rows.Nominative, ["puer", "puerī"]);
    assert.deepEqual(rows.Genitive, ["puerī", "puerōrum"]);
    assert.deepEqual(rows.Accusative, ["puerum", "puerōs"]);
    assert.deepEqual(rows.Vocative, ["puer", "puerī"]);
  });

  it("returns nouns the converter had filed under other parts of speech", async () => {
    const magister = await getWord(base, "magister");
    assert.equal(magister.word.class, "noun");
    assert.equal(magister.word.principal, "măgister, măgistri");
    assert.deepEqual(magister.word.principalHighlight, { genitiveStem: "măgistr", genitiveEnding: "i" });
    assert.equal(magister.word.declension, 2);
    const genitive = magister.table?.rows.find((row) => row.label === "Genitive");
    assert.deepEqual(genitive?.cells, ["magistrī", "magistrōrum"]);

    const dominus = await getWord(base, "dominus");
    assert.equal(dominus.word.class, "noun");
    assert.equal(dominus.word.gloss, "master");
    assert.equal(dominus.table?.rows[0]?.cells[0], "dominus");

    const roma = await getWord(base, "Roma");
    assert.equal(roma.word.class, "noun");
    assert.equal(roma.word.partOfSpeech, "noun");
    assert.equal(roma.word.properNameKind, "proper_noun");
    assert.equal(roma.word.principal, "Rōma, Rōmae");
    assert.deepEqual(roma.word.principalHighlight, { genitiveStem: "Rōm", genitiveEnding: "ae" });
    assert.equal(roma.word.gender, "F");

    const rex = await getWord(base, "rex1");
    assert.equal(rex.word.class, "noun");
    assert.equal(rex.word.principal, "rex, rēgis");
    assert.deepEqual(rex.word.principalHighlight, { genitiveStem: "rēg", genitiveEnding: "is" });
    assert.equal(rex.word.declension, 3);

    const vir = await getWord(base, "vir");
    assert.equal(vir.word.declension, 2);
    assert.equal(vir.table?.rows.find((row) => row.label === "Accusative")?.cells[1], "virōs");
  });

  it("returns adjectives with their endings and declension", async () => {
    const bonus = await getWord(base, "bonus");
    assert.equal(bonus.word.class, "adjective");
    assert.equal(bonus.word.principal, "bŏnus, a, um");
    assert.equal(bonus.word.declension, 1);

    const magnus = await getWord(base, "magnus1");
    assert.equal(magnus.word.class, "adjective");
    assert.equal(magnus.word.declension, 1);

    const acer = await getWord(base, "acer2");
    assert.equal(acer.word.principal, "ācer, cris, cre");
    assert.equal(acer.word.declension, 3);

    const felix = await getWord(base, "felix1");
    assert.equal(felix.word.principal, "fēlix, īcis");
    assert.equal(felix.word.declension, 3);
  });

  it("returns a second-declension neuter table for balneum", async () => {
    const body = await getWord(base, "balneum");
    assert.equal(body.word.class, "noun");
    assert.equal(body.word.declension, 2);
    assert.equal(body.word.gender, "N");
    assert.equal(body.word.principal, "balnĕum, balnĕi");
    assert.equal(body.table?.kind, "declension");
    assert.deepEqual(body.table?.rows.find((row) => row.label === "Nominative")?.cells, ["balneum", "balnea"]);
    assert.deepEqual(body.table?.rows.find((row) => row.label === "Genitive")?.cells, ["balneī", "balneōrum"]);
  });

  it("returns sagittarius as a second-declension masculine noun", async () => {
    const body = await getWord(base, "sagittarius");
    assert.equal(body.word.class, "noun");
    assert.equal(body.word.declension, 2);
    assert.equal(body.word.gender, "M");
    assert.equal(body.table?.kind, "declension");
    assert.deepEqual(body.table?.rows.find((row) => row.label === "Nominative")?.cells, [
      "sagittārius",
      "sagittāriī",
    ]);
  });

  it("returns substantives Lewis & Short files under adjective headers as nouns", () => {
    // nuntĭus, a, um / accŏla, ae: the learner gloss is the noun (messenger, neighbour).
    for (const [key, nominative, declension] of [
      ["nuntius", ["nuntius", "nuntiī"], 2],
      ["philosophus", ["philosophus", "philosophī"], 2],
      ["accola", ["accola", "accolae"], 1],
    ] as const) {
      const body = loadWord(key)!;
      assert.equal(body.word.class, "noun", key);
      assert.equal(body.word.declension, declension, key);
      assert.deepEqual(body.table?.rows.find((row) => row.label === "Nominative")?.cells, nominative, key);
    }
  });

  it("builds noun tables the converter's header text used to block", () => {
    const genitive = (key: string) =>
      (loadWord(key)!).table?.rows.find((row) => row.label === "Genitive")?.cells;
    // plaustrum had "ae, F.n"; os had a genitive the expander could not join; pinus lists "ūs and i".
    assert.deepEqual(genitive("plaustrum"), ["plaustrī", "plaustrōrum"]);
    assert.deepEqual(genitive("os1"), ["ōris", "ōrum"]);
    assert.deepEqual(genitive("pinus"), ["pīnūs", "pīnuum"]);
    assert.deepEqual(genitive("domus"), ["domūs", "domuum, domōrum"]);
    assert.deepEqual(genitive("sacramentum"), ["sacrāmentī", "sacrāmentōrum"]);
  });

  it("builds conjugation tables for verbs whose header was cut or has an alternate present", () => {
    // cibo: "cĭbo, no" + sense 1 "Perf., ātum, 1"; carpo: "3cf."; existimo: "ex-istĭmo or existŭmo".
    for (const [key, perfect] of [
      ["cibo", null],
      ["carpo", "carpsi"],
      ["existimo", "existimāvi"],
      ["surgo", "surrexi"],
    ] as const) {
      const body = loadWord(key)!;
      assert.equal(body.table?.kind, "conjugation", key);
      if (perfect) assert.ok(body.table?.rows[0]?.cells.includes(perfect), `${key}: ${body.table?.rows[0]?.cells.join(" ")}`);
    }
    assert.ok(loadWord("cibo")?.lewisShort[0]?.text.startsWith("cibus, to give food"));
  });

  it("declines hyphenated participles and -ur adjectives", () => {
    for (const [key, nominative] of [
      ["praeditus", "praeditus"],
      ["nonnullus", "nonnullus"],
      ["satur", "satur"],
    ] as const) {
      const body = loadWord(key)!;
      assert.equal(body.word.class, "adjective", key);
      assert.equal(body.table?.rows.find((row) => row.label === "Nominative")?.cells[0], nominative, key);
    }
  });

  it("returns a third-declension neuter table for corpus and iter", async () => {
    for (const key of ["corpus", "iter"] as const) {
      const body = await getWord(base, key);
      assert.equal(body.word.declension, 3);
      assert.equal(body.table?.kind, "declension");
      const nominative = body.table?.rows.find((row) => row.label === "Nominative");
      assert.ok(nominative?.cells[0]?.length);
      assert.ok(body.customDefinition.length > 0);
    }
    const iter = await getWord(base, "iter");
    assert.equal(iter.table?.rows.find((row) => row.label === "Genitive")?.cells[0], "itineris");
  });

  it("treats amicus as missing and amicus2 as the noun", async () => {
    const missing = await fetch(`${base}/api/words/amicus`);
    assert.equal(missing.status, 404);
    const missingBody = (await missing.json()) as { ok: boolean; error: { code: string } };
    assert.equal(missingBody.ok, false);
    assert.equal(missingBody.error.code, "not_found");

    const body = await getWord(base, "amicus2");
    assert.equal(body.word.key, "amicus2");
    assert.equal(body.word.class, "noun");
    assert.equal(body.word.partOfSpeech, "noun");
    assert.equal(body.table?.kind, "declension");
    assert.equal(body.table?.rows[0]?.cells[0], "amīcus");
  });

  it("returns the first 25 alphabetical matches for a prefix", async () => {
    const body = await getSuggestions(base, "a");
    assert.equal(body.query, "a");
    assert.equal(body.matches.length, SUGGESTION_LIMIT);
    const keys = body.matches.map((match) => match.key);
    assert.deepEqual(keys, [...keys].sort(compareKeys));
    assert.ok(body.matches.every((match) => match.key.toLowerCase().startsWith("a") || match.gloss?.toLowerCase().startsWith("a")));
  });

  it("returns puella first among puella matches", async () => {
    const body = await getSuggestions(base, "Pŭella");
    assert.equal(body.query, "puella");
    assert.equal(body.matches[0]?.key, "puella");
    assert.equal(body.matches[0]?.headword, "pŭella");
    assert.equal(body.matches[0]?.gloss, "girl");
    assert.ok(body.matches.length <= SUGGESTION_LIMIT);
  });

  it("returns amicus homonyms in alphabetical order", async () => {
    const body = await getSuggestions(base, "amicus");
    assert.deepEqual(
      body.matches.map((match) => match.key),
      ["amicus1", "amicus2"],
    );
  });

  it("matches an English gloss when no headword starts with the query", async () => {
    const body = await getSuggestions(base, "girl");
    const puella = body.matches.find((match) => match.key === "puella");
    assert.ok(puella);
    assert.equal(puella.gloss, "girl");
    const keys = body.matches.map((match) => match.key);
    assert.deepEqual(keys, [...keys].sort(compareKeys));
  });

  it("returns no matches for a blank query", async () => {
    const missing = await getSuggestions(base, "");
    assert.deepEqual(missing.matches, []);
    const blank = await fetch(`${base}/api/words`);
    assert.equal(blank.status, 200);
    assert.deepEqual(await blank.json(), { ok: true, query: "", matches: [] });
  });

  it("resolves an inflected noun to its headword", async () => {
    const body = await getSearch(base, "puellis");
    const puella = body.matches.find((match) => match.key === "puella");
    assert.ok(puella);
    assert.equal(puella.headword, "pŭella");
    assert.equal(puella.gloss, "girl");
    assert.ok(body.matches.length <= 10);

    const plural = await getSearch(base, "puellarum");
    assert.ok(plural.matches.some((match) => match.key === "puella"));
  });

  it("resolves oblique forms of -er and -ir nouns, with and without the e", async () => {
    for (const [form, key] of [
      ["magistros", "magister"],
      ["agri", "ager"],
      ["pueros", "puer"],
      ["viros", "vir"],
    ] as const) {
      const body = await getSearch(base, form);
      assert.ok(body.matches.some((match) => match.key === key), `${form} should reach ${key}`);
    }
  });

  it("resolves an inflected verb to its headword", async () => {
    const body = await getSearch(base, "vident");
    const video = body.matches.find((match) => match.key === "video");
    assert.ok(video);
    assert.equal(video.class, "verb");
    // Form hits lead; definitions containing "vident" ("evident", "provident") trail them.
    assert.equal(body.matches[0]?.key, "video");
    assert.ok(body.matches.length <= SUGGESTION_LIMIT);

    const imperfect = await getSearch(base, "videbat");
    assert.ok(imperfect.matches.some((match) => match.key === "video"));

    const present = await getSearch(base, "amat");
    assert.ok(present.matches.some((match) => match.key === "amo"));
  });

  it("returns the headword itself from the results search", async () => {
    const body = await getSearch(base, "puella");
    assert.equal(body.query, "puella");
    assert.equal(body.matches[0]?.key, "puella");
  });

  it("honors mode=latin by skipping English gloss hits", async () => {
    const body = await getSearch(base, "girl", undefined, "latin");
    assert.equal(body.matches.length, 0);
    const both = await getSearch(base, "girl");
    assert.ok(both.matches.some((match) => match.key === "puella"));
  });

  it("honors mode=english for English-only search", async () => {
    const body = await getSearch(base, "girl", undefined, "english");
    assert.ok(body.matches.some((match) => match.key === "puella"));
  });

  it("orders English definition matches by gloss quality, not raw substring", async () => {
    const body = await getSearch(base, "girl");
    const keys = body.matches.map((match) => match.key);
    const puella = keys.indexOf("puella");
    const adulescentula = keys.indexOf("adulescentula");
    assert.ok(puella >= 0 && adulescentula >= 0);
    assert.ok(puella < adulescentula);
  });

  it("matches English anywhere in a lower-ranked definition, ignoring case", async () => {
    const body = await getSearch(base, "Seize The Day");
    assert.ok(body.matches.some((match) => match.key === "carpo"));
    assert.deepEqual(body.matches, (await getSearch(base, "seize the day")).matches);
  });

  it("keeps spaces in a multi-word English query", async () => {
    const body = await getSearch(base, "young girl");
    assert.deepEqual(
      body.matches.map((match) => match.key),
      ["adulescentula", "juvenculus"],
    );
  });

  it("lists Latin form hits before English definition hits", async () => {
    const body = await getSearch(base, "puella");
    const keys = body.matches.map((match) => match.key);
    assert.equal(keys[0], "puella");
    // bellus, biceps, and rarus mention "puella" inside an English definition.
    assert.ok(keys.includes("bellus"));
  });

  it("includes gloss and paradigm numbers on search matches", async () => {
    const body = await getSearch(base, "puella");
    const puella = body.matches.find((match) => match.key === "puella");
    assert.ok(puella);
    assert.equal(puella.gloss, "girl");
    assert.equal(puella.declension, 1);
    assert.equal(puella.conjugation, null);

    const amo = await getSearch(base, "amo");
    const first = amo.matches.find((match) => match.key === "amo");
    assert.ok(first);
    assert.equal(first.conjugation, 1);
    assert.equal(first.declension, null);
  });

  it("comma-joins consecutive headline glosses on search matches", async () => {
    const body = await getSearch(base, "imperium");
    const imperium = body.matches.find((match) => match.key === "imperium");
    assert.ok(imperium);
    assert.equal(imperium.gloss, "command, empire");
  });

  it("puts the headword of an inflected form first in the recommendation list", async () => {
    for (const [form, key] of [
      ["puellis", "puella"],
      ["agricolam", "agricola1"],
      ["videt", "video"],
      ["vidit", "video"],
      ["regem", "rex1"],
      ["corporis", "corpus"],
      ["cepit", "capio1"],
      ["fuit", "sum1"],
    ]) {
      const body = await getSuggestions(base, form);
      assert.equal(body.matches[0]?.key, key, form);
    }
  });

  it("finds a verb from its imperative", async () => {
    // Over HTTP once (the rate limit caps requests per test run), then through the search functions.
    assert.equal((await getSuggestions(base, "vide")).matches[0]?.key, "video");
    assert.ok((await getSearch(base, "vide")).matches.some((match) => match.key === "video"));
    for (const [form, key] of [
      ["vide", "video"],
      ["videte", "video"],
      ["amate", "amo"],
      ["audi", "audio"],
      ["dic", "dico2"],
      ["duc", "duco"],
      ["fac", "facio"],
      ["fer", "fero"],
      ["este", "sum1"],
      ["noli", "nolo"],
      ["hortare", "hortor"],
      ["sequimini", "sequor"],
    ]) {
      assert.equal(suggestWithForms(form).matches[0]?.key, key, `${form} suggests ${key} first`);
      assert.ok(searchForms(form).matches.some((match) => match.key === key), `${form} → ${key}`);
    }
    // ama is also a headword (a cross-reference to hama), which keeps first place.
    const ama = suggestWithForms("ama");
    assert.deepEqual(ama.matches.slice(0, 2).map((match) => match.key), ["ama", "amo"]);
  });

  it("ranks a grid form ahead of another word's imperative spelled the same", async () => {
    // rege is the ablative of rex and the imperative of rego; lege of lex and of lego.
    for (const [form, first, imperative] of [
      ["rege", "rex1", "rego"],
      ["lege", "lex", "lego2"],
    ]) {
      const keys = suggestWithForms(form).matches.map((match) => match.key);
      assert.equal(keys[0], first, form);
      assert.ok(keys.includes(imperative), `${form} also lists ${imperative}: ${keys.join(", ")}`);
    }
  });

  it("finds perfect stems and third-declension oblique forms on a submitted search", async () => {
    for (const [form, key] of [
      ["rexit", "rego"],
      ["militem", "miles"],
      ["portu", "portus"],
      ["maior", "magnus1"],
      ["huius", "hic1"],
    ]) {
      const body = await getSearch(base, form);
      assert.ok(body.matches.some((match) => match.key === key), `${form} → ${key}`);
    }
  });

  it("404s an unknown key", async () => {
    const response = await fetch(`${base}/api/words/not-a-word-zz`);
    assert.equal(response.status, 404);
    const body = (await response.json()) as { error: { code: string; message: string } };
    assert.equal(body.error.code, "not_found");
    assert.equal(body.error.message, "No entry for that word.");
  });

  it("finds entries when the query uses macrons or breves", async () => {
    const suggest = await getSuggestions(base, "pūella");
    assert.equal(suggest.query, "puella");
    assert.equal(suggest.matches[0]?.key, "puella");

    const search = await getSearch(base, "amō");
    assert.equal(search.query, "amo");
    assert.ok(search.matches.some((match) => match.key === "amo"));

    const ligature = await getSearch(base, "\uFB01des");
    assert.ok(ligature.matches.some((match) => match.key.startsWith("fides")));
  });

  it("displays J as I and resolves eius or ejus to the same entry", async () => {
    const byJ = await getWord(base, "ejus");
    assert.equal(byJ.word.key, "ejus");
    assert.equal(byJ.word.headword, "eius");

    const byI = await getWord(base, "eius");
    assert.equal(byI.word.key, "ejus");
    assert.equal(byI.word.headword, "eius");

    const suggestJ = await getSuggestions(base, "ejus");
    assert.ok(suggestJ.matches.some((match) => match.key === "ejus"));
    assert.equal(suggestJ.matches.find((match) => match.key === "ejus")?.headword, "eius");

    const suggestI = await getSuggestions(base, "eius");
    assert.ok(suggestI.matches.some((match) => match.key === "ejus"));

    const searchJ = await getSearch(base, "ejus");
    const searchI = await getSearch(base, "eius");
    assert.ok(searchJ.matches.some((match) => match.key === "ejus"));
    assert.ok(searchI.matches.some((match) => match.key === "ejus"));
    assert.equal(searchJ.query, "eius");
    assert.equal(searchI.query, "eius");
  });

  it("lookup returns curated glosses for a matching form", async () => {
    const response = await fetch(`${base}/api/lookup?q=puellam`);
    assert.equal(response.status, 200);
    const body = (await response.json()) as {
      ok: boolean;
      word: { key: string; definitions: Array<{ rank: number; text: string }> } | null;
    };
    assert.equal(body.ok, true);
    assert.ok(body.word);
    assert.equal(body.word.key, "puella");
    assert.ok(body.word.definitions.length > 0);
  });

  it("lookup in english mode returns puella for girl", async () => {
    const response = await fetch(`${base}/api/lookup?q=girl&mode=english`);
    assert.equal(response.status, 200);
    const body = (await response.json()) as {
      ok: boolean;
      stopword: boolean;
      word: { key: string } | null;
      matches: Array<{ key: string }>;
    };
    assert.equal(body.ok, true);
    assert.equal(body.stopword, false);
    assert.ok(body.word);
    assert.ok(["puella", "puera"].includes(body.word.key));
    assert.ok(body.matches.some((match) => match.key === "puella"));
  });

  it("lookup in english mode treats the as a stopword", async () => {
    const response = await fetch(`${base}/api/lookup?q=the&mode=english`);
    const body = (await response.json()) as { ok: boolean; stopword: boolean; word: unknown };
    assert.equal(body.ok, true);
    assert.equal(body.stopword, true);
    assert.equal(body.word, null);
  });

  it("lookup in english mode offers ille and qui for that", async () => {
    const response = await fetch(`${base}/api/lookup?q=that&mode=english`);
    const body = (await response.json()) as { stopword: boolean; matches: Array<{ key: string }> };
    assert.equal(body.stopword, false);
    const keys = body.matches.map((match) => match.key);
    assert.ok(keys.includes("ille") && keys.includes("qui1"), keys.join(","));
  });

  it("lookup returns null when there is no curated match", async () => {
    const response = await fetch(`${base}/api/lookup?q=zznotaword`);
    assert.equal(response.status, 200);
    const body = (await response.json()) as { ok: boolean; word: unknown };
    assert.equal(body.ok, true);
    assert.equal(body.word, null);
  });

  it("shows what castrum, ager, and balneum mean in the plural", async () => {
    const castrum = await getWord(base, "castrum");
    assert.equal(castrum.plural?.singular, "a fort, any fortified place");
    assert.deepEqual(castrum.plural?.forms.map((form) => [form.plural, form.meaning]), [["castra", "a military camp"]]);
    const example = castrum.plural?.forms[0]?.example;
    assert.equal(example?.latin, "Milites castra posuerunt.");
    assert.deepEqual(example?.segments.filter((segment) => segment.marked).map((segment) => segment.text), ["castra"]);
    assert.ok(castrum.plural?.note?.includes("bina castra"));

    const ager = await getWord(base, "ager");
    assert.equal(ager.plural?.forms[0]?.plural, "agri");
    assert.match(ager.plural?.forms[0]?.meaning ?? "", /countryside/);

    const balneum = await getWord(base, "balneum");
    assert.equal(balneum.plural?.forms[0]?.plural, "balneae");
    assert.match(balneum.plural?.forms[0]?.meaning ?? "", /public baths/);
  });

  it("lists both plurals of locus and none for ordinary nouns", async () => {
    const locus = await getWord(base, "locus");
    assert.deepEqual(locus.plural?.forms.map((form) => form.plural), ["loca", "loci"]);
    assert.equal((await getWord(base, "puella")).plural, null);
    assert.equal((await getWord(base, "amo")).plural, null);
  });

  it("formats plural examples in the chosen letterform", async () => {
    const classical = await getWord(base, "vinculum");
    assert.equal(classical.plural?.forms[0]?.example?.latin, "Captivum in vincula coniecerunt.");
    const lewis = await getWord(base, "vinculum", "j");
    assert.equal(lewis.plural?.forms[0]?.example?.latin, "Captivum in vincula conjecerunt.");
  });

  it("letterform=j keeps Lewis & Short J in displayed Latin", async () => {
    const classical = await getWord(base, "ejus");
    assert.equal(classical.word.headword, "eius");

    const lewis = await getWord(base, "ejus", "j");
    assert.equal(lewis.word.headword, "ejus");

    const suggest = await getSuggestions(base, "ejus", "j");
    assert.equal(suggest.matches.find((match) => match.key === "ejus")?.headword, "ejus");
  });
});

async function getSearch(
  base: string,
  query: string,
  letterform?: "i" | "j",
  mode?: "latin" | "english" | "dictionary",
): Promise<SuggestionList> {
  const params = new URLSearchParams({ q: query });
  if (letterform) params.set("letterform", letterform);
  if (mode) params.set("mode", mode);
  const response = await fetch(`${base}/api/search?${params}`);
  assert.equal(response.status, 200);
  return (await response.json()) as SuggestionList;
}

async function getSuggestions(base: string, query: string, letterform?: "i" | "j"): Promise<SuggestionList> {
  const suffix = letterform ? `&letterform=${letterform}` : "";
  const response = await fetch(`${base}/api/words?q=${encodeURIComponent(query)}${suffix}`);
  assert.equal(response.status, 200);
  return (await response.json()) as SuggestionList;
}

async function getWord(base: string, key: string, letterform?: "i" | "j"): Promise<WordDetail> {
  const suffix = letterform ? `?letterform=${letterform}` : "";
  const response = await fetch(`${base}/api/words/${encodeURIComponent(key)}${suffix}`);
  assert.equal(response.status, 200);
  return (await response.json()) as WordDetail;
}

function compareKeys(left: string, right: string): number {
  const folded = left.toLowerCase().localeCompare(right.toLowerCase());
  if (folded !== 0) return folded;
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function findSense(nodes: SenseNode[], text: string): SenseNode | undefined {
  for (const node of nodes) {
    if (node.text === text) return node;
    const child = findSense(node.children, text);
    if (child) return child;
  }
  return undefined;
}
