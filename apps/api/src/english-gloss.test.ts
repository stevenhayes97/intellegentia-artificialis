import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dictionaryDb } from "./dictionary/db.ts";
import {
  GLOSS_TIER_BOUNDARY_LOWER,
  GLOSS_TIER_BOUNDARY_RANK1,
  GLOSS_TIER_EXACT,
  GLOSS_TIER_LEADING,
  GLOSS_TIER_LEXICON,
  GLOSS_TIER_SUBSTRING,
  ENGLISH_FUNCTION_WORDS,
  compareGlossScores,
  englishFunctionWordKeys,
  englishQueryVariants,
  secondGlossTiedWithFirst,
  isEnglishStopword,
  scoreEnglishDefinition,
  scoreLexiconSense,
  scoreNameSense,
  senseNames,
  searchEnglishGlosses,
} from "./dictionary/english-gloss.ts";
import { searchForms } from "./dictionary/search.ts";

describe("englishQueryVariants", () => {
  // Checks that common English endings are removed from a query (walks to walk, picks to pick, gardens to garden).
  // Students type English words in inflected forms, and the definitions use base forms.
  it("stems common learner inflections", () => {
    assert.ok(englishQueryVariants("walks").includes("walk"));
    assert.ok(englishQueryVariants("picks").includes("pick"));
    assert.ok(englishQueryVariants("gardens").includes("garden"));
  });

  // Checks that a doubled final consonant loses one letter (running to run, stopped to stop), while singing and walked do not lose a real letter.
  // Stripping letters too eagerly would turn singing into sin, which would find the wrong Latin words.
  it("drops a letter only from a doubled final consonant", () => {
    assert.ok(englishQueryVariants("running").includes("run"));
    assert.ok(englishQueryVariants("stopped").includes("stop"));
    assert.ok(englishQueryVariants("singing").includes("sing"));
    assert.ok(!englishQueryVariants("singing").includes("sin"));
    assert.ok(englishQueryVariants("walked").includes("walk"));
    assert.ok(!englishQueryVariants("walked").includes("wal"));
  });
});

describe("isEnglishStopword", () => {
  // Checks that only words with no Latin counterpart (the, of) are stopwords, while in, that and girl are not.
  // Function words like in and that have Latin equivalents students need to find.
  it("flags only English words with no Latin counterpart", () => {
    assert.equal(isEnglishStopword("the"), true);
    assert.equal(isEnglishStopword("of"), true);
    assert.equal(isEnglishStopword("in"), false);
    assert.equal(isEnglishStopword("that"), false);
    assert.equal(isEnglishStopword("girl"), false);
  });
});

/** The words the old flat stopword list refused to search. */
const FORMER_STOPWORDS = [
  "a",
  "an",
  "and",
  "as",
  "at",
  "be",
  "but",
  "by",
  "for",
  "from",
  "he",
  "her",
  "him",
  "his",
  "i",
  "if",
  "in",
  "into",
  "is",
  "it",
  "its",
  "me",
  "my",
  "no",
  "not",
  "of",
  "on",
  "or",
  "she",
  "so",
  "than",
  "that",
  "the",
  "their",
  "them",
  "then",
  "there",
  "they",
  "this",
  "to",
  "too",
  "us",
  "was",
  "we",
  "were",
  "what",
  "when",
  "who",
  "with",
  "you",
  "your",
];

describe("english-function-words.json", () => {
  const glossed = dictionaryDb.prepare("SELECT COUNT(*) AS n FROM curated_definitions WHERE entry_key = ?");

  // Checks that every word the old stopword list refused is in the file.
  // Dropping one would make it search thousands of definitions again.
  it("covers every word of the old stopword list", () => {
    for (const word of FORMER_STOPWORDS) assert.ok(ENGLISH_FUNCTION_WORDS.has(word), word);
  });

  // Checks that keys are lowercase single words and no Latin entry repeats for a word.
  // Lookups normalize the query to one lowercase word, so any other key could never match.
  it("lists only lowercase single words, each Latin entry once", () => {
    for (const [word, keys] of ENGLISH_FUNCTION_WORDS) {
      assert.match(word, /^[a-z]+$/, word);
      assert.equal(new Set(keys).size, keys.length, `duplicate entry for ${word}`);
    }
  });

  // Checks that every listed Latin key is a dictionary entry with curated definitions.
  // An entry without them would show up in the lookup with nothing to display.
  it("names only dictionary entries with curated glosses", () => {
    for (const [word, keys] of ENGLISH_FUNCTION_WORDS) {
      for (const key of keys) {
        const row = glossed.get(key) as { n: number };
        assert.ok(row.n > 0, `${word} → ${key} has no curated definitions`);
      }
    }
  });

  // Checks that that maps to its Latin entries and that phrases and ordinary words are not function words.
  // This is the lookup a student reported returning nothing.
  it("maps that to the demonstratives, the relative and the conjunctions", () => {
    assert.deepEqual(englishFunctionWordKeys("That"), ["ille", "is", "iste", "qui1", "ut", "quod1"]);
    assert.equal(englishFunctionWordKeys("that one"), null);
    assert.equal(englishFunctionWordKeys("girl"), null);
  });
});

