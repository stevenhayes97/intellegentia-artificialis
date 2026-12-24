import assert from "node:assert/strict";
import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { createApp } from "./app.ts";
import { foldLatin } from "./dictionary/latin.ts";
import { searchForms, suggestWithForms } from "./dictionary/search.ts";
import { SUGGESTION_LIMIT, type SuggestionList } from "./dictionary/suggest.ts";
import { loadWord, type SenseNode, type WordDetail } from "./dictionary/word.ts";
import { dictionaryDb } from "./dictionary/db.ts";
import { resolveLadderWord } from "./flashcards.ts";
import { VOCABULARY_UNITS } from "./vocabulary-ladder.ts";
import { PANTHEON } from "../../web/src/roman-history.ts";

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

  // Checks that every god in the History page's Pantheon table links to a dictionary entry of the same name, and that
  // names shared with an ordinary word or a place (liber "book", Luna the town) open the entry that covers the god.
  it("has an entry for every god the Pantheon table links to", () => {
    const plain = (text: string) =>
      text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replaceAll("j", "i").replaceAll("v", "u");
    for (const god of PANTHEON) {
      const page = loadWord(god.key);
      assert.ok(page, `${god.latin}: no entry ${god.key}`);
      assert.equal(page.word.key, god.key);
      assert.equal(plain(page.word.headword), plain(god.latin.split(" ")[0]), god.key);
    }
    const key = (english: string) => PANTHEON.find((god) => god.english === english)?.key;
    assert.equal(key("Venus"), "Venus1");
    assert.equal(key("Ops"), "Ops2");
    assert.equal(key("Dis, or Pluto"), "Dis2");
    assert.equal(key("Liber, or Bacchus"), "Liber3");
    assert.equal(key("Luna"), "luna1");
    assert.equal(key("Quirinus"), "Quirinus1");
    assert.equal(key("Lares"), "Lares1");
  });

  // Checks that luna and somnus name the deity after the everyday meanings, since the Pantheon table links to them.
  it("defines Luna and Somnus as deities as well as the moon and sleep", () => {
    const texts = (key: string) => loadWord(key)?.customDefinition.map((item) => item.text) ?? [];
    assert.equal(texts("luna1")[0], "moon");
    assert.equal(texts("luna1").at(-1), "as a deity, Luna, the goddess of the moon");
    assert.equal(texts("somnus")[0], "sleep");
    assert.equal(texts("somnus").at(-1), "as a deity, Somnus, the god of sleep");
  });

  // Checks that GET /api/words/puella returns everything the word page needs: headword, principal parts with highlight, gloss, declension table, ranked custom definitions, example sentence, Lewis & Short senses and pronunciation.
  // This is the main word page response, and it ties together every part that a student sees.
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

  // Checks that a key in a different case (Puella) finds the entry when it is unique.
  // Links and typed URLs may use capitals, and they should still open the word.
  it("accepts a unique case-insensitive key", async () => {
    const body = await getWord(base, "Puella");
    assert.equal(body.word.key, "puella");
  });

  // Checks that adjectives of the a/um and two-ending types return seven-column declension tables with the right principal parts.
  // The word page must show all genders for adjectives.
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

  // Checks that comparative and superlative tables are returned only for degrees the dictionary attests, including irregular ones, and not for omnis, aureus or unus.
  // Showing degrees that were never used would teach Latin that does not exist.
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

  // Checks that audio returns a fourth-conjugation table with the expected tense columns, mood and voice groups, and forms.
  // This confirms the column layout the web app relies on, using a full regular verb.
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
    assert.deepEqual(
      body.table?.groups?.map((group) => group.label),
      ["Indicative active", "Indicative passive", "Subjunctive active", "Subjunctive passive"],
    );
    assert.equal(body.table?.rows[0]?.cells[3], "audīvi");
    assert.equal(body.table?.rows[0]?.cells[0], "audio");
    assert.equal(body.table?.rows[1]?.cells[0], "audis");
    assert.equal(body.table?.rows[2]?.cells[0], "audit");
  });

  // Checks that verbs the converter mislabelled as adverbs or participial adjectives (nescio, apto, meditor) get verb tables, with apto's present unmarked and meditor as a deponent.
  // These are common verbs that had no table until the labels were fixed.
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

  // Checks that puer is returned as a second-declension masculine noun that keeps its e, with the right highlight and forms.
  // Puer is a classic textbook word, and dropping the e would give wrong forms like pri.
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

  // Checks that nouns the converter had filed under other parts of speech (magister, dominus, Roma, rex, vir) are returned as nouns with the right details.
  // These are among the most common nouns, and wrong labels would hide their tables.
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

  // Checks that adjectives return their endings and declension number (bonus, magnus, acer, felix).
  // The principal parts and declension are shown at the top of the word page.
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

  // Checks that balneum returns a second-declension neuter table.
  // This word once had a broken header, and the table must be built correctly now.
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

  // Checks that sagittarius returns a second-declension masculine table.
  // This -ius noun once failed to get a table.
  it("returns sagittarius as a second-declension masculine noun", async () => {
    const body = await getWord(base, "sagittarius");
    assert.equal(body.word.class, "noun");
    assert.equal(body.word.declension, 2);
    assert.equal(body.word.gender, "M");
    assert.equal(body.table?.kind, "declension");
    assert.deepEqual(body.table?.rows.find((row) => row.label === "Nominative")?.cells, ["sagittārius", "sagittāriī"]);
  });

  // Checks that substantives Lewis & Short files under adjective headers (nuntius, philosophus, accola) are returned as nouns.
  // Learners know these words as nouns, and an adjective table would be confusing.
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

  // Checks that noun tables are built for entries whose headers used to block them (plaustrum, os, pinus, domus, sacramentum), including both genitive plurals of domus.
  // Each had a malformed or unusual header, and each is a word students meet.
  it("builds noun tables the converter's header text used to block", () => {
    const genitive = (key: string) => loadWord(key)!.table?.rows.find((row) => row.label === "Genitive")?.cells;
    // plaustrum had "ae, F.n"; os had a genitive the expander could not join; pinus lists "ūs and i".
    assert.deepEqual(genitive("plaustrum"), ["plaustrī", "plaustrōrum"]);
    assert.deepEqual(genitive("os1"), ["ōris", "ōrum"]);
    assert.deepEqual(genitive("pinus"), ["pīnūs", "pīnuum"]);
    assert.deepEqual(genitive("domus"), ["domūs", "domuum, domōrum"]);
    assert.deepEqual(genitive("sacramentum"), ["sacrāmentī", "sacrāmentōrum"]);
  });

  // Checks that verbs whose header was cut off or has an alternative present (cibo, carpo, existimo, surgo) get conjugation tables.
  // These verbs had no table because of damaged headers in the source data.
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
      if (perfect)
        assert.ok(body.table?.rows[0]?.cells.includes(perfect), `${key}: ${body.table?.rows[0]?.cells.join(" ")}`);
    }
    assert.ok(loadWord("cibo")?.lewisShort[0]?.text.startsWith("cibus, to give food"));
  });

  // Checks that hyphenated participles and -ur adjectives (praeditus, nonnullus, satur) are declined as adjectives.
  // Their headers used to stop the parser.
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

  // Checks that the third-declension neuters corpus and iter return tables, with itineris for iter, and have custom definitions.
  // Iter has an irregular stem in the oblique cases.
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

  // Checks that the ambiguous key amicus gives 404, while amicus2 returns the noun.
  // There are two amicus entries, and the API must not guess which one is meant.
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

  // Checks that a one-letter prefix returns exactly the suggestion limit, in alphabetical order, matching the headword or gloss.
  // The type-ahead must be quick and predictable, with a fixed number of suggestions.
  it("returns the first 25 alphabetical matches for a prefix", async () => {
    const body = await getSuggestions(base, "a");
    assert.equal(body.query, "a");
    assert.equal(body.matches.length, SUGGESTION_LIMIT);
    const keys = body.matches.map((match) => match.key);
    assert.deepEqual(keys, [...keys].sort(compareKeys));
    assert.ok(
      body.matches.every(
        (match) => match.key.toLowerCase().startsWith("a") || match.gloss?.toLowerCase().startsWith("a"),
      ),
    );
  });

  // Checks that a suggestion query with breves is folded and puella comes first, with its headword and gloss.
  // The exact word a student typed should be at the top.
  it("returns puella first among puella matches", async () => {
    const body = await getSuggestions(base, "Pŭella");
    assert.equal(body.query, "puella");
    assert.equal(body.matches[0]?.key, "puella");
    assert.equal(body.matches[0]?.headword, "pŭella");
    assert.equal(body.matches[0]?.gloss, "girl");
    assert.ok(body.matches.length <= SUGGESTION_LIMIT);
  });

  // Checks that the amicus homonyms come back in order (amicus1, amicus2).
  // Students should see both entries in a stable order.
  it("returns amicus homonyms in alphabetical order", async () => {
    const body = await getSuggestions(base, "amicus");
    assert.deepEqual(
      body.matches.map((match) => match.key),
      ["amicus1", "amicus2"],
    );
  });

  // Checks that suggestions include English gloss matches when no headword starts with the query, still in alphabetical order.
  // Students often type the English word into the box.
  it("matches an English gloss when no headword starts with the query", async () => {
    const body = await getSuggestions(base, "girl");
    const puella = body.matches.find((match) => match.key === "puella");
    assert.ok(puella);
    assert.equal(puella.gloss, "girl");
    const keys = body.matches.map((match) => match.key);
    assert.deepEqual(keys, [...keys].sort(compareKeys));
  });

  // Checks that a blank query returns no matches, including GET /api/words with no query.
  // An empty box should show nothing rather than an error or the whole dictionary.
  it("returns no matches for a blank query", async () => {
    const missing = await getSuggestions(base, "");
    assert.deepEqual(missing.matches, []);
    const blank = await fetch(`${base}/api/words`);
    assert.equal(blank.status, 200);
    assert.deepEqual(await blank.json(), { ok: true, query: "", matches: [] });
  });

  // Checks that the search finds puella from the inflected forms puellis and puellarum, with at most 10 results.
  // Students search for the words they see in sentences, which are usually inflected.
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

  // Checks that oblique forms of -er and -ir nouns are found with and without the e (magistros, agri, pueros, viros).
  // These nouns drop or keep the e, and the search must handle both.
  it("resolves oblique forms of -er and -ir nouns, with and without the e", async () => {
    for (const [form, key] of [
      ["magistros", "magister"],
      ["agri", "ager"],
      ["pueros", "puer"],
      ["viros", "vir"],
    ] as const) {
      const body = await getSearch(base, form);
      assert.ok(
        body.matches.some((match) => match.key === key),
        `${form} should reach ${key}`,
      );
    }
  });

  // Checks that the inflected verb vident finds video first, ahead of English definitions that contain the letters, and that videbat and amat also find their verbs.
  // Verbs are inflected the most, and form matches must come before accidental text matches.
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

  // Checks that searching a headword returns that headword first.
  // An exact match is what the student is looking for.
  it("returns the headword itself from the results search", async () => {
    const body = await getSearch(base, "puella");
    assert.equal(body.query, "puella");
    assert.equal(body.matches[0]?.key, "puella");
  });

  // Checks that mode latin skips English gloss matches, while the default mode includes them.
  // Students who pick Latin search should only get Latin matches.
  it("honors mode=latin by skipping English gloss hits", async () => {
    const body = await getSearch(base, "girl", undefined, "latin");
    assert.equal(body.matches.length, 0);
    const both = await getSearch(base, "girl");
    assert.ok(both.matches.some((match) => match.key === "puella"));
  });

  // Checks that mode english finds puella for girl.
  // This is the main English-to-Latin search path.
  it("honors mode=english for English-only search", async () => {
    const body = await getSearch(base, "girl", undefined, "english");
    assert.ok(body.matches.some((match) => match.key === "puella"));
  });

  // Checks that English results are ordered by gloss quality, so puella comes before adulescentula.
  // The common word should come first, not whichever contains the letters.
  it("orders English definition matches by gloss quality, not raw substring", async () => {
    const body = await getSearch(base, "girl");
    const keys = body.matches.map((match) => match.key);
    const puella = keys.indexOf("puella");
    const adulescentula = keys.indexOf("adulescentula");
    assert.ok(puella >= 0 && adulescentula >= 0);
    assert.ok(puella < adulescentula);
  });

  // Checks that English words are found anywhere in a lower-ranked definition, ignoring case.
  // Phrases like seize the day are only in later definitions of carpo, and students should still find it.
  it("matches English anywhere in a lower-ranked definition, ignoring case", async () => {
    // carpo rank 3: "of animals, to crop or browse".
    const body = await getSearch(base, "Crop Or Browse");
    assert.ok(body.matches.some((match) => match.key === "carpo"));
    assert.deepEqual(body.matches, (await getSearch(base, "crop or browse")).matches);
  });

  // Checks that a multi-word English query keeps its spaces and matches the phrase.
  // Searching each word separately would give unrelated results.
  it("keeps spaces in a multi-word English query", async () => {
    const body = await getSearch(base, "young girl");
    const keys = body.matches.map((match) => match.key);
    // The curated matches first (juvenculus has the gloss "young girl", adulescentula mentions "a very young girl"),
    // then Lewis & Short senses that say "young girl" (virgo).
    assert.deepEqual(keys.slice(0, 2), ["juvenculus", "adulescentula"]);
    assert.ok(keys.includes("virgo"), keys.join(", "));
  });

  // Checks that Latin form matches come before English definition matches.
  // A Latin word typed by the student should find that word first, not words that mention it in English.
  it("lists Latin form hits before English definition hits", async () => {
    // regem is a form of rex, and also appears inside English definitions (consaluto: regem consalutare).
    const body = await getSearch(base, "regem");
    const keys = body.matches.map((match) => match.key);
    assert.equal(keys[0], "rex1");
    assert.ok(keys.includes("consaluto"));
    // A query that is a Latin headword skips lower-ranked definitions: bellus, biceps and rarus only
    // quote "puella" in Latin examples (bella puella), the noise db-fix 0042's search change removed.
    const puella = searchForms("puella").matches.map((match) => match.key);
    assert.deepEqual(puella, ["puella"]);
  });

  // Checks that search matches carry the gloss and declension or conjugation number.
  // The result list shows these so students can pick the right entry.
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

  // Checks that a search match shows consecutive headline glosses joined by commas (command, empire).
  // Short glosses give a quick sense of the word in the list.
  it("comma-joins consecutive headline glosses on search matches", async () => {
    const body = await getSearch(base, "imperium");
    const imperium = body.matches.find((match) => match.key === "imperium");
    assert.ok(imperium);
    assert.equal(imperium.gloss, "command, empire");
  });

  // Checks that the headword of an inflected form is first in the suggestion list for many forms, including irregular ones (fuit, cepit).
  // Students expect the lemma of the form they typed at the top.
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

  // Checks that imperatives find their verb, including short and irregular ones (dic, duc, fac, fer, este, noli) and deponents, and that the headword ama still comes before amo.
  // Imperatives often look unlike the lemma, and students meet them in commands and dialogue.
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
      assert.ok(
        searchForms(form).matches.some((match) => match.key === key),
        `${form} → ${key}`,
      );
    }
    // ama is also a headword (a cross-reference to hama), which keeps first place.
    const ama = suggestWithForms("ama");
    assert.deepEqual(
      ama.matches.slice(0, 2).map((match) => match.key),
      ["ama", "amo"],
    );
  });

  // Checks that a table form (rege as the ablative of rex) ranks ahead of another word's imperative with the same spelling, while the imperative is still listed.
  // The noun form is the more common reading, but the verb should still be available.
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

  // Checks that infinitives find their verb: present, perfect, deponent, irregular, and passive.
  // They are the form textbooks and dictionaries quote, and the person grid does not hold them.
  it("finds a verb from its infinitive", () => {
    for (const [form, key] of [
      ["videre", "video"],
      ["capere", "capio1"],
      ["audire", "audio"],
      ["esse", "sum1"],
      ["posse", "possum"],
      ["ire", "eo1"],
      ["ferre", "fero"],
      ["velle", "volo1"],
      ["amavisse", "amo"],
      ["fuisse", "sum1"],
      ["loqui", "loquor"],
      ["fieri", "fio"],
      ["videri", "video"],
      ["capi", "capio1"],
      ["vidēre", "video"],
    ]) {
      assert.equal(suggestWithForms(form, { mode: "latin" }).matches[0]?.key, key, `${form} suggests ${key} first`);
      assert.ok(
        searchForms(form, { mode: "latin" }).matches.some((match) => match.key === key),
        `${form} finds ${key}`,
      );
    }
  });

  // Checks the order when an infinitive is spelled like a form of another word: an active or deponent infinitive comes first, a passive one after the noun.
  // amare is almost always amo and not amarus, but regi is usually the dative of rex; both readings stay listed.
  it("ranks active infinitives ahead of another word's form and passive ones after it", () => {
    for (const [form, first, second] of [
      ["mori", "morior", "mos"],
      ["latere", "lateo", "latus2"],
      ["regi", "rex1", "rego"],
      ["duci", "dux", "duco"],
      ["ferri", "ferrum", "fero"],
    ]) {
      const keys = suggestWithForms(form, { mode: "latin" }).matches.map((match) => match.key);
      assert.equal(keys[0], first, form);
      assert.ok(keys.includes(second), `${form} also lists ${second}: ${keys.join(", ")}`);
    }
    // fore is also a headword (a cross-reference), which keeps first place; sum still follows.
    assert.ok(suggestWithForms("fore", { mode: "latin" }).matches.some((match) => match.key === "sum1"));
    // amare is also an adverb's headword, which keeps first place; amo comes before amarus.
    const amare = suggestWithForms("amare", { mode: "latin" }).matches.map((match) => match.key);
    assert.deepEqual(amare.slice(0, 3), ["amare", "amo", "amarus"]);
  });

  // Checks that participles, gerundives, and gerunds find their verb in every case, for regular, deponent, and irregular verbs.
  // Latin prose is full of them, and only the masculine nominative of the perfect participle is in the grid.
  it("finds a verb from its participles and gerund", () => {
    for (const [form, key] of [
      ["amantem", "amo"],
      ["amantibus", "amo"],
      ["amandi", "amo"],
      ["amandum", "amo"],
      ["amaturam", "amo"],
      ["dicentes", "dico2"],
      ["capiendo", "capio1"],
      ["captos", "capio1"],
      ["missis", "mitto"],
      ["euntem", "eo1"],
      ["eundum", "eo1"],
      ["latam", "fero"],
      ["locutae", "loquor"],
      ["sequentibus", "sequor"],
      ["futurorum", "sum1"],
    ]) {
      for (const found of [suggestWithForms(form, { mode: "latin" }), searchForms(form, { mode: "latin" })]) {
        const keys = found.matches.map((match) => match.key);
        assert.ok(keys.includes(key), `${form} finds ${key}: ${keys.join(", ")}`);
      }
    }
    // A noun's own form stays ahead of the participle spelled the same.
    const facta = suggestWithForms("facta", { mode: "latin" }).matches.map((match) => match.key);
    assert.ok(facta.indexOf("factum") < facta.indexOf("facio"), facta.join(", "));
  });

  // Checks that an English word that is Latin only as a participle (beans from beo, humans from humo) still gets matches from the Lewis & Short senses.
  // Reading them as Latin cut beans from 25 results to 6; amandi has no English match, so it must stay Latin only.
  it("keeps the full English results for words spelled like participles", () => {
    for (const word of ["beans", "humans"]) {
      for (const mode of ["english", "dictionary"] as const) {
        assert.equal(searchForms(word, { mode }).matches.length, 25, `${word} (${mode})`);
      }
    }
    assert.deepEqual(searchForms("amandi", { mode: "english" }).matches, []);
  });

  // Checks the perfect infinitive and participle built from Lewis & Short's shortened principal parts, one verb for each way they are shortened.
  // Joining them wrongly showed atus for avocatus and osus for ostensus on the word pages, and search used the same forms.
  it("joins shortened principal parts to the verb's stem", () => {
    for (const [key, infinitive, participle] of [
      ["amando", "amandavisse", "amandatus"],
      ["aspiro", "aspiravisse", "aspiratus"],
      ["avoco", "avocavisse", "avocatus"],
      ["avolo", "avolavisse", "avolatus"],
      ["eripio", "eripuisse", "ereptus"],
      ["ostendo", "ostendisse", "ostensus"],
      ["suspendo", "suspendisse", "suspensus"],
      ["conspergo", "conspersisse", "conspersus"],
      ["distinguo", "distinxisse", "distinctus"],
      ["distringo", "distrinxisse", "districtus"],
      ["intercurro", "intercurrisse", "intercursus"],
      ["admisceo", "admiscuisse", "admixtus"],
      ["involvo", "involvisse", "involutus"],
      ["occido1", "occidisse", "occisus"],
      ["possideo", "possedisse", "possessus"],
      ["perimo", "peremisse", "peremptus"],
      ["inunguo", "inunxisse", "inunctus"],
      ["transadigo", "transadegisse", "transadactus"],
      ["expallesco", "expalluisse", null],
      ["succenseo", "succensuisse", "succensus"],
      ["adipiscor", null, "adeptus"],
      ["ardeo", "arsisse", "arsus"],
      ["quiesco", "quievisse", "quietus"],
      ["obrigesco", "obriguisse", null],
      ["pallesco", "palluisse", null],
      ["ascisco", "ascivisse", "ascitus"],
      ["candesco", "canduisse", null],
      ["descisco", "descivisse", "descitus"],
      ["dido1", "dididisse", "diditus"],
      ["divendo", null, "divenditus"],
      ["ingemisco", "ingemuisse", null],
      ["insurgo", "insurrexisse", "insurrectus"],
      ["praesurgo", "praesurrexisse", null],
      ["psallo", "psallisse", null],
      ["recorrigo", "recorrexisse", "recorrectus"],
      ["recreo", "recreavisse", "recreatus"],
      ["rescisco", "rescivisse", "rescitus"],
      ["resipisco", "resipivisse", null],
      ["subdistinguo", "subdistinxisse", "subdistinctus"],
      ["tollo", "sustulisse", "sublatus"],
    ] as const) {
      const table = loadWord(key)?.table;
      const forms = (table && "forms" in table && table.forms) || [];
      const value = (label: RegExp) => forms.find((form) => label.test(form.label))?.value.split(",")[0] ?? "";
      if (infinitive) assert.equal(foldLatin(value(/^Perfect infinitive/)), infinitive, key);
      if (participle) assert.equal(foldLatin(value(/^Perfect (passive )?participle/)), participle, key);
    }
  });

  // Checks that English words spelled like a participle's vocative (capture, from capturus) are not read as Latin.
  // An English search that finds a Latin form skips part of the dictionary, so these would lose results.
  it("does not read English words in -e as participles", () => {
    for (const word of ["capture", "picture", "culture", "structure", "verse"]) {
      assert.deepEqual(searchForms(word, { mode: "latin" }).matches, [], word);
    }
  });

  // Checks that a submitted search finds perfect stems and third-declension oblique forms (rexit, militem, portu, maior, huius).
  // These forms differ a lot from their lemmas and are common in texts.
  it("finds perfect stems and third-declension oblique forms on a submitted search", async () => {
    for (const [form, key] of [
      ["rexit", "rego"],
      ["militem", "miles"],
      ["portu", "portus"],
      ["maior", "magnus1"],
      ["huius", "hic1"],
    ]) {
      const body = await getSearch(base, form);
      assert.ok(
        body.matches.some((match) => match.key === key),
        `${form} → ${key}`,
      );
    }
  });

  // Checks that an unknown key gives 404 not_found with a plain message.
  // The web app shows this message when a word does not exist.
  it("404s an unknown key", async () => {
    const response = await fetch(`${base}/api/words/not-a-word-zz`);
    assert.equal(response.status, 404);
    const body = (await response.json()) as { error: { code: string; message: string } };
    assert.equal(body.error.code, "not_found");
    assert.equal(body.error.message, "No entry for that word.");
  });

  // Checks that macrons, breves and ligatures in a query are folded so the word is still found.
  // Text pasted from textbooks or PDFs often has these marks.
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

  // Checks that eius and ejus find the same entry, which is displayed as eius in classical spelling, in word, suggestion and search responses.
  // Students must find the word whichever spelling they type.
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

  // Checks that /api/lookup returns curated glosses for an inflected form.
  // This is the endpoint used when a student clicks a word in a sentence.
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

  // Checks that /api/lookup in English mode returns puella for girl.
  // Students also click English words in a sentence pair to see the Latin.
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

  // Checks that /api/lookup in English mode treats the as a stopword.
  // The UI uses this to explain why a function word has no Latin entry.
  it("lookup in english mode treats the as a stopword", async () => {
    const response = await fetch(`${base}/api/lookup?q=the&mode=english`);
    const body = (await response.json()) as { ok: boolean; stopword: boolean; word: unknown };
    assert.equal(body.ok, true);
    assert.equal(body.stopword, true);
    assert.equal(body.word, null);
  });

  // Checks that /api/lookup offers ille and qui for the English function word that.
  // that used to be refused as a stopword, so students looking it up got an empty result.
  it("lookup in english mode offers ille and qui for that", async () => {
    const response = await fetch(`${base}/api/lookup?q=that&mode=english`);
    const body = (await response.json()) as { stopword: boolean; matches: Array<{ key: string }> };
    assert.equal(body.stopword, false);
    const keys = body.matches.map((match) => match.key);
    assert.ok(keys.includes("ille") && keys.includes("qui1"), keys.join(","));
  });

  // Checks that /api/lookup returns null for a word with no match.
  // The UI needs an empty result to show nothing was found.
  it("lookup returns null when there is no curated match", async () => {
    const response = await fetch(`${base}/api/lookup?q=zznotaword`);
    assert.equal(response.status, 200);
    const body = (await response.json()) as { ok: boolean; word: unknown };
    assert.equal(body.ok, true);
    assert.equal(body.word, null);
  });

  // Checks that castrum, ager and balneum show what they mean in the plural, with an example that marks the plural form and a note.
  // These words change meaning in the plural (castra is a camp), which learners often miss.
  it("shows what castrum, ager, and balneum mean in the plural", async () => {
    const castrum = await getWord(base, "castrum");
    assert.equal(castrum.plural?.singular, "a fort, any fortified place");
    assert.deepEqual(
      castrum.plural?.forms.map((form) => [form.plural, form.meaning]),
      [["castra", "a military camp"]],
    );
    const example = castrum.plural?.forms[0]?.example;
    assert.equal(example?.latin, "Milites castra posuerunt.");
    assert.deepEqual(
      example?.segments.filter((segment) => segment.marked).map((segment) => segment.text),
      ["castra"],
    );
    assert.ok(castrum.plural?.note?.includes("bina castra"));

    const ager = await getWord(base, "ager");
    assert.equal(ager.plural?.forms[0]?.plural, "agri");
    assert.match(ager.plural?.forms[0]?.meaning ?? "", /countryside/);

    const balneum = await getWord(base, "balneum");
    assert.equal(balneum.plural?.forms[0]?.plural, "balneae");
    assert.match(balneum.plural?.forms[0]?.meaning ?? "", /public baths/);
  });

  // Checks that locus lists both plurals (loca, loci) and that ordinary words have no plural section.
  // Locus has two plurals with different meanings, and normal words should not show an empty section.
  it("lists both plurals of locus and none for ordinary nouns", async () => {
    const locus = await getWord(base, "locus");
    assert.deepEqual(
      locus.plural?.forms.map((form) => form.plural),
      ["loca", "loci"],
    );
    assert.equal((await getWord(base, "puella")).plural, null);
    assert.equal((await getWord(base, "amo")).plural, null);
  });

  // Checks that plural examples follow the chosen letterform (coniecerunt or conjecerunt).
  // Examples must match the spelling setting used on the rest of the page.
  it("formats plural examples in the chosen letterform", async () => {
    const classical = await getWord(base, "vinculum");
    assert.equal(classical.plural?.forms[0]?.example?.latin, "Captivum in vincula coniecerunt.");
    const lewis = await getWord(base, "vinculum", "j");
    assert.equal(lewis.plural?.forms[0]?.example?.latin, "Captivum in vincula conjecerunt.");
  });

  // Checks that letterform j keeps the J spelling in headwords and suggestions.
  // Students who prefer J spelling should see it everywhere.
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

