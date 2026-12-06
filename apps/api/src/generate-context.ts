import { isRecognizedLatinForm } from "./dictionary/form-recognizer.ts";
import { tokenize } from "./lexicon.ts";
import type { Difficulty, GenerateInput } from "./magister.ts";
import { PASSAGE_GENERATE_CONTEXT } from "./passage.ts";

type GeneratedSentence = {
  id: string;
  sourceLanguage: "en" | "la";
  sourceText: string;
  referenceTranslation: string;
};

export const GENERATE_DICTIONARY_CONTEXT =
  "Latin in every referenceTranslation (English source) or sourceText (Latin source) must use only Lewis & Short vocabulary from this app's dictionary. Every Latin word must appear as an attested inflected form of a dictionary headword (correct case, number, gender, person, tense, and mood). Do not invent words, stems, or endings that are not in the dictionary - no made-up Neo-Latin or modern calques like beginner apps sometimes use. Lewis & Short headwords that happen to be medieval or later Latin are fine when they are in the file; still prefer common classical textbook vocabulary (Wheelock / Cambridge / Ecce Romani range) over rare or modern-sounding lemmas when either works. When the student translates into Latin, the referenceTranslation must be fully grammatical Latin built from those attested forms.";

export const GENERATE_THEME_CONTEXT =
  "When theme is set, treat it as a creative brief, not a caption. Build a concrete miniature scene with people, action, and place; add at least one vivid detail that fits the theme. If the theme is long or lists several ideas, weave them into one coherent moment instead of quoting the theme verbatim, echoing its wording, or reducing it to a bare keyword stub.";

export const GENERATE_VARIETY_CONTEXT =
  "When no theme is set, write an everyday classical vignette built on the scene named below. The scene was picked at random so that each request reads differently: use its setting and lead character, and choose the other people, verbs, and vocabulary to fit it. If the lead cannot work with the other constraints, keep the setting and choose a different lead.";

/** Each request is a fresh call with no memory of earlier ones, so variety has to come from here. */
export const SCENE_SETTINGS = [
  "the forum on market day",
  "a house in the city",
  "a farm in the countryside",
  "a school",
  "a road outside the city",
  "the public baths",
  "a dinner party",
  "a harbor",
  "a ship at sea",
  "the circus during the races",
  "a temple",
  "a garden",
  "an army camp",
  "a forest",
  "a riverbank",
  "a shop in the city",
  "the city gate",
  "a mountain pasture",
  "an inn on the road",
  "a festival in town",
  "a vineyard at harvest time",
  "the senate house",
  "a library",
  "a bakery",
  "a blacksmith's workshop",
  "the theater during a play",
  "an olive grove",
  "a fishing boat",
  "a shrine by a spring",
  "a villa by the sea",
  "a sheepfold in winter",
  "a beach",
  "a cave in the hills",
  "a wedding feast",
  "a law court",
  "a bridge over the Tiber",
  "a barber's shop",
  "a village well",
  "a town during a storm",
  "a garden at night",
  "an aqueduct under repair",
  "a quarry",
  "a pottery workshop",
  "a weaver's loom in the atrium",
  "a kitchen before a feast",
  "a stable at dawn",
  "a market for horses",
  "a slave market",
  "a fish market",
  "a flower market",
  "a bookseller's stall",
  "a moneychanger's table",
  "a wine shop",
  "a tavern at night",
  "a crowded street",
  "a narrow alley",
  "an apartment block (insula)",
  "a rooftop at sunset",
  "the atrium of a rich house",
  "a bedroom at night",
  "a dining room (triclinium)",
  "a kitchen garden",
  "an orchard",
  "a wheat field at harvest",
  "a threshing floor",
  "a mill",
  "a beehive in the meadow",
  "a pigsty",
  "a henhouse",
  "a pond with ducks",
  "a marsh",
  "a lake",
  "a waterfall",
  "a meadow in spring",
  "a snowy mountain pass",
  "a desert road",
  "an island",
  "a lighthouse",
  "a shipwreck on the shore",
  "a pirate ship",
  "a merchant ship in a storm",
  "a river boat",
  "a ferry crossing",
  "a battlefield after the battle",
  "a siege of a town",
  "a fortress on the frontier",
  "a watchtower",
  "a soldiers' march through the forest",
  "a triumph through the city",
  "the amphitheater during the games",
  "a gladiator school",
  "a gymnasium",
  "a ball game in the Campus Martius",
  "a hunt in the woods",
  "a palace",
  "a royal court",
  "a prison",
  "an election in the forum",
  "a speech in the assembly",
  "a temple on the Capitol",
  "a sacrifice at an altar",
  "an oracle",
  "a funeral procession",
  "a tomb by the road",
  "a birthday celebration",
  "the Saturnalia",
  "a night of the full moon",
  "a sunrise over the sea",
  "a summer afternoon",
  "a cold winter evening by the fire",
  "a rainy morning",
  "a journey by carriage",
  "a letter arriving from far away",
  "a camp of travelers",
  "a shepherd's hut",
  "a hermit's cave",
  "a sculptor's workshop",
  "a painter's studio",
  "a doctor's house",
  "a school of rhetoric",
  "a poetry reading",
  "a music lesson",
  "a lost child found in the market",
  "a fire in the city",
  "an earthquake",
  "a flood on the river",
  "the walls of Troy",
  "Mount Olympus among the gods",
  "the underworld",
  "the cave of the Cyclops",
  "the labyrinth",
  "Athens",
  "Carthage",
  "Alexandria",
  "a village in Gaul",
  "the shores of Britain",
  "a Greek city by the sea",
  "a country estate near Rome",
  "a garden in Pompeii",
  "a street in Pompeii before the eruption",
] as const;

