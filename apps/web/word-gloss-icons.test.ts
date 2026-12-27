import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { svgSlugForWordKey } from "./src/word-gloss-icon-resolve.ts";

const SLUGS = new Set([
  "aquila",
  "dog",
  "gladius",
  "spatha",
  "long-sword",
  "scabbard",
  "legionary",
  "temple",
  "cathedral",
  "lightning-bolt",
  "roman-priest",
  "pantheon/apollo",
  "pantheon/juno",
  "pantheon/minerva",
  "pantheon/mercury",
]);

describe("svgSlugForWordKey", () => {
  // Checks that homograph keys (aquila1) are matched to their icon through the lemma, and plain keys match directly.
  // Dictionary keys often carry a homograph number, which must not stop the icon from showing.
  it("matches homograph keys via lemma to Latin basename", () => {
    assert.equal(svgSlugForWordKey("aquila1", SLUGS), "aquila");
    assert.equal(svgSlugForWordKey("gladius", SLUGS), "gladius");
  });

  // Checks that lemmas are mapped to icons named in English (canis to dog, fulmen to lightning-bolt).
  // Icon files use English names, so Latin words need a mapping to find them.
  it("maps lemmas to English SVG basenames", () => {
    assert.equal(svgSlugForWordKey("canis1", SLUGS), "dog");
    assert.equal(svgSlugForWordKey("fulmen", SLUGS), "lightning-bolt");
  });

  // Checks that each sword word gets its own sword, and that a plain "sword" stays a gladius.
  // The medieval long sword must never stand in for the Roman spatha.
  it("tells gladius, spatha, ensis and vagina apart", () => {
    assert.equal(svgSlugForWordKey("vagina", SLUGS, "sheath"), "scabbard");
    assert.equal(svgSlugForWordKey("gladius", SLUGS, "sword"), "gladius");
    assert.equal(svgSlugForWordKey("spatha", SLUGS, "broadsword"), "spatha");
    assert.equal(svgSlugForWordKey("ensis", SLUGS, "sword"), "long-sword");
    assert.equal(svgSlugForWordKey("machaera1", SLUGS, "sword"), "gladius");
  });

  // Checks that per-entry overrides win (aedes and templum to temple).
  // A Roman aedes is a temple, never the Florentine cathedral drawn for the English word "church".
  it("prefers per-entry overrides", () => {
    assert.equal(svgSlugForWordKey("aedes", SLUGS), "temple");
    assert.equal(svgSlugForWordKey("templum", SLUGS), "temple");
  });

  // Checks that a null override shows no icon, whatever the lemma or gloss would match.
  // The surname Aquila is not the eagle standard, and transeo ("cross") is not a crucifix.
  it("shows no icon where the map says null", () => {
    const slugs = new Set([...SLUGS, "cross", "crossed-swords"]);
    assert.equal(svgSlugForWordKey("Aquila2", slugs, "a Roman surname"), null);
    assert.equal(svgSlugForWordKey("transeo", slugs, "cross"), null);
    assert.equal(svgSlugForWordKey("transgredior", slugs, "cross over"), null);
  });

  // Checks that English words with two meanings do not bring in the wrong picture.
  // A door bolt is not a thunderbolt, a taper is not always a candle, and the Carthaginians are not a cart.
  it("does not match a gloss on an English namesake", () => {
    const slugs = new Set([...SLUGS, "door", "candle", "cart", "roman-priest", "pope"]);
    assert.equal(svgSlugForWordKey("sera", slugs, "bolt"), "door");
    assert.equal(svgSlugForWordKey("fastigo", slugs, "taper"), null);
    assert.equal(svgSlugForWordKey("Poeni", slugs, "the Carthaginians"), null);
    assert.equal(svgSlugForWordKey("pontifex", slugs, "pontiff"), "roman-priest");
  });

  // Checks that gods (Apollo, Juno, Minerva) find their pantheon icons without an entry in the map.
  // Pantheon icons are named after the gods, so they can be matched by name.
  it("resolves pantheon emblems without map rows", () => {
    assert.equal(svgSlugForWordKey("Apollo", SLUGS), "pantheon/apollo");
    assert.equal(svgSlugForWordKey("Juno", SLUGS), "pantheon/juno");
    assert.equal(svgSlugForWordKey("Minerva", SLUGS), "pantheon/minerva");
  });

  // Checks that sacerdos maps to the Roman priest icon.
  // The homograph number and the English gloss would not find this icon by themselves.
  it("maps sacerdos to the Roman priest icon", () => {
    assert.equal(svgSlugForWordKey("sacerdos1", SLUGS), "roman-priest");
  });

  // Checks that a Latin god name that differs from the icon file name (Mercurius to mercury) is mapped.
  // The Latin and English names of some gods differ.
  it("maps Latin deity keys that differ from pantheon file names", () => {
    assert.equal(svgSlugForWordKey("Mercurius", SLUGS), "pantheon/mercury");
  });

  // Checks that other names for a god reach the same icon (Mavors to Mars, Dis to Pluto), but Dis's namesakes do not.
  // Poets often use these names, and dis1 (dis, "rich") and dis3 (the prefix "apart") must not show Pluto's bident.
  it("maps other names of a god to the god's icon", () => {
    const slugs = new Set([...SLUGS, "pantheon/mars", "pantheon/pluto"]);
    assert.equal(svgSlugForWordKey("Mars", slugs), "pantheon/mars");
    assert.equal(svgSlugForWordKey("Mavors", slugs), "pantheon/mars");
    assert.equal(svgSlugForWordKey("Pluto", slugs), "pantheon/pluto");
    assert.equal(svgSlugForWordKey("Dis2", slugs), "pantheon/pluto");
    assert.equal(svgSlugForWordKey("dis1", slugs, "rich"), null);
    assert.equal(svgSlugForWordKey("dis3", slugs, null), null);
  });

  // Checks that only the right homograph gets an icon (malum2 apple, os2 bone, gallus1 rooster), while namesakes get none.
  // Showing an apple for malum (evil) or a bone for os (mouth) would be wrong and confusing.
  it("maps only the concrete homograph, not its namesakes", () => {
    const slugs = new Set([...SLUGS, "fire", "apple", "bone", "rooster"]);
    assert.equal(svgSlugForWordKey("flamma1", slugs, "flame"), "fire");
    assert.equal(svgSlugForWordKey("malum2", slugs, "apple"), "apple");
    assert.equal(svgSlugForWordKey("malum1", slugs, null), null);
    assert.equal(svgSlugForWordKey("os2", slugs, "bone"), "bone");
    assert.equal(svgSlugForWordKey("os1", slugs, "mouth"), null);
    assert.equal(svgSlugForWordKey("gallus1", slugs, "cock"), "rooster");
    assert.equal(svgSlugForWordKey("Gallus2", slugs, null), null);
  });

  // Checks that an abstract noun with an obvious emblem (pax to the Minerva icon) gets that icon.
  // A few abstract words have a clear visual link worth showing.
  it("maps abstract nouns with an obvious emblem", () => {
    assert.equal(svgSlugForWordKey("pax1", SLUGS, "peace"), "pantheon/minerva");
  });

  // Checks that theatre words map to the comedy and tragedy masks, and persona to a single mask.
  // These words share a symbol, and persona means mask.
  it("maps theatre words to the comedy and tragedy masks", () => {
    const slugs = new Set([...SLUGS, "theatre-masks", "mask"]);
    assert.equal(svgSlugForWordKey("theatrum", slugs, "theatre"), "theatre-masks");
    assert.equal(svgSlugForWordKey("tragoedia", slugs, "tragedy"), "theatre-masks");
    assert.equal(svgSlugForWordKey("persona", slugs, "mask"), "mask");
  });

  // Checks that os1 (mouth) maps to lips and os2 (bone) to bone.
  // Both entries are spelled os, so each must get its own icon.
  it("maps os1 (mouth) to lips without touching os2 (bone)", () => {
    const slugs = new Set([...SLUGS, "lips", "bone"]);
    assert.equal(svgSlugForWordKey("os1", slugs, "mouth"), "lips");
    assert.equal(svgSlugForWordKey("os2", slugs, "bone"), "bone");
  });

  // Checks that comb matches pecten but not words that contain comb, like combat.
  // Matching inside words would put a comb icon on battle words.
  it("does not match comb inside combat or combination", () => {
    const slugs = new Set([...SLUGS, "comb"]);
    assert.equal(svgSlugForWordKey("pecten", slugs, "comb"), "comb");
    assert.equal(svgSlugForWordKey("dimicatio", slugs, "combat"), null);
  });

  // Checks that the name Brutus gets the dagger icon but the adjective brutus (dull) gets none.
  // The icon fits the historical figure, not the ordinary adjective.
  it("gives Brutus the dagger but leaves the adjective brutus (dull) alone", () => {
    const slugs = new Set([...SLUGS, "dagger"]);
    assert.equal(svgSlugForWordKey("Brutus2", slugs, null), "dagger");
    assert.equal(svgSlugForWordKey("brutus1", slugs, "dull"), null);
  });

  // Checks that Greece and the Greeks get the Parthenon, as Egypt gets the pyramids, but the adjective Graecus gets none.
  // The icon stands for the place and its people; the adjective Aegyptius has no icon either.
  it("gives Greece and the Greeks the Parthenon", () => {
    const slugs = new Set([...SLUGS, "parthenon", "pyramid"]);
    for (const key of ["Graecia", "Graeci", "Graecus2", "Graii", "Hellas", "Parthenon"]) {
      assert.equal(svgSlugForWordKey(key, slugs, null), "parthenon", key);
    }
    assert.equal(svgSlugForWordKey("Graecus1", slugs, "Greek"), null);
    assert.equal(svgSlugForWordKey("Aegyptus1", slugs, "Egypt"), "pyramid");
  });

  // Checks that major cities and countries show their landmark, but namesakes spelled the same do not.
  // Creta is Crete and creta is chalk; Petra is a city and petra a rock; gallus is a rooster and Gallus a Gaul.
  it("gives major cities and countries their landmark, not their namesakes", () => {
    const slugs = new Set([
      ...SLUGS,
      ..."arena italy stonehenge pont-du-gard cothon labyrinth stone rooster petra-treasury altar trojan-horse volcano".split(
        " ",
      ),
    ]);
    const expected: [string, string | null, string | null][] = [
      ["Roma", "Rome", "arena"],
      ["Italia", "Italy", "italy"],
      ["Britanni", "the Britons", "stonehenge"],
      ["Gallia", "Gaul", "pont-du-gard"],
      ["Gallus2", null, "pont-du-gard"],
      ["gallus1", "rooster, cock", "rooster"],
      ["Gallus4", null, null],
      ["Carthago1", "Carthage", "cothon"],
      ["Carthago2", null, null],
      ["Creta1", "Crete", "labyrinth"],
      ["creta2", "chalk", null],
      ["Petra2", null, "petra-treasury"],
      ["petra1", "rock", "stone"],
      ["Petra3", null, null],
      ["Ilium1", null, "trojan-horse"],
      ["ilium2", null, null],
      ["Pergamum2", null, "altar"],
      ["Pergamum3", null, null],
      ["Pompeji", "Pompeii", "volcano"],
    ];
    for (const [key, gloss, icon] of expected) assert.equal(svgSlugForWordKey(key, slugs, gloss), icon, key);
  });

  // Checks that draco (dragon) gets the dragon, not the snake its rank-1 gloss "serpent" would match, and the lawgiver Draco gets none.
  // Ordinary snakes keep the snake icon.
  it("gives draco the dragon, not the snake", () => {
    const slugs = new Set([...SLUGS, "snake", "dragon"]);
    assert.equal(svgSlugForWordKey("draco1", slugs, "serpent"), "dragon");
    assert.equal(svgSlugForWordKey("dracaena", slugs, null), "dragon");
    assert.equal(svgSlugForWordKey("Draco2", slugs, null), null);
    assert.equal(svgSlugForWordKey("anguis", slugs, "snake"), "snake");
  });

  // Checks that jester and crowd words get their icons, but the verbs and namesakes beside them get none.
  // populus2 is the poplar tree, and turbo1 (disturb) and the name Turbo are not whirlwinds.
  it("maps jester, crowd and whirlwind words, not their namesakes", () => {
    const slugs = new Set([...SLUGS, "jester", "crowd", "tornado"]);
    assert.equal(svgSlugForWordKey("scurra", slugs, "jester"), "jester");
    assert.equal(svgSlugForWordKey("scurror", slugs, "clown"), null);
    for (const key of ["turba", "caterva", "vulgus", "plebs", "populus1", "multitudo"]) {
      assert.equal(svgSlugForWordKey(key, slugs, null), "crowd", key);
    }
    assert.equal(svgSlugForWordKey("populus2", slugs, null), null);
    assert.equal(svgSlugForWordKey("turbo2", slugs, "whirlwind"), "tornado");
    assert.equal(svgSlugForWordKey("turbo1", slugs, "disturb"), null);
    assert.equal(svgSlugForWordKey("Turbo3", slugs, null), null);
  });

  // Checks that new animal icons go to the animal, not to a name spelled the same (Tigris the river, Magnes the Magnesian).
  // Dictionary keys differ only in their number, so each entry is mapped by itself.
  it("maps tiger, leopard and magnet by entry", () => {
    const slugs = new Set([...SLUGS, "tiger", "leopard", "magnet"]);
    assert.equal(svgSlugForWordKey("tigris1", slugs, "tiger"), "tiger");
    assert.equal(svgSlugForWordKey("Tigris2", slugs, null), null);
    assert.equal(svgSlugForWordKey("panthera1", slugs, "panther"), "leopard");
    assert.equal(svgSlugForWordKey("panthera2", slugs, null), null);
    assert.equal(svgSlugForWordKey("magnes1", slugs, "magnet"), "magnet");
    assert.equal(svgSlugForWordKey("Magnes2", slugs, null), null);
  });

  // Checks that milk and salt words map to their icons, including salio when glossed as salt.
  // These are everyday words that benefit from an icon.
  it("maps milk to the carton and salt to the shaker", () => {
    const slugs = new Set([...SLUGS, "milk", "salt"]);
    assert.equal(svgSlugForWordKey("lac", slugs, "milk"), "milk");
    assert.equal(svgSlugForWordKey("sal", slugs, "salt"), "salt");
    assert.equal(svgSlugForWordKey("salio1", slugs, "salt"), "salt");
  });

  // Checks that puer and puella get the boy and girl icons, while puellaris (girlish) gets none.
  // Derived adjectives should not inherit the icon of the noun.
  it("maps boy and girl to their own icons", () => {
    const slugs = new Set([...SLUGS, "boy", "girl"]);
    assert.equal(svgSlugForWordKey("puer", slugs, "boy"), "boy");
    assert.equal(svgSlugForWordKey("puella", slugs, "girl"), "girl");
    assert.equal(svgSlugForWordKey("puellaris", slugs, "girlish"), null);
  });

  // Checks that man, woman, sailor and pirate words get their icons, while homo (person) gets none.
  // Homo is too general for any single icon.
  it("maps man, woman, sailor and pirate", () => {
    const slugs = new Set([...SLUGS, "man", "woman", "sailor", "pirate"]);
    assert.equal(svgSlugForWordKey("vir", slugs, "man"), "man");
    assert.equal(svgSlugForWordKey("mulier", slugs, "woman"), "woman");
    assert.equal(svgSlugForWordKey("nauta", slugs, "sailor"), "sailor");
    assert.equal(svgSlugForWordKey("pirata", slugs, "pirate"), "pirate");
    assert.equal(svgSlugForWordKey("homo", slugs, "person"), null);
  });

  // Checks that fur (thief) gets the burglar, while furtum (theft) and furtivus (stolen) get none.
  // The figure is a person, so it should not stand for the act or the derived adjective.
  it("maps fur to the thief", () => {
    const slugs = new Set([...SLUGS, "thief"]);
    assert.equal(svgSlugForWordKey("fur", slugs, "thief"), "thief");
    assert.equal(svgSlugForWordKey("furtum", slugs, "theft"), null);
    assert.equal(svgSlugForWordKey("furtivus", slugs, "stolen"), null);
  });

  // Checks that latro2 (robber) shares the burglar, while latro1 (bark), the name Latro and latrocinium (robbery) get none.
  // Three entries are spelled latro, and a burglar on the verb "bark" would mislead.
  it("maps latro (robber) to the thief, not its namesakes", () => {
    const slugs = new Set([...SLUGS, "thief"]);
    assert.equal(svgSlugForWordKey("latro2", slugs, "robber"), "thief");
    assert.equal(svgSlugForWordKey("latro1", slugs, "bark"), null);
    assert.equal(svgSlugForWordKey("Latro3", slugs, null), null);
    assert.equal(svgSlugForWordKey("latrocinium", slugs, "robbery"), null);
  });

  // Checks that trades and ages of life get their own icons, but not the namesakes (Agricola the general, anus "ring").
  // These are beginner-ladder nouns that are easy to picture.
  it("maps trades and ages of life to their figures", () => {
    const slugs = new Set([
      ...SLUGS,
      "boar-spears",
      "farmer",
      "shepherd",
      "cook",
      "old-man",
      "old-woman",
      "baby",
      "gladiator",
      "medical-cross",
    ]);
    assert.equal(svgSlugForWordKey("venator", slugs, "hunter"), "boar-spears");
    assert.equal(svgSlugForWordKey("medicus1", slugs, "doctor"), "medical-cross");
    assert.equal(svgSlugForWordKey("agricola1", slugs, "farmer"), "farmer");
    assert.equal(svgSlugForWordKey("Agricola2", slugs, null), null);
    assert.equal(svgSlugForWordKey("colonus", slugs, "farmer"), "farmer");
    assert.equal(svgSlugForWordKey("pastor", slugs, "shepherd"), "shepherd");
    assert.equal(svgSlugForWordKey("coquus", slugs, "cook"), "cook");
    assert.equal(svgSlugForWordKey("senex", slugs, "old man"), "old-man");
    assert.equal(svgSlugForWordKey("anus3", slugs, "old woman"), "old-woman");
    assert.equal(svgSlugForWordKey("anus1", slugs, null), null);
    assert.equal(svgSlugForWordKey("infans", slugs, "infant, baby"), "baby");
    assert.equal(svgSlugForWordKey("gladiator", slugs, "gladiator"), "gladiator");
  });

  // Checks ladder nouns that borrow an icon already drawn for another word (king → crown, harbour → anchor).
  // Reusing an emblem costs nothing and covers words a learner meets early.
  it("maps ladder nouns to existing emblems", () => {
    const slugs = new Set([...SLUGS, "crown", "anchor", "snow", "sandal"]);
    assert.equal(svgSlugForWordKey("rex1", slugs, "king"), "crown");
    assert.equal(svgSlugForWordKey("Rex2", slugs, null), null);
    assert.equal(svgSlugForWordKey("portus", slugs, "harbour"), "anchor");
    assert.equal(svgSlugForWordKey("hiems", slugs, "winter"), "snow");
    assert.equal(svgSlugForWordKey("exercitus2", slugs, "army"), "legionary");
    assert.equal(svgSlugForWordKey("caliga", slugs, "soldier's boot"), "sandal");
  });

  // Checks Roman officers and magistrates: the tribune and the praetor get their own figures, other magistrates with lictors get the fasces.
  // Only the nouns are mapped, so praetorian and tribuneship stay without an icon.
  it("maps tribunus and praetor to their figures and other magistrates to the fasces", () => {
    const slugs = new Set([...SLUGS, "centurion", "tribune", "fasces", "magistrate"]);
    assert.equal(svgSlugForWordKey("centurio", slugs, "centurion"), "centurion");
    assert.equal(svgSlugForWordKey("tribunus", slugs, "tribune"), "tribune");
    assert.equal(svgSlugForWordKey("praetor", slugs, "praetor"), "magistrate");
    assert.equal(svgSlugForWordKey("propraetor", slugs, "propraetor"), "fasces");
    assert.equal(svgSlugForWordKey("proconsul", slugs, "proconsul"), "fasces");
    assert.equal(svgSlugForWordKey("dictator", slugs, "dictator"), "fasces");
    assert.equal(svgSlugForWordKey("praetorius", slugs, "praetorian"), null);
    assert.equal(svgSlugForWordKey("tribunatus", slugs, "tribuneship"), null);
  });

  // Checks the wider set of Roman military and political nouns: new figures and emblems, and reused ones.
  // Where a proper name shares the lemma (Tiro, Parma, Cornicen), only the common noun gets the icon.
  it("maps Roman military and political nouns, not their proper-name homographs", () => {
    const slugs = new Set([
      ...SLUGS,
      "general",
      "commander",
      "eagle-thunderbolt",
      "curule-chair",
      "sling",
      "coin",
      "fasces",
      "caesar-bust",
      "horn",
      "scutum",
      "toga",
      "pileus",
    ]);
    assert.equal(svgSlugForWordKey("imperator", slugs, "general"), "commander");
    assert.equal(svgSlugForWordKey("dux", slugs, "leader"), "general");
    assert.equal(svgSlugForWordKey("aedilis", slugs, "aedile"), "curule-chair");
    assert.equal(svgSlugForWordKey("censor", slugs, "censor"), "curule-chair");
    assert.equal(svgSlugForWordKey("funda", slugs, "sling"), "sling");
    assert.equal(svgSlugForWordKey("quaestor", slugs, "quaestor"), "coin");
    assert.equal(svgSlugForWordKey("imperium", slugs, "command"), "eagle-thunderbolt");
    assert.equal(svgSlugForWordKey("Caesar", slugs, null), "caesar-bust");
    assert.equal(svgSlugForWordKey("libertus", slugs, "freedman"), "pileus");
    assert.equal(svgSlugForWordKey("candidatus1", slugs, "candidate"), "toga");
    assert.equal(svgSlugForWordKey("tiro1", slugs, "recruit"), "legionary");
    assert.equal(svgSlugForWordKey("Tiro2", slugs, null), null);
    assert.equal(svgSlugForWordKey("parma1", slugs, "buckler"), "scutum");
    assert.equal(svgSlugForWordKey("Parma2", slugs, null), null);
    assert.equal(svgSlugForWordKey("cornicen1", slugs, null), "horn");
    assert.equal(svgSlugForWordKey("Cornicen2", slugs, null), null);
  });

  // Checks that lumen and lux each get their own light, while lucerna keeps the oil lamp.
  // Both words mean light, not a lamp: lumen is drawn as rays from heaven, lux as daybreak.
  it("gives lumen and lux their own light, not the lamp", () => {
    const slugs = new Set([...SLUGS, "lamp", "lumen", "lux"]);
    assert.equal(svgSlugForWordKey("lumen", slugs, "light"), "lumen");
    assert.equal(svgSlugForWordKey("lux", slugs, "light"), "lux");
    assert.equal(svgSlugForWordKey("lucerna", slugs, "lamp"), "lamp");
  });

  // Checks that only the bird gets the phoenix icon: the Phoenician shares his country's anchor, the hero has none.
  // All three entries are spelled Phoenix, so the file name alone would match each of them.
  it("tells the phoenix from its namesakes", () => {
    const slugs = new Set([...SLUGS, "phoenix", "anchor", "bird"]);
    assert.equal(svgSlugForWordKey("phoenix3", slugs, "phoenix (mythical bird)"), "phoenix");
    assert.equal(svgSlugForWordKey("Phoenix1", slugs, "a Phoenician"), "anchor");
    assert.equal(svgSlugForWordKey("Phoenix2", slugs, "companion of Achilles at Troy"), null);
  });

  // Checks that three namesakes get no icon where their gloss only looks like a match (db-fix 0082).
  // "Carthago" starts with cart, the surname Flamen is not a priest, and anus2 is a fetter, not a foot.
  it("gives no icon to namesakes that only look like a keyword", () => {
    const slugs = new Set([...SLUGS, "cart", "roman-priest", "foot"]);
    assert.equal(svgSlugForWordKey("Carthago2", slugs, "Carthago (daughter of a Hercules)"), null);
    assert.equal(svgSlugForWordKey("Flamen3", slugs, "Flamen (surname of the Claudii)"), null);
    assert.equal(svgSlugForWordKey("anus2", slugs, "ring for the feet"), null);
  });

  // Checks that a short gloss word is not stretched to fit a longer keyword.
  // That rule gave veneo (be sold) the soldier, infans (infant) the legionary, and fluo (flow) a flower.
  it("does not match a gloss word that is only the start of a keyword", () => {
    const slugs = new Set([...SLUGS, "flower", "theatre-masks"]);
    assert.equal(svgSlugForWordKey("veneo", slugs, "be sold"), null);
    assert.equal(svgSlugForWordKey("fluo", slugs, "flow"), null);
    assert.equal(svgSlugForWordKey("venio", slugs, "come"), null);
    assert.equal(svgSlugForWordKey("zzznope", slugs, "soldiers"), "legionary");
  });

  // Checks that a gloss word which only starts with a keyword is not given that icon.
  // crowd is not a crow, mistress is not mist, crossing is not a cross.
  it("does not prefix-match listed look-alike gloss words", () => {
    const slugs = new Set([...SLUGS, "raven", "cloud", "cross", "star", "wave", "lamp", "cart", "tooth"]);
    assert.equal(svgSlugForWordKey("turba", slugs, "crowd, uproar"), null);
    assert.equal(svgSlugForWordKey("magistra", slugs, "mistress"), null);
    assert.equal(svgSlugForWordKey("transitio", slugs, "crossing"), null);
    assert.equal(svgSlugForWordKey("trivium", slugs, "crossroads"), null);
    assert.equal(svgSlugForWordKey("superficies", slugs, "surface"), null);
    assert.equal(svgSlugForWordKey("vacillo", slugs, "stagger, waver"), null);
    assert.equal(svgSlugForWordKey("Carthago1", slugs, "Carthage"), null);
    assert.equal(svgSlugForWordKey("zzznope", slugs, "crows"), "raven");
  });

  // Checks that a word with no match gets null.
  // Most words have no icon, and the page must show none rather than a wrong one.
  it("returns null when nothing matches", () => {
    assert.equal(svgSlugForWordKey("zzznope", SLUGS), null);
  });

  // Checks that soldier glosses all map to the legionary icon.
  // Several Latin words and glosses mean soldier, and they should share one icon.
  it("maps soldier glosses to legionary (many-to-one)", () => {
    assert.equal(svgSlugForWordKey("miles1", SLUGS), "legionary");
    assert.equal(svgSlugForWordKey("zzznope", SLUGS, "soldier"), "legionary");
    assert.equal(svgSlugForWordKey("zzznope", SLUGS, "Roman infantry"), "legionary");
  });
});