describe("repaired dictionary entries (db-fixes 0032, 0033)", () => {
  const cells = (key: string, label: string, count = 3) => {
    const table = loadWord(key)?.table;
    return table?.rows
      .find((row) => row.label === label)
      ?.cells.slice(0, count)
      .join(" ")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "");
  };
  const forms = (key: string) =>
    loadWord(key)?.table?.forms?.map((form) => form.value.normalize("NFD").replace(/[̀-ͯ]/g, ""));

  // Checks the nouns whose declension, gender or genitive came in wrong from the import (via as third declension "vium", lux as masculine, proconsul "proconsis").
  // The word page, search and flashcards all read these fields, so a wrong value teaches the wrong form everywhere.
  it("gives via, lux and proconsul their real declension, gender and genitive", () => {
    assert.deepEqual(
      [loadWord("via")?.word.declension, loadWord("via")?.word.gender, cells("via", "Genitive", 1)],
      [1, "F", "viae"],
    );
    assert.equal(loadWord("lux")?.word.gender, "F");
    assert.equal(cells("proconsul", "Genitive", 1), "proconsulis");
  });

  // Checks that -er adjectives keep or drop the e as Lewis & Short's fragment says (niger, nigra; bigener, bigenera; vafer, vafra) and that third-declension ones are not doubled (celeber, celebris).
  it("declines the -er adjectives as Lewis & Short prints them", () => {
    assert.equal(cells("niger1", "Nominative"), "niger nigra nigrum");
    assert.equal(cells("piger", "Nominative"), "piger pigra pigrum");
    assert.equal(cells("impiger", "Nominative"), "impiger impigra impigrum");
    assert.equal(cells("vafer", "Nominative"), "vafer vafra vafrum");
    assert.equal(cells("bigener", "Nominative"), "bigener bigenera bigenerum");
    assert.equal(cells("celeber", "Nominative"), "celeber celebris celebre");
    assert.equal(cells("volucer", "Nominative"), "volucer volucris volucre");
  });

  // Checks the verbs whose headers gave wrong principal parts (absolvutum, ocidi), the wrong conjugation (orior as third), or no table at all (polliceor filed as a preposition).
  it("conjugates absolvo, occido, orior and polliceor", () => {
    assert.equal(cells("absolvo", "I", 4), "absolvo absolvebam absolvam absolvi");
    assert.ok(forms("absolvo")?.includes("absolutus, -a, -um"));
    assert.equal(cells("occido2", "I", 4), "occido occidebam occidam occidi");
    assert.equal(loadWord("orior")?.word.conjugation, 4);
    assert.equal(forms("orior")?.[0], "oriri");
    assert.equal(loadWord("polliceor")?.word.class, "verb");
    assert.equal(forms("polliceor")?.[0], "polliceri");
  });

  // Checks the verbs whose future participle stands on the present stem, not on the perfect participle.
  // orior showed orturus (Lewis & Short: oriturus); first-conjugation glorior must keep gloriaturus.
  it("builds oriturus, nasciturus, fruiturus and ruiturus on the present stem", () => {
    const future = (key: string) =>
      loadWord(key)?.table?.forms?.find((form) => form.label === "Future participle")?.value;
    assert.equal(future("orior"), "oriturus, -a, -um");
    assert.equal(future("adorior"), "adoriturus, -a, -um");
    assert.equal(future("nascor"), "nasciturus, -a, -um");
    assert.equal(future("fruor"), "fruiturus, -a, -um");
    assert.equal(future("ruo"), "ruiturus, -a, -um");
    assert.equal(future("morior"), "moriturus, -a, -um");
    assert.equal(future("praemorior"), "praemoriturus, -a, -um");
    assert.equal(future("glorior"), "gloriaturus, -a, -um");
    assert.equal(future("amo"), "amaturus, -a, -um");
  });

  // Checks genitive fields the import garbled (db-fix 0034) and the doubled-syllable genitives.
  it("spells out flamen, minoratio, galeos and the restarted genitives", () => {
    assert.equal(loadWord("flamen1")?.word.principal, "flāmen, flāmĭnis");
    assert.equal(loadWord("minoratio")?.word.principal, "mĭnōrātĭo, mĭnōrātĭōnis");
    assert.equal(loadWord("galeos")?.word.principal, "gălĕos, gălĕi");
    assert.equal(loadWord("compes1")?.word.principal, "compēs, compĕdis");
    assert.equal(loadWord("praesul")?.word.principal, "praesul, praesŭlis");
    assert.equal(loadWord("pontifex")?.word.principal, "pontĭfex, pontĭfĭcis");
  });
});