export const SCENE_LEADS = [
  "a farmer (agricola)",
  "a sailor (nauta)",
  "a poet (poeta)",
  "a girl (puella)",
  "a boy (puer)",
  "a mother (mater)",
  "a father (pater)",
  "a brother and sister (frater, soror)",
  "a soldier (miles)",
  "a merchant (mercator)",
  "a doctor (medicus)",
  "a teacher (magister)",
  "a queen (regina)",
  "a king (rex)",
  "a horse (equus)",
  "a wolf (lupus)",
  "a bird (avis)",
  "a shepherd (pastor)",
  "a cook (coquus)",
  "a dog (canis)",
  "a group of friends (amici)",
  "two sisters (sorores)",
  "we, the speakers (first person plural)",
  "you, the listener (second person singular)",
  "a fisherman (piscator)",
  "a baker (pistor)",
  "a senator (senator)",
  "a judge (iudex)",
  "a gladiator (gladiator)",
  "a charioteer (auriga)",
  "a priestess (sacerdos)",
  "an old man (senex)",
  "a guest (hospes)",
  "a messenger (nuntius)",
  "a guard (custos)",
  "a cat (feles)",
  "a bull (taurus)",
  "a cow (vacca)",
  "a goose (anser)",
  "a snake (serpens)",
  "a goddess (dea)",
  "a daughter (filia)",
  "a son (filius)",
  "a general (dux)",
  "a traveler (viator)",
  "a mule (mulus)",
  "a frog (rana)",
  "two brothers (fratres)",
  "a blacksmith (faber)",
  "a barber (tonsor)",
  "a nurse (nutrix)",
  "you and your friends (second person plural)",
  "I, the speaker (first person singular)",
  "a slave (servus)",
  "a maid (ancilla)",
  "a master (dominus)",
  "a mistress of the house (domina)",
  "a grandfather (avus)",
  "a grandmother (avia)",
  "an uncle (avunculus)",
  "a wife (uxor)",
  "a husband (maritus)",
  "a young man (iuvenis)",
  "an old woman (anus)",
  "a baby (infans)",
  "a friend (amicus)",
  "a girlfriend (amica)",
  "an enemy (inimicus)",
  "a citizen (civis)",
  "a stranger (peregrinus)",
  "an emperor (imperator)",
  "a consul (consul)",
  "a centurion (centurio)",
  "a sentry (vigil)",
  "an archer (sagittarius)",
  "a horseman (eques)",
  "a captive (captivus)",
  "a pirate (pirata)",
  "a thief (fur)",
  "a robber (latro)",
  "a hunter (venator)",
  "a gardener (hortulanus)",
  "a builder (structor)",
  "a painter (pictor)",
  "a sculptor (sculptor)",
  "a singer (cantor)",
  "a dancer (saltatrix)",
  "an actor (histrio)",
  "a writer (scriptor)",
  "a philosopher (philosophus)",
  "an orator (orator)",
  "a lawyer (advocatus)",
  "a student (discipulus)",
  "a schoolgirl (discipula)",
  "a priest (sacerdos)",
  "a prophet (vates)",
  "a seer (augur)",
  "a witch (saga)",
  "a god (deus)",
  "Jupiter (Iuppiter)",
  "Juno (Iuno)",
  "Mercury (Mercurius)",
  "Venus (Venus)",
  "Mars (Mars)",
  "Minerva (Minerva)",
  "Neptune (Neptunus)",
  "Diana (Diana)",
  "Apollo (Apollo)",
  "a nymph (nympha)",
  "a giant (gigas)",
  "a monster (monstrum)",
  "a hero (heros)",
  "a ghost (umbra)",
  "a lion (leo)",
  "a bear (ursus)",
  "a fox (vulpes)",
  "a deer (cervus)",
  "a boar (aper)",
  "a hare (lepus)",
  "a mouse (mus)",
  "a donkey (asinus)",
  "a goat (capra)",
  "a sheep (ovis)",
  "a lamb (agnus)",
  "a pig (porcus)",
  "a hen (gallina)",
  "a rooster (gallus)",
  "an eagle (aquila)",
  "a crow (corvus)",
  "a dove (columba)",
  "an owl (bubo)",
  "a bee (apis)",
  "an ant (formica)",
  "a fish (piscis)",
  "a dolphin (delphinus)",
  "an elephant (elephantus)",
  "a monkey (simia)",
  "a tree (arbor)",
  "the wind (ventus)",
  "a river (flumen)",
  "the sea (mare)",
  "the moon (luna)",
  "the sun (sol)",
  "a ship (navis)",
  "the crowd (turba)",
  "the army (exercitus)",
  "the people (populus)",
  "a family (familia)",
  "three friends (tres amici)",
  "the twins (gemini)",
  "the neighbors (vicini)",
] as const;

