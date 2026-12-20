import { foldLatin } from "./latin.ts";

/**
 * Stem class of a third-declension noun, which decides the endings that differ
 * between consonant and i-stems (Allen & Greenough §§ 65–79, 114):
 *
 *   consonant  rēx, rēgis; mīles, mīlitis; corpus, corporis: gen. pl. -um
 *   mixed      gen. pl. -ium, otherwise as consonant stems:
 *              - parisyllables in -is/-ēs (nāvis, nāvis; nūbēs, nūbis)
 *              - monosyllables whose stem ends in two consonants
 *                (urbs, urbis; nox, noctis; cor, cordis; os, ossis)
 *              - nominatives in -ns or -rs (cliēns, ars, adulēscēns)
 *   pure       neuters in -e, -al, -ar (mare, animal, exemplar): abl. sg. -ī,
 *              nom./acc. pl. -ia, gen. pl. -ium; and the masculine/feminine
 *              nouns in -is listed in PURE_I_STEMS (turris, turrim, turrī):
 *              acc. sg. -im, abl. sg. -ī, gen. pl. -ium
 *
 * Neuters in -al/-ar are pure i-stems only when the genitive has a long ā
 * (animālis, exemplāris); nectar, nectaris is a consonant stem, and a genitive
 * with no vowel marks is treated as a consonant stem.
 */
export type ThirdDeclensionStem = "consonant" | "mixed" | "pure";

/** Nouns the rules above would call i-stems that take -um in the genitive plural (A&G § 114 b). */
const CONSONANT_STEM_EXCEPTIONS = new Set([
  "canis",
  "iuvenis",
  "juvenis",
  "panis",
  "parens",
  "sedes",
  "strues",
  "vates",
  "volucris",
]);

/**
 * Masculine and feminine nouns in -is with acc. sg. -im and abl. sg. -ī
 * (A&G §§ 75–76). Always: sitis, tussis, amussis, rāvis, būris, cucumis,
 * Tiberis. Usually, and so in textbook tables: febris, puppis, turris,
 * secūris, restis, sēmentis. Others (nāvis, clāvis, ignis) only sometimes
 * take -im/-ī and keep -em/-e here.
 */
const PURE_I_STEMS = new Set([
  "amussis",
  "buris",
  "cucumis",
  "febris",
  "puppis",
  "ravis",
  "restis",
  "securis",
  "sementis",
  "sitis",
  "Tiberis",
  "tussis",
  "turris",
]);

/**
 * Adjectives used as nouns whose ablative singular is -ī, though the accusative keeps
 * -em: aquālis, aquālem, aquālī. A&G § 76 a 2 gives the ones that always take it (aequālis
 * to tribūlis). Of those that take it "sometimes" (§ 76 b 2), the ships and the axe are
 * listed too, because the classical passages Lewis & Short cites all have -ī (in
 * quadrirēmī, in quinquerēmī, Cic. Verr.; dūrā bipennī, Verg. A. 2, 479). The rest
 * (affīnis, nāvālis...) keep -e here.
 */
const ABLATIVE_IN_I = new Set([
  "aequalis",
  "annalis",
  "aqualis",
  "bipennis",
  "consularis",
  "gentilis",
  "molaris",
  "primipilaris",
  "quadriremis",
  "quinqueremis",
  "triremis",
  "tribulis",
]);

/** Whether a mixed-stem noun has its ablative singular in -ī only (aquālī, not aquāle). */
export function ablativeInI(nominative: string): boolean {
  return ABLATIVE_IN_I.has(foldLatin(nominative.replace(/-/g, "")));
}