describe("curated glosses and sentences (db-fixes 0038)", () => {
  const glosses = (key: string) => loadWord(key)?.customDefinition.map((item) => item.text) ?? [];
  const sentence = (key: string) => loadWord(key)?.customSentence?.latin.normalize("NFD").replace(/[̀-ͯ]/g, "");

  // Checks that ladder words lead with the sense the unit teaches, not Lewis & Short's first one (liber "bark", infans "speechless").
  // The word page shows rank 1 first, and the flashcards no longer override these three.
  it("puts the sense a learner needs first", () => {
    assert.equal(glosses("liber4")[0], "book");
    assert.equal(glosses("infans")[0], "infant, baby");
    assert.equal(glosses("pedes")[0], "foot soldier");
    assert.equal(glosses("oro")[0], "beg, pray");
    assert.equal(glosses("curia")[0], "senate house");
    assert.match(glosses("pater")[1] ?? "", /senators/);
    assert.equal(glosses("pes")[1], "foot (a measure of length)");
    assert.ok(!glosses("navis")[1]?.includes("genitals"));
  });

  // Checks the sentences that taught a wrong form (saucit for first-conjugation sauciat) or a sense outside the unit (liber as bark).
  it("fixes the example sentences", () => {
    assert.equal(sentence("saucio"), "Hostis militem sauciat");
    assert.equal(sentence("liber4"), "Liber in mensa iacet");
    assert.equal(sentence("infans"), "Infans in cunis dormit");
  });

  // Checks that no curated text carries an em dash, which the UI never shows.
  it("has no em dashes", () => {
    for (const key of ["detrimentum", "oppidum", "quoque1", "parvus"]) {
      for (const text of glosses(key)) assert.ok(!text.includes("—"), `${key}: ${text}`);
    }
  });
});