export function pickScene(random: () => number = Math.random): string {
  const setting = SCENE_SETTINGS[Math.floor(random() * SCENE_SETTINGS.length)];
  const lead = SCENE_LEADS[Math.floor(random() * SCENE_LEADS.length)];
  return `${lead} at ${setting}`;
}

/**
 * Beginner/elementary drafts drift to the same few nominatives. Describe a wide mix instead of
 * naming the overused nouns, which would only prime the model toward (or against) them.
 */
export const GENERATE_SUBJECT_VARIETY_CONTEXT =
  "Beginner and elementary items: spread subjects across declensions and kinds - family and trades (mater, pater, frater, soror, avus, uxor, mercator, miles, medicus, magister, coquus, pistor, faber, venator, pictor), gods and heroes (deus, dea, nympha, heros), animals (canis, equus, lupus, avis, ovis, leo, ursus, vulpes, aquila, apis, delphinus), things and nature (ventus, navis, sol, luna, aqua, arbor, flumen, mare, stella, silva, mons), groups (turba, exercitus, populus, familia), plural subjects, and first- or second-person subjects implied only by the verb ending (Ambulamus, Videsne). Vary the verb and the object as well, so no two items share the same subject-verb-object frame.";

/**
 * Multi-sentence beginner/elementary drafts used to read as loosely related one-liners, because
 * subject variety pulled against the passage rule. Pick the cast with variety, then hold it.
 */