describe("scoreEnglishDefinition", () => {
  // Checks that an exact rank-1 gloss scores in the exact tier, ahead of a word buried in a lower-ranked definition.
  // A word whose main meaning is walk must come before one that only mentions walking in passing.
  it("prefers exact rank-1 gloss over a lower-ranked mention", () => {
    const exact = scoreEnglishDefinition("walk", ["walk"], 1, "walk");
    const lower = scoreEnglishDefinition("walk", ["walk"], 3, "the worst rogue that walks on two legs");
    assert.ok(exact);
    assert.ok(lower);
    assert.equal(exact.tier, GLOSS_TIER_EXACT);
    assert.ok(lower.tier > exact.tier);
  });

  // Checks that a definition that starts with the query before a comma scores in the leading tier.
  // The first sense in a definition is the main one, so it should rank just after an exact match.
  it("treats a leading sense before a comma as tier leading", () => {
    const score = scoreEnglishDefinition("walk", ["walk"], 1, "walk, to travel");
    assert.ok(score);
    assert.equal(score.tier, GLOSS_TIER_LEADING);
  });

  // Checks that a rank-2 gloss tied with rank 1 (imperium: command, empire) ranks with rank 1's word matches: ahead of a
  // mention there, after a rank-1 gloss part that is the word ("kingdom, empire"); and that lower down a gloss that is
  // the word beats one that only mentions it.
  // A sense tied for first must not lose to any rank-1 gloss that merely contains the word.
  it("ranks a rank-2 gloss tied with rank 1 with rank 1's word matches, and a whole gloss ahead of a mention", () => {
    const tied = scoreEnglishDefinition("empire", ["empire"], 2, "empire", true);
    const first = scoreEnglishDefinition("empire", ["empire"], 1, "empire");
    const paired = scoreEnglishDefinition("empire", ["empire"], 1, "kingdom, empire");
    const rankOneMention = scoreEnglishDefinition("empire", ["empire"], 1, "an emperor's empire");
    assert.ok(tied && first && paired && rankOneMention);
    assert.equal(tied.tier, GLOSS_TIER_BOUNDARY_RANK1);
    assert.ok(compareGlossScores(first, tied) < 0);
    assert.ok(compareGlossScores(paired, tied) < 0);
    assert.ok(compareGlossScores(tied, rankOneMention) < 0);
    assert.equal(scoreEnglishDefinition("empire", ["empire"], 4, "empire", true)?.tier, GLOSS_TIER_BOUNDARY_LOWER);
    assert.equal(scoreEnglishDefinition("empire", ["empire"], 2, "empire")?.tier, GLOSS_TIER_BOUNDARY_LOWER);
    const whole = scoreEnglishDefinition("empire", ["empire"], 3, "empire", false);
    const mention = scoreEnglishDefinition("empire", ["empire"], 2, "the seat of the empire", false);
    assert.ok(whole && mention);
    assert.ok(compareGlossScores(whole, mention) < 0);
  });

  // Checks that a match inside another word is only scored in the substring tier when no whole-word match exists.
  // Substring matches are a last resort and must not outrank real word matches.
  it("falls back to substring only when no boundary match exists", () => {
    const score = scoreEnglishDefinition("zzz", ["zzz"], 2, "something zzzish");
    assert.ok(score);
    assert.equal(score.tier, GLOSS_TIER_SUBSTRING);
  });
});