describe("curated glosses for cross-references and ladder words (db-fix 0042)", () => {
  const curatedGloss = dictionaryDb.prepare(
    "SELECT definition FROM curated_definitions WHERE entry_key = ? AND rank = 1",
  );

  // Checks that every vocabulary-ladder word's entry has a curated gloss. Most of those that lacked one are
  // Lewis & Short cross-references (male "v. 1. malus", castra "v. castrum"): search showed "-" and the page was blank.
  it("glosses the entry of every ladder word", () => {
    const missing = VOCABULARY_UNITS.flatMap((unit) => unit.words).flatMap((word) => {
      const resolved = resolveLadderWord(word);
      return resolved.ok && !curatedGloss.get(resolved.key) ? [`${word} (${resolved.key})`] : [];
    });
    assert.deepEqual(missing, []);
  });

  // Checks the search from the bug report: mălum (evil) and mālus (apple tree) had no gloss, and cancer
  // was listed because one of its lower-ranked definitions quotes "malum immedicabile cancer".
  it("glosses malum and keeps Latin quotations out of a Latin search", () => {
    const matches = searchForms("malum").matches;
    const gloss = (key: string) => matches.find((match) => match.key === key)?.gloss;
    assert.equal(gloss("malum1"), "evil, misfortune");
    assert.equal(gloss("malus2"), "apple tree");
    assert.equal(loadWord("malum1")?.word.gender, "N");
    assert.ok(!matches.some((match) => match.key === "cancer1"), "cancer1 listed for malum");
    // English hits in a rank-1 gloss still come with a Latin headword query (actor: histrio).
    assert.ok(searchForms("actor").matches.some((match) => match.key === "histrio"));
    // A lower-ranked English definition is still found (cancer1 rank 5, "in medicine a spreading eating ulcer").
    assert.ok(searchForms("eating ulcer", { mode: "english" }).matches.some((match) => match.key === "cancer1"));
    // Its Latin quotation (malum immedicabile cancer) is now a usage example, which English search does not read (db-fix 0055).
    assert.ok(!searchForms("malum", { mode: "english" }).matches.some((match) => match.key === "cancer1"));
  });
});