export const GENERATE_BEGINNER_PASSAGE_CONTEXT =
  "Beginner passage: use subject variety only to choose this passage's cast, not to change subjects from sentence to sentence. Write it like the opening reading of a first-year textbook chapter. The first sentence introduces one or two characters and a place (Marcus in villa habitat.). Each item is one sentence: never put two sentences in one sourceText. Every later sentence is about those same characters: repeat their name or noun, or let the verb ending carry the subject, and add one small new fact or action that follows from the sentence before. A new person or thing may enter only through its relation to the cast (Marcus canem habet. Canis est magnus.). Link sentences with simple words (et, sed, quoque, tum, deinde, nunc, ibi, saepe, hodie). No sentence should make sense dropped into a different story.";

/**
 * Elementary passages used to share the beginner template above, so the two levels read alike.
 * Same one-cast rule, but the story moves through time with the tenses elementary adds.
 */
export const GENERATE_ELEMENTARY_PASSAGE_CONTEXT =
  "Elementary passage: use subject variety only to choose this passage's cast, not to change subjects from sentence to sentence. Keep one or two characters and one setting for the whole passage, like a reading a few chapters into a first-year textbook. Do not open with a bare introduction such as 'Marcus est puer'; the first sentence already shows the cast doing something. Let the story move through time: what used to happen or was happening (imperfect), what happens now (present), and what will happen (future). Each sentence adds an action or fact that follows from the one before, linked with words such as tum, deinde, postea, cotidie, cras, sed, et, or -que. Example: Marcus et Iulia in villa avi habitabant. Cotidie in hortum ambulabant et flores carpebant. Cras cum patre ad urbem ibunt.";

/** Intermediate and advanced passages: clauses, not sentence-initial connectives, carry the story. */
export const GENERATE_UPPER_PASSAGE_CONTEXT =
  "Intermediate and advanced passage: one short narrative with the same characters and setting throughout, where subordinate clauses and participles carry the links between events (when, after, because, so that, what someone saw or heard) instead of a string of simple sentences joined by tum or deinde.";

/**
 * What each level must contain. The rules only described intermediate and advanced in one vague
 * line each, so the model wrote beginner-style sentences at every level. Each spec gives a length,
 * the constructions to use, and what separates it from the level below. Sent per request, after
 * the cached system prompt.
 */
export const GENERATE_LEVEL_CONTEXT: Record<Difficulty, string> = {
  beginner:
    "Difficulty beginner: one short clause per sentence, about 3 to 6 Latin words. Present indicative only, in any person and number; nominative, accusative, and ablative after in or cum; est or sunt with a noun or adjective; simple agreeing adjectives. No other tenses, no subordinate clauses, no infinitive or participle constructions.",
  elementary:
    "Difficulty elementary: about 5 to 9 Latin words per sentence, main clauses only (two main clauses joined by et, sed, or -que are fine). Present, imperfect, and future indicative; the prepositions in, ad, cum, ab, ex, and de; genitive of possession; dative indirect object. What sets it above beginner: every sentence has at least one of an imperfect or future verb, a genitive or dative, a preposition other than in or cum, or two joined clauses, and a passage uses at least one tense besides the present. No subordinate clauses (quod, cum, ubi, postquam, qui), no infinitive constructions, no participle phrases. Example: Mercator pueris fabulam de navibus narrabat.",
  intermediate:
    "Difficulty intermediate: about 8 to 14 Latin words per sentence, second-year textbook level. Every sentence has at least one subordinate or infinitive construction: a relative clause (qui, quae, quod), a temporal or causal clause with ubi, postquam, quod, or quia, cum with the subjunctive, indirect statement (accusative and infinitive), a purpose clause with ut or ne, an ablative absolute, or a participle phrase. Use the perfect and pluperfect as well as the present and imperfect, and the passive voice where it fits. What sets it above elementary: no sentence is a bare main clause, and a passage uses at least two different constructions. When the student sees English, write English whose Latin rendering needs these constructions. Name each construction in hints. Example: Postquam mercator ad portum venit, nautas qui naves parabant salutavit.",
  advanced:
    "Difficulty advanced: about 12 to 25 Latin words per sentence in the periodic style of Caesar, Cicero, or Livy: subordinate clauses and participle phrases come before the main verb, which usually ends the sentence. Every sentence combines at least two of cum with the subjunctive, ablative absolute, indirect statement or indirect question, purpose or result clause, gerund or gerundive (including the gerundive of obligation), participle phrases, conditional sentences (including contrary to fact), and relative clauses of characteristic, with correct sequence of tenses. Wider classical vocabulary and idiom are welcome, still only dictionary forms. What sets it above intermediate: two or more constructions in every sentence and the subjunctive in most of them. When the student sees English, write English whose Latin rendering needs these constructions. Name each construction in hints. Example: Cum dux audivisset hostes castra movisse, ponte celeriter facto milites trans flumen duxit ut oppidum occuparent.",
};