describe("searchEnglishGlosses", () => {
  // Checks that a sense tied for first but listed at rank 2 leads the English search for it.
  // civitas lists citizenship first and state second; before, a search for state did not show it in the top 15.
  it("finds a sense tied for first as readily as rank 1", () => {
    assert.ok(secondGlossTiedWithFirst("imperium"));
    assert.ok(!secondGlossTiedWithFirst("domus"));
    const first = (query: string) => searchEnglishGlosses(query).matches[0]?.key;
    assert.equal(first("state"), "civitas");
    assert.equal(first("empire"), "imperium");
    assert.equal(first("heaven"), "caelum2");
    assert.equal(first("many"), "multus");
  });

  // Checks that a stopword search reports stopword true with no matches.
  // The UI uses this flag to explain why a word like the gives no results.
  it("returns stopword results without matches", () => {
    const result = searchEnglishGlosses("the");
    assert.equal(result.stopword, true);
    assert.deepEqual(result.matches, []);
  });

  // Checks that that maps to its curated Latin entries in order, as the best tier.
  // A gloss search for that would match thousands of definitions, so the curated list is the answer.
  it("finds ille and qui for that", () => {
    const result = searchEnglishGlosses("that");
    assert.equal(result.stopword, false);
    assert.equal(result.bestTier, GLOSS_TIER_EXACT);
    assert.deepEqual(
      result.matches.map((match) => match.key),
      ["ille", "is", "iste", "qui1", "ut", "quod1"],
    );
  });

  // Checks that the entry the Latin context sentence uses comes first, matched through an inflected form (quae, istud).
  // In the tutor, the word in the sentence the student is translating is the one they need.
  it("puts the function word the Latin context uses first", () => {
    const relative = searchEnglishGlosses("that", { contextLatin: "Puella quae cantat laeta est." });
    assert.equal(relative.matches[0]?.key, "qui1");
    const demonstrative = searchEnglishGlosses("that", { contextLatin: "Istud templum magnum est." });
    assert.equal(demonstrative.matches[0]?.key, "iste");
  });

  // Checks that puella ranks ahead of the long diminutive adulescentula for girl.
  // Students want the common word first, not a rare form that also means girl.
  it("orders girl ahead of long diminutives", () => {
    const keys = searchEnglishGlosses("girl").matches.map((match) => match.key);
    const puella = keys.indexOf("puella");
    const adulescentula = keys.indexOf("adulescentula");
    assert.ok(puella >= 0);
    assert.ok(adulescentula >= 0);
    assert.ok(puella < adulescentula);
  });

  // Checks that noun matches carry their gender (puella is F).
  // Learners need the gender to use a noun correctly, and the result list shows it.
  it("includes gender on noun matches", () => {
    const puella = searchEnglishGlosses("girl").matches.find((match) => match.key === "puella");
    assert.ok(puella);
    assert.equal(puella.gender, "F");
  });

  // Checks that searching walks finds both ambulo and gradior.
  // This confirms stemming works end to end in the search, not just in the variant list.
  it("finds walk verbs from walks", () => {
    const keys = searchEnglishGlosses("walks").matches.map((match) => match.key);
    assert.ok(keys.includes("ambulo"));
    assert.ok(keys.includes("gradior"));
  });

  // Checks that when a Latin sentence is given as context, the lemma that appears in it (puella) ranks first.
  // When a student looks up a word from a sentence, the Latin word actually used there is the best answer.
  it("boosts lemmas present in Latin context", () => {
    const plain = searchEnglishGlosses("girl").matches.map((match) => match.key);
    const withContext = searchEnglishGlosses("girl", {
      contextLatin: "Puella rosam in horto legit.",
    }).matches.map((match) => match.key);
    assert.equal(withContext[0], "puella");
    assert.ok(plain.indexOf("puella") >= 0);
  });

  // Checks that eat finds edo and vescor, ranks edo ahead of the compound ambedo, and reports the exact tier as the best.
  // Compounds and words that merely contain eat must not crowd out the basic verbs.
  it("finds eat verbs ahead of substring noise", () => {
    const keys = searchEnglishGlosses("eat").matches.map((match) => match.key);
    assert.ok(keys.includes("edo1"));
    assert.ok(keys.includes("vescor"));
    assert.ok(keys.indexOf("edo1") < keys.indexOf("ambedo"));
    assert.equal(searchEnglishGlosses("eat").bestTier, GLOSS_TIER_EXACT);
  });

  // Checks that rooster and cock both find gallus first, from its curated gloss "rooster, cock".
  // Learners today say rooster; before db-fix 0053 the gloss said only cock and rooster found nothing curated.
  it("finds gallus for rooster and cock", () => {
    for (const query of ["rooster", "cock"]) {
      assert.equal(searchEnglishGlosses(query).matches[0]?.key, "gallus1", query);
    }
  });

  // Checks that everyday English finds the vocabulary-ladder word it belongs to (house finds domus, work finds laboro).
  // Before db-fix 0054 their curated glosses left these words out, and most of them found nothing curated or something obscure.
  it("finds ladder words by the common English that db-fix 0054 added", () => {
    const first: Record<string, string> = {
      donkey: "asinus",
      house: "domus",
      family: "familia",
      monkey: "simia",
      port: "portus",
      lady: "domina",
      chicken: "gallina1",
      cart: "plaustrum",
      capture: "capio1",
      defeat: "vinco",
      cry: "fleo",
    };
    for (const [query, key] of Object.entries(first)) {
      assert.equal(searchEnglishGlosses(query).matches[0]?.key, key, query);
    }
    // Where an older single-word gloss rightly comes first (stay: mansio, commoror), the ladder word is still near the top.
    const nearTop: Record<string, string> = {
      student: "discipulus",
      wood: "silva",
      stomach: "venter",
      illness: "morbus",
      grave: "sepulcrum",
      marriage: "nuptiae",
      work: "laboro",
      put: "pono",
      stay: "maneo",
      bring: "fero",
      keep: "servo",
      want: "cupio",
      live: "habito",
      reply: "respondeo",
      tell: "dico2",
      listen: "audio",
      leave: "discedo",
      command: "jubeo",
    };
    for (const [query, key] of Object.entries(nearTop)) {
      const keys = searchEnglishGlosses(query)
        .matches.slice(0, 4)
        .map((match) => match.key);
      assert.ok(keys.includes(key), `${query}: ${keys.join(", ")}`);
    }
  });
});
describe("preposition filter on function words labelled adv.prep.", () => {
  // Checks that above and over find supra and super when the search is filtered to prepositions.
  // These words are labelled adv.prep. in the dictionary and would vanish from a preposition filter if only the first label counted.
  it("finds supra and super for above/over when filtering to prepositions", () => {
    for (const query of ["above", "over"]) {
      const keys = searchEnglishGlosses(query, { partsOfSpeech: new Set(["preposition"]) }).matches.map((m) => m.key);
      assert.ok(keys.includes("supra"), `${query}: supra`);
      assert.ok(keys.includes("super2"), `${query}: super2`);
    }
  });
});

