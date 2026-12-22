import { deriveDeclension, expandGenitive } from "./daily.ts";
import { dropMarkedSuffix } from "./marked-latin.ts";
import { foldLatin, formatLatin, type LatinLetterform } from "./latin.ts";
import { pluraleTantum } from "./noun-stems.ts";

export type NounPrincipalHighlight = {
  genitiveStem: string;
  genitiveEnding: string;
};

/** Stem within the genitive (bold) and the genitive case ending that follows it. */
export function nounPrincipalHighlight(
  nominative: string,
  genitiveField: string,
  declension: number | null,
  gender: string | null,
  genitiveIsFull = false,
): NounPrincipalHighlight | null {
  const nom = nominative.trim().replace(/-/g, "");
  const field = genitiveField.trim();
  if (!nom || !field) return null;
  if (pluraleTantum(nom, field)) return null;

  // A genitive that is already full (the word of the day stores bombi for bombus) must not be
  // read as a Lewis & Short tail again, or it is attached twice (bombubomb).
  let fullGen = genitiveIsFull ? field : expandGenitive(nom, field);
  if (!fullGen) {
    const genFold = foldLatin(field);
    const nomFold = foldLatin(nom);
    const head = nomFold.slice(0, Math.min(2, nomFold.length));
    if (genFold.startsWith(head) && genFold.length >= nomFold.length) {
      fullGen = field;
    } else {
      return null;
    }
  }

  const nomFold = foldLatin(nom);
  const genFold = foldLatin(fullGen);
  const g = (gender?.trim()[0] ?? "").toUpperCase();
  const decl = declension ?? declensionFromGenitive(field);

  let stem: string | null = null;

  if (decl === 1 && g !== "N" && nomFold.endsWith("a") && genFold.endsWith("ae")) {
    stem = dropMarkedSuffix(nom, "a");
  } else if (decl === 2 && g === "M" && nomFold.endsWith("us") && genFold.endsWith("i")) {
    stem = dropMarkedSuffix(nom, "us");
  } else if (decl === 2 && g === "N" && nomFold.endsWith("um") && genFold.endsWith("i")) {
    stem = dropMarkedSuffix(nom, "um");
  } else if (decl === 2 && g === "M" && (nomFold.endsWith("er") || nomFold.endsWith("ir")) && genFold.endsWith("i")) {
    stem = dropMarkedSuffix(fullGen, "i");
  } else if (decl === 3 && genFold.endsWith("is") && genFold.length > 2) {
    stem = dropMarkedSuffix(fullGen, "is");
  } else if (decl === 4 && g === "N" && nomFold.endsWith("u") && genFold.endsWith("us")) {
    stem = dropMarkedSuffix(nom, "u");
  } else if (decl === 4 && nomFold.endsWith("us")) {
    stem = dropMarkedSuffix(nom, "us");
  } else if (decl === 5 && nomFold.endsWith("es") && genFold.endsWith("ei")) {
    stem = dropMarkedSuffix(nom, "es");
  } else if (genFold.endsWith("ae")) {
    stem = dropMarkedSuffix(nom, "a") ?? dropMarkedSuffix(fullGen, "ae");
  } else if (genFold.endsWith("i")) {
    stem = dropMarkedSuffix(fullGen, "i") ?? dropMarkedSuffix(nom, "us") ?? dropMarkedSuffix(nom, "um");
  } else if (genFold.endsWith("is")) {
    stem = dropMarkedSuffix(fullGen, "is");
  } else if (genFold.endsWith("us")) {
    stem = dropMarkedSuffix(nom, "us") ?? dropMarkedSuffix(nom, "u");
  } else if (genFold.endsWith("ei")) {
    stem = dropMarkedSuffix(nom, "es");
  }

  // jusjurandum, jurisjurandi: both halves decline, so the stem is not the nominative's.
  if (stem != null && !genFold.startsWith(foldLatin(stem))) {
    stem = genFold.endsWith("i") ? dropMarkedSuffix(fullGen, "i") : null;
  }
  if (stem == null) return null;
  const genitiveEnding = fullGen.slice(stem.length);
  if (!genitiveEnding) return null;
  return { genitiveStem: stem, genitiveEnding };
}

export function formatNounPrincipal(
  nominative: string,
  genitiveField: string,
  declension: number | null,
  gender: string | null,
  letterform: LatinLetterform,
): { principal: string; highlight: NounPrincipalHighlight | null } {
  const highlight = nounPrincipalHighlight(nominative, genitiveField, declension, gender);
  const expanded = expandGenitive(nominative.trim().replace(/-/g, ""), genitiveField.trim()) ?? genitiveField.trim();
  const genitiveDisplay = highlight ? highlight.genitiveStem + highlight.genitiveEnding : expanded;
  const principalRaw = `${nominative.trim().replace(/-/g, "")}, ${genitiveDisplay}`;
  return {
    principal: formatLatin(principalRaw, letterform),
    highlight: highlight
      ? {
          genitiveStem: formatLatin(highlight.genitiveStem, letterform),
          genitiveEnding: formatLatin(highlight.genitiveEnding, letterform),
        }
      : null,
  };
}

function declensionFromGenitive(genitiveField: string): number | null {
  const derived = deriveDeclension(genitiveField.trim());
  if (derived === "I") return 1;
  if (derived === "II") return 2;
  if (derived === "III") return 3;
  if (derived === "IV") return 4;
  if (derived === "V") return 5;
  return null;
}