/** English→Latin: mark invariant singular/plural nouns when number is not obvious from the English surface form. */
export const GENERATE_ENGLISH_NUMBER_MARKING_CONTEXT =
  'English→Latin items: some English nouns look the same in singular and plural (e.g. sheep, fish, deer, moose, trout, species). The student must know the Latin number. When number is not already obvious from English - verb agreement, a/an/the, numerals or quantifiers (one, two, many, several), or other clear syntax - mark the noun in sourceText with an asterisk and the number in parentheses immediately after it, before any punctuation at that word: sheep* (plural), fish* (singular). Example: a verbless phrase like "with sheep" for cum ovibus → "with sheep* (plural)". Do not add the marker when number is clear ("The sheep are grazing", "A fish swims", "two deer run"). The referenceTranslation must use the same number.';

export type LatinValidationIssue = {
  sentenceId: string;
  field: "sourceText" | "referenceTranslation";
  unknownTokens: string[];
};

/** Latin text the student must produce or read for this item. */
export function latinSurface(
  sentence: GeneratedSentence,
): { field: LatinValidationIssue["field"]; text: string } {
  if (sentence.sourceLanguage === "la") {
    return { field: "sourceText", text: sentence.sourceText };
  }
  return { field: "referenceTranslation", text: sentence.referenceTranslation };
}

/** A recognized form, or one with an enclitic particle (-que, -ne, -ve) on it. */
function isKnownLatinToken(token: string): boolean {
  if (isRecognizedLatinForm(token)) return true;
  for (const enclitic of ["que", "ne", "ve"]) {
    const stem = token.slice(0, -enclitic.length);
    if (token.endsWith(enclitic) && stem.length >= 2 && isRecognizedLatinForm(stem)) return true;
  }
  return false;
}

/**
 * Magister often leaves English in `sourceText` even when `sourceLanguage` is `la`.
 * Swap fields when the Latin side is clearly in the wrong slot so dictionary checks pass.
 */
export function rectifyBilingualFields(
  sourceText: string,
  referenceTranslation: string,
  expectedSource: "en" | "la",
): { sourceText: string; referenceTranslation: string } {
  if (!sourceText.trim() || !referenceTranslation.trim()) {
    return { sourceText, referenceTranslation };
  }
  const sourceUnknown = unknownLatinTokens(sourceText).length;
  const refUnknown = unknownLatinTokens(referenceTranslation).length;
  if (expectedSource === "la") {
    if (sourceUnknown > refUnknown && refUnknown === 0 && sourceUnknown > 0) {
      return { sourceText: referenceTranslation, referenceTranslation: sourceText };
    }
  } else if (sourceUnknown < refUnknown && sourceUnknown === 0 && refUnknown > 0) {
    return { sourceText: referenceTranslation, referenceTranslation: sourceText };
  }
  return { sourceText, referenceTranslation };
}