describe("curated glosses for common adverbs (db-fix 0043)", () => {
  // Checks that common adverbs Lewis & Short prints only inside another article ("fortiter, v. fortis",
  // "valde, v. validus") have a gloss in search and on their page, which showed "-" and "Fin." before.
  it("glosses adverbs whose Lewis & Short entry is only a pointer", () => {
    const gloss = (query: string, key = query) => searchForms(query).matches.find((match) => match.key === key)?.gloss;
    assert.equal(gloss("fortiter"), "bravely, strongly");
    assert.equal(gloss("valde"), "very, greatly");
    assert.equal(gloss("forte"), "by chance, accidentally");
    assert.equal(gloss("vero", "vero1"), "truly, but");
    for (const key of ["aegre", "certe", "magis1", "maxime", "primum", "tantum", "diligenter", "facile"]) {
      assert.ok(loadWord(key)?.customDefinition.length, `${key} has no curated definition`);
    }
    assert.equal(loadWord("magnifice")?.word.partOfSpeech, "adverb");
    // English search reaches them too.
    assert.ok(searchForms("bravely", { mode: "english" }).matches.some((match) => match.key === "fortiter"));
  });
});

describe("definition examples (db-fix 0055)", () => {
  const definition = (key: string, rank: number, letterform?: "i" | "j") =>
    loadWord(key, letterform)?.customDefinition.find((item) => item.rank === rank);

  // Checks that a definition keeps only its English meaning and its Lewis & Short quotation comes back as an example.
  it("keeps the meaning in the definition and the quotation in examples", () => {
    assert.deepEqual(definition("asinus", 4), {
      rank: 4,
      text: "as an insult, a dolt or blockhead",
      examples: [{ latin: "quid tu huic, asine, auscultas", english: "why listen to him, you ass" }],
    });
    // A definition with no example has an empty list.
    assert.deepEqual(definition("asinus", 1)?.examples, []);
  });

  // Checks examples that sat in a trailing parenthesis, with a grammar note kept in the definition.
  it("splits parenthesised examples and keeps grammar notes", () => {
    assert.equal(definition("de2", 3)?.text, "of material, made of, out of");
    assert.deepEqual(definition("de2", 3)?.examples, [{ latin: "signum de marmore", english: "a statue of marble" }]);
    assert.equal(definition("decoro", 2)?.text, "figuratively, to honour, distinguish (with an ablative)");
  });

  // Checks several examples on one definition, in order, and a bare list of Latin forms with no English.
  it("keeps several examples in order and allows Latin with no English", () => {
    assert.deepEqual(
      definition("castra", 2)?.examples.map((example) => example.latin),
      ["castra ponere", "castra movere"],
    );
    assert.deepEqual(definition("in1", 5)?.examples, [{ latin: "illabor, immitto, impello", english: null }]);
  });

  // Checks that example Latin follows the reader's letterform, like the rest of the page.
  it("formats example Latin in the chosen letterform", () => {
    assert.equal(definition("jus2", 4, "j")?.examples[0]?.latin, "in jus ire");
    assert.equal(definition("jus2", 4, "i")?.examples[0]?.latin, "in ius ire");
  });

  // Checks the data: every example belongs to a curated definition, and no definition still carries the Latin it lost.
  it("has no orphan examples and no example left in its definition", () => {
    const orphans = dictionaryDb
      .prepare(
        `SELECT COUNT(*) AS n FROM curated_definition_examples x
         WHERE NOT EXISTS (SELECT 1 FROM curated_definitions d WHERE d.entry_key = x.entry_key AND d.rank = x.rank)`,
      )
      .get() as { n: number };
    assert.equal(orphans.n, 0);
    const doubled = dictionaryDb
      .prepare(
        `SELECT x.entry_key, x.rank FROM curated_definition_examples x
         JOIN curated_definitions d ON d.entry_key = x.entry_key AND d.rank = x.rank
         WHERE instr(d.definition, x.latin) > 0 AND length(x.latin) > 12`,
      )
      .all();
    assert.deepEqual(doubled, []);
    const blank = dictionaryDb
      .prepare(`SELECT COUNT(*) AS n FROM curated_definitions WHERE trim(definition) = '' OR definition LIKE '%:'`)
      .get() as { n: number };
    assert.equal(blank.n, 0);
  });
});