describe("Lewis & Short senses as a last resort", () => {
  const keys = (query: string, mode: "dictionary" | "english" = "english") =>
    searchForms(query, { mode }).matches.map((match) => match.key);

  // Checks that wield finds tracto (and torqueo, utor) from their Lewis & Short senses, after every curated match.
  // The translator renders "wields a sword" as gladium tractat, and tracto's curated glosses ("handle", "manage") never say wield.
  it("finds tracto for wield after the curated matches", () => {
    for (const mode of ["english", "dictionary"] as const) {
      const found = keys("wield", mode);
      assert.deepEqual(found.slice(0, 4), ["gesto", "quatio", "habeo", "inhabilis"], mode);
      for (const key of ["tracto", "torqueo", "utor"]) assert.ok(found.includes(key), `${mode}: ${key}`);
    }
  });

  // Checks that harbor (American spelling) finds portus, which the curated glosses list only as harbour.
  // Before the Lewis & Short tier this search came back empty.
  it("finds portus for harbor", () => {
    assert.ok(keys("harbor").includes("portus"));
  });

  // Checks that the tier only fills the list: a search with 25 curated matches (love) is unchanged by it.
  // Curated glosses are reviewed for learners, so Lewis & Short must never push one of them out.
  it("does not run when the curated glosses fill the list", () => {
    const withLexicon = searchEnglishGlosses("love").matches.map((match) => match.key);
    const without = searchEnglishGlosses("love", { lexicon: false }).matches.map((match) => match.key);
    assert.deepEqual(withLexicon, without);
  });

  // Checks that a query that is a Latin word (amo, cave) does not search the senses, which quote Latin.
  // Otherwise amo would find amasco through the etymology "[amo], to begin to love".
  it("skips a query that is a Latin form", () => {
    assert.ok(!keys("amo").includes("amasco"));
    assert.ok(!keys("amo", "dictionary").includes("amasco"));
  });

  // Checks that an English word spelled like a form of a Latin name (Scythes, a Scythian; Zone, a town) still searches the senses.
  // The name counted as "a Latin word", so scythe listed Scythes and falcatus but never falcifer, "holding a scythe".
  it("still runs for a query that is only the form of a name", () => {
    for (const mode of ["english", "dictionary"] as const) {
      assert.ok(keys("scythe", mode).includes("falcifer"), mode);
    }
    assert.ok(keys("zone").includes("zona"));
  });

  // Checks that scythe leads with falx, whose curated gloss was only "sickle" (db-fix 0078), and that sickle still does.
  it("finds falx for scythe and for sickle", () => {
    assert.equal(keys("scythe")[0], "falx");
    assert.equal(keys("sickle")[0], "falx");
    assert.equal(keys("scythe", "dictionary")[0], "falx");
  });

  // Checks that both entries spelled Aegyptus show a definition (db-fix 0079), and that "Egypt" still finds the country first.
  // The king showed only "-", so nothing told him apart from the country.
  it("tells the country Aegyptus from the king", () => {
    const glosses = searchForms("aegyptus").matches.map((match) => [match.key, match.gloss]);
    assert.deepEqual(glosses, [
      ["Aegyptus1", "Egypt"],
      ["Aegyptus2", "a mythical king of Egypt"],
    ]);
    for (const mode of ["english", "dictionary"] as const) {
      assert.equal(keys("Egypt", mode)[0], "Aegyptus1", mode);
    }
  });

  // Checks that the three entries spelled Phoenix each show their own definition (db-fix 0081), and that English still finds the bird.
  // The Phoenician and the hero showed only "-", so they looked like one word listed twice.
  it("tells the three Phoenix entries apart", () => {
    const glosses = searchForms("phoenix").matches.map((match) => [match.key, match.gloss]);
    assert.deepEqual(glosses, [
      ["Phoenix1", "a Phoenician"],
      ["Phoenix2", "companion of Achilles at Troy"],
      ["phoenix3", "phoenix (mythical bird)"],
    ]);
    assert.equal(keys("phoenix", "english")[0], "phoenix3");
  });

  // Checks that an entry spelled like a word with a definition has one too (db-fix 0082), unless search labels it as a
  // cross-reference or a false reading.
  // Search listed about 580 of them with only "-" (Phoenix, Lepidus, the river Tigris), so they looked like duplicates.
  it("leaves no namesake without a definition of its own", () => {
    const leftOut = ["AC1", "No2", "ai2", "compes2", "fidus2", "manus2", "merces2", "occido3", "partus3", "propudium2"];
    const rows = dictionaryDb
      .prepare(
        `SELECT e.entry_key AS key, d.definition AS gloss, r.relation AS relation
         FROM entries e
         LEFT JOIN curated_definitions d ON d.entry_key = e.entry_key AND d.rank = 1
         LEFT JOIN entry_references r ON r.entry_key = e.entry_key`,
      )
      .all() as { key: string; gloss: string | null; relation: string | null }[];
    const groups = new Map<string, typeof rows>();
    for (const row of rows) {
      const lemma = row.key.replace(/\d+$/, "").toLowerCase();
      groups.set(lemma, [...(groups.get(lemma) ?? []), row]);
    }
    const blank = [...groups.values()]
      .filter((group) => group.some((row) => row.gloss))
      .flatMap((group) => group.filter((row) => !row.gloss && !row.relation).map((row) => row.key));
    assert.deepEqual(blank.sort(), leftOut);

    const glosses = searchForms("tigris").matches.map((match) => [match.key, match.gloss]);
    assert.deepEqual(glosses.slice(0, 2), [
      ["tigris1", "tiger, the tiger"],
      ["Tigris2", "the river Tigris"],
    ]);

    // The rare namesake does not come before the usual word.
    assert.equal(searchForms("mercis").matches[0]?.key, "merx");
    for (const [query, usual] of [
      ["measure", "modus"],
      ["daylight", "dies"],
      ["harbor", "portus"],
      ["hoarse", "raucus"],
    ] as const) {
      assert.equal(searchEnglishGlosses(query).matches[0]?.key, usual, query);
    }
  });

  // Checks that a word searched by its own headword comes before entries whose gloss only mentions it.
  // Ties went to the alphabet, so Hercules came after Carthago2 (daughter of a Hercules).
  it("puts the headword before an entry whose gloss mentions it", () => {
    for (const [query, key] of [
      ["hercules", "Hercules"],
      ["romulus", "Romulus1"],
      ["remus", "remus1"],
      ["libya", "Libya"],
      ["phalanx", "phalanx"],
      ["senator", "senator"],
    ] as const) {
      assert.equal(searchForms(query).matches[0]?.key, key, query);
    }
  });

  // Checks that in dictionary mode an English word spelled like a Latin name lists what it means first and the name last.
  // Dictionary mode put Scythes above falx, and for zone, cotton and lips showed little but an obscure name.
  it("lists the name after the words an English query means", () => {
    const expected = {
      scythe: ["falx", "Scythes"],
      cotton: ["bombyx", "Cotton"],
      lips: ["labia", "Lips"],
      gates: ["porta", "Gates"],
    };
    for (const [query, [first, last]] of Object.entries(expected)) {
      const found = keys(query, "dictionary");
      assert.equal(found[0], first, query);
      assert.equal(found.at(-1), last, query);
    }
    const zone = keys("zone", "dictionary");
    assert.ok(zone.includes("zona") && zone.at(-1) === "Zone");
  });

  // Checks that a name stays first when the definitions only mention it or quote it once in Latin.
  // Venus, chaos, isthmus and triarius are the Latin words themselves, so the reader wants that entry.
  it("keeps a Latin name first", () => {
    for (const name of ["Venus", "Roma", "Mars", "Chaos", "Isthmus", "Bacchus", "Cilicia", "Triarius"]) {
      const found = keys(name.toLowerCase(), "dictionary");
      assert.equal(found[0]?.replace(/\d+$/, ""), name);
    }
  });

  // Checks that a compound is found whether it is typed with a space or a hyphen.
  // Lewis & Short writes "pruning-hook" under falx, so pruning hook came back empty; curated glosses hyphenate too (son-in-law).
  it("finds a compound typed with a space or a hyphen", () => {
    for (const mode of ["english", "dictionary"] as const) {
      for (const query of ["pruning hook", "pruning-hook"])
        assert.ok(keys(query, mode).includes("falx"), `${mode}: ${query}`);
    }
    assert.equal(keys("son in law")[0], keys("son-in-law")[0]);
    assert.ok(keys("son in law").includes("gener"));
  });

  // Checks that a phrase found only inside names' senses lists no names: put to death lists the verbs, not everyone Lewis & Short says was executed.
  it("leaves out names whose sense only mentions the phrase", () => {
    const found = keys("put to death");
    assert.ok(found.includes("neco"));
    assert.ok(
      found.every((key) => !/^[A-Z]/.test(key)),
      found.join(", "),
    );
  });

  // Checks that an English name finds the Latin names whose sense opens with it, the nearest spelling first, in either case.
  // Lewis & Short glosses Proserpina, Persephone and Libera as "Proserpine", and the search used to come back empty.
  it("finds a name by its English form", () => {
    for (const mode of ["english", "dictionary"] as const) {
      for (const query of ["Proserpine", "proserpine"]) {
        assert.deepEqual(keys(query, mode), ["Proserpina", "Persephone", "Libera"], `${mode}: ${query}`);
      }
    }
    assert.ok(keys("Rhine").includes("Rhenus"));
  });

  // Checks that a name spelled like its Latin headword leads, even when the curated glosses fill the list: Rome finds Roma first, then urbs, arx and the rest.
  // So many curated glosses mention Rome that the Lewis & Short tier never ran, and the city itself was missing.
  it("puts the entry a name is spelled like first", () => {
    for (const mode of ["english", "dictionary"] as const) {
      for (const query of ["Rome", "rome"]) {
        const found = keys(query, mode);
        assert.equal(found[0], "Roma", `${mode}: ${query}`);
        assert.equal(found.length, 25, `${mode}: ${query}`);
        for (const key of ["urbs", "arx"]) assert.ok(found.includes(key), `${mode}: ${query} ${key}`);
      }
    }
    assert.equal(keys("Tiber")[0], "Tiberis");
    assert.equal(keys("Syracuse")[0], "Syracusae");
    assert.deepEqual(keys("Mercury").slice(0, 6), ["Mercurius", "lyra", "alipes", "talaris", "caduceum", "plantaris"]);
    assert.ok(keys("Mercury").includes("Arcas"));
  });

  // Checks which English names a sense opens with: the first phrase past an article, or the name after a kind word with "in …" or "(…)" cut off.
  // Otherwise Jupiter would list his children, nymph every nymph, and poet every sense that opens "Poet.".
  it("reads the names a sense opens with", () => {
    assert.deepEqual(senseNames("Proserpine, daughter of Ceres and Jupiter"), [{ name: "proserpine", kind: false }]);
    assert.deepEqual(senseNames("The Rhine, the river which divided Gaul from Germany"), [
      { name: "rhine", kind: false },
    ]);
    assert.deepEqual(senseNames("The city of Rome, founded in the second year"), [{ name: "rome", kind: true }]);
    assert.deepEqual(senseNames("The river Tiber, now Tevere"), [{ name: "tiber", kind: true }]);
    assert.deepEqual(senseNames("The city of Syracuse in Sicily"), [{ name: "syracuse", kind: true }]);
    assert.deepEqual(senseNames("Mount Etna"), [
      { name: "mount etna", kind: false },
      { name: "etna", kind: true },
    ]);
    assert.deepEqual(senseNames("A nymph, daughter of Jupiter and Neoera"), []);
    assert.deepEqual(senseNames("Son of Priam and Hecuba"), [{ name: "son of priam and hecuba", kind: false }]);
    assert.deepEqual(senseNames("Poet., opp. to Trojan"), []);
    assert.deepEqual(senseNames("A town of Thessaly"), [{ name: "thessaly", kind: true }]);
  });

  // Checks the scoring: spelled like the headword leads (Proserpina), otherwise it fills the list last (Persephone, Libera); after a kind word it must be spelled like the headword.
  // "town of Thessaly" (Thetidium) is a town inside Thessaly, not Thessaly.
  it("scores a name by how its headword is spelled", () => {
    const leads = scoreNameSense("proserpine", false, "Proserpina", 0);
    const fills = scoreNameSense("proserpine", false, "Persephone", 0);
    assert.equal(leads?.tier, GLOSS_TIER_LEADING);
    assert.equal(fills?.tier, GLOSS_TIER_LEXICON);
    assert.equal(scoreNameSense("rome", true, "Roma", 0)?.tier, GLOSS_TIER_LEADING);
    assert.equal(scoreNameSense("thessaly", true, "Thetidium", 0), null);
    const named = scoreNameSense("tiber", false, "Tiberis", 0);
    const kind = scoreNameSense("tiber", true, "Tiberis", 0);
    assert.ok(named && kind && named.definitionRank < kind.definitionRank);
  });

  // Checks the tier's scoring: whole words only, case kept after the first letter, and a sense that opens with the word first.
  // "Cat." is Lewis & Short's abbreviation for Catullus, and CAVE CANEM is Latin, not the English cave.
  it("scores whole words with case kept after the first letter", () => {
    const opens = scoreLexiconSense(["sword"], "A sword, brand.", 0, true);
    const mentions = scoreLexiconSense(["sword"], "In late Lat., a sword", 0, true);
    assert.equal(opens?.tier, GLOSS_TIER_LEXICON);
    assert.ok(opens && mentions && opens.definitionRank < mentions.definitionRank);
    assert.ok(scoreLexiconSense(["wield"], "To touch, take in hand, handle, manage, wield; to exercise", 0, true));
    assert.equal(scoreLexiconSense(["cat"], "A kind of plant, Cat. 4, 5", 0, true), null);
    assert.equal(scoreLexiconSense(["cave"], "CAVE CANEM, beware of the dog", 2, true), null);
    assert.equal(scoreLexiconSense(["wield"], "Unwieldy", 0, true), null);
  });
});