export function unknownLatinTokens(text: string): string[] {
  const seen = new Set<string>();
  const unknown: string[] = [];
  for (const token of tokenize(text)) {
    if (seen.has(token)) continue;
    seen.add(token);
    if (!isKnownLatinToken(token)) {
      unknown.push(token);
    }
  }
  return unknown;
}

export function validateGeneratedSentences(sentences: GeneratedSentence[]): LatinValidationIssue[] {
  const issues: LatinValidationIssue[] = [];
  for (const sentence of sentences) {
    const { field, text } = latinSurface(sentence);
    const unknownTokens = unknownLatinTokens(text);
    if (unknownTokens.length === 0) continue;
    issues.push({ sentenceId: sentence.id, field, unknownTokens });
  }
  return issues;
}

export function formatLatinValidationFeedback(issues: LatinValidationIssue[]): string {
  const parts = issues.map(
    (issue) =>
      `${issue.sentenceId} (${issue.field}): not in the Lewis & Short inflection tables - ${issue.unknownTokens.join(", ")}`,
  );
  return `Regenerate every sentence. Fix the Latin so each word is an attested dictionary form with correct endings. Problems: ${parts.join("; ")}.`;
}

/** User-facing theme from the generate form; echoed in the Magister `context` string. */
export function buildThemeGenerateContext(theme: string): string {
  const trimmed = theme.trim();
  if (!trimmed) return "";
  const label = trimmed.replace(/"/g, "'");
  return `The student requested the practice theme "${label}". Every item must clearly belong to that theme: use concrete, engaging details (people, places, actions, or objects tied to the theme), not generic sentences that could fit any topic. When count is greater than 1, the whole connected passage must express this theme throughout - same setting or narrative thread on-theme, not unrelated one-liners. On each sentence, set the optional theme field to a short label that reflects the request (you may refine wording slightly). Do not ignore the theme or substitute a different subject.`;
}

export type GenerateContextOptions = {
  validationFeedback?: string;
  /** Random scene for requests without a theme; defaults to a fresh pick. */
  scene?: string;
};

export function buildGenerateContext(input: GenerateInput, options?: GenerateContextOptions): string {
  const parts = [GENERATE_DICTIONARY_CONTEXT];
  parts.push(
    input.direction === "la-en"
      ? "Put Latin in sourceText (what the student sees) and English in referenceTranslation."
      : "Put English in sourceText (what the student sees) and Latin in referenceTranslation.",
  );
  if (input.direction === "en-la") {
    parts.push(GENERATE_ENGLISH_NUMBER_MARKING_CONTEXT);
  }
  parts.push(GENERATE_LEVEL_CONTEXT[input.difficulty] ?? GENERATE_LEVEL_CONTEXT.beginner);
  const count = input.count ?? 3;
  const early = input.difficulty === "beginner" || input.difficulty === "elementary";
  if (early) {
    parts.push(GENERATE_SUBJECT_VARIETY_CONTEXT);
  }
  if (count > 1) {
    parts.push(PASSAGE_GENERATE_CONTEXT);
    if (input.difficulty === "beginner") {
      parts.push(GENERATE_BEGINNER_PASSAGE_CONTEXT);
    } else if (input.difficulty === "elementary") {
      parts.push(GENERATE_ELEMENTARY_PASSAGE_CONTEXT);
    } else {
      parts.push(GENERATE_UPPER_PASSAGE_CONTEXT);
    }
  }
  if (input.theme?.trim()) {
    parts.push(GENERATE_THEME_CONTEXT);
    parts.push(buildThemeGenerateContext(input.theme));
  } else {
    parts.push(GENERATE_VARIETY_CONTEXT);
    parts.push(`Scene for this request: ${options?.scene?.trim() || pickScene()}.`);
  }
  if (input.vocabulary?.trim()) {
    parts.push(
      `When possible, include or build around these lemmas: ${input.vocabulary.trim()}. Still use only attested inflected forms from the dictionary.`,
    );
  }
  if (options?.validationFeedback?.trim()) {
    parts.push(options.validationFeedback.trim());
  }
  return parts.join(" ");
}
