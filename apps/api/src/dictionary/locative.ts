import { dictionaryDb } from "./db.ts";
import { foldLatin } from "./latin.ts";
import type { ParadigmTable } from "./paradigm.ts";

/**
 * The locative case ("at / in [place]", no preposition) survives on the names of towns,
 * cities and small islands, and on a few common nouns (domī, rūrī, humī). Its form is not
 * the genitive: it matches the genitive only in the first and second declension singular
 * (Rōmae, Corinthī). Third-declension names use the dative or ablative (Carthāginī,
 * Carthāgine), and plural names the ablative (Athēnīs, Pompēiīs, Gādibus).
 */

/** Common nouns with a locative. domus is hand-marked in irregular-nouns.ts. */
const COMMON_LOCATIVES = new Set(["domus", "rus", "humus"]);

/** Towns and islands whose Lewis & Short sense does not open with "a town", "an island" and so on. */
const EXTRA_PLACES = new Set([
  "Carthago1",
  "Troja",
  "Tyrus",
  "Damascus",
  "Caere",
  "Firmum",
  "Demetrias",
  "Setia",
  "Sicca",
  "Lupiae",
  "Lilybaeum",
  "Lipara1",
  "Samos",
  "Misenum",
  "Pisae",
  "Ilium1",
  "Astypalaea",
]);

/** Large islands, which take in + ablative (in Siciliā) rather than a locative. */
const LARGE_ISLANDS = new Set([
  "Sicilia",
  "Sardinia",
  "Corsica",
  "Britannia",
  "Hibernia",
  "Euboea",
  "Taprobane",
  "Thule",
  "Balcia",
  "Berrice",
  "Cephalenia",
]);

const firstSense = dictionaryDb.prepare(`
  SELECT sense_text FROM senses
  WHERE entry_key = ? AND trim(coalesce(sense_text, '')) <> ''
  ORDER BY sort_key
  LIMIT 1
`);

// Leading Greek or notes before the English: "= Κόρινθος, Corinth, a …", "Lit., Tyre, a …", "Plur., a town …".
const LEAD_IN = /^\s*(?:=\s*[^,]*,|(?:Lit|Plur|Masc|Fem|Gr|Heb)\.[^,]*,)\s*/;
// Words that end the description before a place noun: "a part of the city", "a people whose capital".
const STOP =
  "of|in|on|at|near|with|by|to|from|after|whose|which|who|whom|its|their|called|name|part|people|tribe|inhabitants|" +
  "king|son|daughter|country|province|district|region|river|mountain|gate|large|largest";
const PLACE_HEAD = new RegExp(
  `^(?:[A-Z][\\w'-]*(?:\\s+[A-Z][\\w'-]*)*,\\s*)?(?:(?:[Tt]he|[Aa]n?)\\s+)?(?:(?!(?:${STOP})\\b)[\\w'-]+\\s+){0,4}?` +
    `(?:[a-z]+-)?(?:town|city|capital|colony|island|isle|municipium|seaport|port|stronghold|fortress)\\b`,
);

/** Whether Lewis & Short's first sense describes the entry as a town, city or small island. */
export function describesTownOrIsland(sense: string): boolean {
  let text = sense.trim();
  for (let step = 0; step < 3; step += 1) {
    const next = text.replace(LEAD_IN, "");
    if (next === text) break;
    text = next;
  }
  return PLACE_HEAD.test(text);
}

/** Whether the noun has a locative: a common noun in the short list, or a town, city or small island. */
export function hasLocative(entryKey: string): boolean {
  if (COMMON_LOCATIVES.has(entryKey)) return true;
  const first = [...entryKey][0] ?? "";
  if (!/\p{Lu}/u.test(first)) return false;
  if (LARGE_ISLANDS.has(entryKey)) return false;
  if (EXTRA_PLACES.has(entryKey)) return true;
  const row = firstSense.get(entryKey) as { sense_text: string } | undefined;
  return row ? describesTownOrIsland(row.sense_text) : false;
}

type LocativePattern = "plural" | "genitive" | "third";

const LEAD = 'Locative: "at" or "in" a town, city or small island, with no preposition.';
const LOCATIVE_NOTES: Record<LocativePattern, string> = {
  plural: `${LEAD} A plural place name uses its ablative plural form (Athēnīs, at Athens), not the genitive.`,
  genitive: `${LEAD} For a singular first- or second-declension name it has the same form as the genitive singular (Rōmae, at Rome).`,
  third: `${LEAD} A third-declension name uses its dative or ablative singular form (Carthāginī or Carthāgine, at Carthage), not the genitive.`,
};

function cellOf(table: ParadigmTable, label: string, column: number): string {
  return table.rows.find((row) => row.label === label)?.cells[column]?.trim() ?? "";
}

/**
 * The locative form read off a finished declension table, or null when the table's pattern
 * has none we can state: plural-only names use the ablative plural; singular names in -ae
 * or -ī use the genitive; third-declension names the dative, then the ablative.
 */
export function locativeForm(
  table: ParadigmTable,
): { singular: string; plural: string; pattern: LocativePattern } | null {
  if (table.kind !== "declension") return null;
  const [, first, second] = table.columns;
  if (first === "Plural" && second === undefined) {
    const ablative = cellOf(table, "Ablative", 0);
    return ablative ? { singular: "", plural: ablative, pattern: "plural" } : null;
  }
  if (first !== "Singular" || second !== "Plural") return null;

  const genitive = cellOf(table, "Genitive", 0);
  const folded = foldLatin(genitive);
  if (!genitive || genitive.includes(",")) return null;
  if (folded.endsWith("ae") || (folded.endsWith("i") && !folded.endsWith("ei"))) {
    return { singular: genitive, plural: "", pattern: "genitive" };
  }
  if (folded.endsWith("is")) {
    const dative = cellOf(table, "Dative", 0);
    const ablative = cellOf(table, "Ablative", 0);
    if (!dative || !foldLatin(dative).endsWith("i")) return null;
    const forms = ablative && ablative !== dative ? `${dative}, ${ablative}` : dative;
    return { singular: forms, plural: "", pattern: "third" };
  }
  return null;
}

/** Add a Locative row (after Vocative) to the table of a noun that has one. */
export function withLocative(table: ParadigmTable | null, entryKey: string): ParadigmTable | null {
  if (!table || table.kind !== "declension") return table;
  if (table.rows.some((row) => row.label === "Locative")) return table;
  if (!hasLocative(entryKey)) return table;
  const form = locativeForm(table);
  if (!form) return table;
  const cells = table.columns.length === 2 ? [form.plural] : [form.singular, form.plural];
  const note = COMMON_LOCATIVES.has(entryKey)
    ? table.note
    : [table.note, LOCATIVE_NOTES[form.pattern]].filter(Boolean).join(" ");
  return {
    ...table,
    rows: [...table.rows, { label: "Locative", cells }],
    ...(note ? { note } : {}),
  };
}