describe("part of speech inferred from stubs and senses (db-fix 0050)", () => {
  // Checks the rows db-fix 0050 labelled: spelling-variant stubs take their target's class, "Advv." senses
  // are adverbs, and Roman family names are nouns with a genitive. A noun or adjective must not be left
  // without the genitive/endings and declension, which would add to the audit's noun and adjective counts.
  it("labels variant stubs, adverb senses and Roman names", () => {
    const row = (key: string) =>
      dictionaryDb
        .prepare(
          `SELECT part_of_speech, title_orthography, title_genitive, declension, gender FROM entries WHERE entry_key = ?`,
        )
        .get(key) as {
        part_of_speech: string | null;
        title_orthography: string | null;
        title_genitive: string | null;
        declension: number | null;
        gender: string | null;
      };
    assert.equal(row("rheda").part_of_speech, "noun");
    assert.equal(row("rheda").title_genitive, "ae");
    assert.equal(row("rheda").declension, 1);
    assert.equal(row("coena").gender, "F");
    assert.equal(row("herilis").part_of_speech, "adjective");
    assert.equal(row("herilis").declension, 3);
    assert.equal(row("quanquam").part_of_speech, "conjunction");
    assert.equal(row("fortuito").part_of_speech, "adverb");
    assert.equal(row("Lucretius").part_of_speech, "noun");
    assert.equal(row("Lucretius").title_genitive, "ii");
    // The verb whose stub points at a mislabelled target stays unlabelled rather than becoming an adverb.
    assert.equal(row("dispargo").part_of_speech, null);
  });

  it("leaves no noun or adjective from this fix without its endings and declension", () => {
    const gaps = dictionaryDb
      .prepare(
        `SELECT entry_key FROM entries
          WHERE main_notes GLOB '*, v. *' AND length(main_notes) < 30
            AND ((part_of_speech = 'noun' AND (title_genitive IS NULL OR declension IS NULL))
              OR (part_of_speech = 'adjective' AND (title_genitive IS NULL OR declension IS NULL)))
            AND title_orthography IS NOT NULL`,
      )
      .all();
    assert.deepEqual(gaps, []);
  });
});