export function thirdDeclensionStem(nominative: string, genitive: string, gender: string | null): ThirdDeclensionStem {
  const nom = foldLatin(nominative.replace(/-/g, ""));
  const gen = foldLatin(genitive);
  if (!gen.endsWith("is") || gen.length <= 2) return "consonant";
  if (CONSONANT_STEM_EXCEPTIONS.has(nom)) return "consonant";
  const stem = gen.slice(0, -2);
  const bare = nominative.replace(/-/g, "").normalize("NFD").replace(/\p{M}/gu, "");
  if (PURE_I_STEMS.has(nom) || PURE_I_STEMS.has(bare)) return "pure";
  const neuter = (gender?.trim()[0] ?? "").toUpperCase() === "N";

  if (neuter) {
    if (nom.endsWith("e") && stem === nom.slice(0, -1)) return "pure";
    if (/(?:al|ar)$/.test(nom) && stem === nom && /ā[lr]is$/u.test(genitive.normalize("NFC").toLowerCase())) {
      return "pure";
    }
  } else {
    if (/(?:is|es)$/.test(nom) && nom.slice(0, -2) === stem) return "mixed";
    if (/(?:ns|rs)$/.test(nom)) return "mixed";
  }
  if (syllables(nom) === 1 && /[^aeiouy]{2}$/.test(stem)) return "mixed";
  return "consonant";
}

/**
 * Whether a second-declension noun in -ius has its vocative in -ī rather
 * than -ie (A&G § 49 c): proper names (Vergilius, Vergilī; Mercurius,
 * Mercurī) and fīlius and genius (fīlī, genī). Other common nouns in -ius
 * keep -ie (nuntie).
 */
export function vocativeInI(nominative: string): boolean {
  const bare = nominative.replace(/-/g, "").trim();
  const nom = foldLatin(bare);
  if (!nom.endsWith("ius") || nom.length <= 3) return false;
  if (nom === "filius" || nom === "genius") return true;
  return /^\p{Lu}/u.test(bare);
}

function syllables(word: string): number {
  return (word.replace(/ae|oe|au/g, "a").match(/[aeiouy]/g) ?? []).length;
}

/**
 * Plural-only noun (plūrāle tantum), read from its plural nominative and the
 * genitive plural ending Lewis & Short prints: dīvitiae, ārum; līberī, ōrum;
 * arma, ōrum; moenia, ium; viscera, um; Alpēs, ium; Īdūs, uum.
 *
 * Returns the folded ending to strip from the nominative and the six plural
 * forms' endings (Nominative … Vocative) with vowel quantities marked.
 */
export type PluraleTantum = { strip: string; endings: readonly string[] };

const PLURALE_TANTUM: ReadonlyArray<{ nominative: string; genitive: string } & PluraleTantum> = [
  { nominative: "ae", genitive: "arum", strip: "ae", endings: ["ae", "ārum", "īs", "ās", "īs", "ae"] },
  { nominative: "i", genitive: "orum", strip: "i", endings: ["ī", "ōrum", "īs", "ōs", "īs", "ī"] },
  { nominative: "a", genitive: "orum", strip: "a", endings: ["a", "ōrum", "īs", "a", "īs", "a"] },
  { nominative: "ia", genitive: "ium", strip: "ia", endings: ["ia", "ium", "ibus", "ia", "ibus", "ia"] },
  { nominative: "a", genitive: "um", strip: "a", endings: ["a", "um", "ibus", "a", "ibus", "a"] },
  { nominative: "es", genitive: "ium", strip: "es", endings: ["ēs", "ium", "ibus", "ēs", "ibus", "ēs"] },
  { nominative: "es", genitive: "um", strip: "es", endings: ["ēs", "um", "ibus", "ēs", "ibus", "ēs"] },
  { nominative: "us", genitive: "uum", strip: "us", endings: ["ūs", "uum", "ibus", "ūs", "ibus", "ūs"] },
];

export function pluraleTantum(nominative: string, genitive: string): PluraleTantum | null {
  const nom = foldLatin(nominative.replace(/-/g, "").trim());
  // First alternative only: "um or ium" reads "um"; a trailing note is ignored.
  const gen = foldLatin(genitive.trim().split(/\s+(?:or|and)\s+|[\s,(]/u)[0] ?? "");
  if (!/^[a-z]+$/.test(nom) || !/^[a-z]+$/.test(gen)) return null;
  for (const rule of PLURALE_TANTUM) {
    if (!nom.endsWith(rule.nominative) || nom.length <= rule.strip.length) continue;
    // The genitive is either the bare ending ("ārum") or the whole form ("dīvitiārum").
    const stem = nom.slice(0, -rule.strip.length);
    if (gen === rule.genitive || gen === stem + rule.genitive) return { strip: rule.strip, endings: rule.endings };
  }
  return null;
}
