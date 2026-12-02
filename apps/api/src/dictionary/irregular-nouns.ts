import type { ParadigmTable } from "./paradigm.ts";

const CASES = ["Nominative", "Genitive", "Dative", "Accusative", "Ablative", "Vocative", "Locative"];

/** Rows past the vocative (the locative) appear only when the singular lists a form for them. */
function table(singular: string[], plural: string[], note: string): ParadigmTable {
  return {
    kind: "declension",
    columns: ["Case", "Singular", "Plural"],
    rows: CASES.slice(0, Math.max(6, singular.length)).map((label, index) => ({
      label,
      cells: [singular[index] ?? "", plural[index] ?? ""],
    })),
    note,
  };
}

/**
 * Hand-marked tables for nouns that mix declensions, so no single pattern builds them.
 * Keyed by entry key; shipped as written (macrons included), like the irregular verbs.
 */
const IRREGULAR_NOUNS: Readonly<Record<string, ParadigmTable>> = {
  domus: table(
    ["domus", "domūs", "domuī, domō", "domum", "domō, domū", "domus", "domī"],
    ["domūs", "domuum, domōrum", "domibus", "domōs, domūs", "domibus", "domūs", ""],
    "Mixes the fourth and second declensions. Locative domī (at home); domum (homeward) and domō (from home) need no preposition.",
  ),
  // vās, vāsis in the singular; the plural vāsa, vāsōrum is second declension.
  vas2: table(
    ["vās", "vāsis", "vāsī", "vās", "vāse", "vās"],
    ["vāsa", "vāsōrum", "vāsīs", "vāsa", "vāsīs", "vāsa"],
    "Third declension in the singular (vās, vāsis); the plural vāsa, vāsōrum follows the second declension.",
  ),
};

export function irregularNounTable(key: string): ParadigmTable | null {
  return IRREGULAR_NOUNS[key] ?? null;
}