describe("adverbs that were cross-reference stubs (db-fix 0051)", () => {
  const flatten = (nodes: SenseNode[]): SenseNode[] => nodes.flatMap((node) => [node, ...flatten(node.children)]);

  // Checks that adverbs whose only Lewis & Short sense was "Fin." or "P. a. fin." now show the paragraph
  // copied from the end of the adjective's article, not the pointer.
  it("shows the meaning from the parent article instead of Fin.", () => {
    for (const [key, expected] of [
      ["abdite", /secretly/],
      ["fortiter", /bravely/],
      ["valde", /vehemently/],
      ["male", /badly/],
    ] as const) {
      const senses = flatten(loadWord(key)?.lewisShort ?? []);
      assert.ok(senses.length > 0, `${key} has no senses`);
      assert.ok(
        senses.every((sense) => !/^(?:P\. a\. )?fin\.(?: [A-Za-z]\.?)?$/i.test(sense.text.trim())),
        `${key} still shows a Fin. stub`,
      );
      assert.ok(
        senses.some((sense) => expected.test(sense.text)),
        `${key} lacks ${expected}`,
      );
    }
  });

  // Checks that sub-senses were renumbered the way the import numbers them (1, 1.1, 1.2).
  it("numbers copied sub-senses under the entry's own first sense", () => {
    const senses = flatten(loadWord("fortiter")?.lewisShort ?? []);
    assert.deepEqual(
      senses.map((sense) => sense.path),
      ["1", "1.1", "1.2"],
    );
  });
});
