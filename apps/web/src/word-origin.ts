/**
 * The word page's "Origin" section: where a word comes from. The API's `origin` field (from
 * db-fixes/0063) holds the facts; this module words them for the UI.
 */

export type OriginRelation = "borrowed" | "greek_name" | "formed" | "inherited" | "unknown";
export type OriginRoot = { form: string; key: string | null; gloss: string | null };

export type WordOrigin = {
  /** Null when only Lewis & Short's own wording is available. */
  relation: OriginRelation | null;
  language: string | null;
  form: string | null;
  meaning: string | null;
  certainty: "probable" | "possible" | null;
  via: string | null;
  viaForm: string | null;
  roots: OriginRoot[];
  note: string | null;
  /** References a reviewed origin was checked against; null when it comes from Lewis & Short alone. */
  sources: string | null;
  lewisShort: string | null;
};

const RELATIONS = new Set<OriginRelation>(["borrowed", "greek_name", "formed", "inherited", "unknown"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);

/** Parse the API's `origin` field; null when there is nothing to show. */
export function readWordOrigin(value: unknown): WordOrigin | null {
  if (!isRecord(value)) return null;
  const relation = RELATIONS.has(value.relation as OriginRelation) ? (value.relation as OriginRelation) : null;
  const lewisShort = text(value.lewisShort);
  if (!relation && !lewisShort) return null;
  const roots = Array.isArray(value.roots)
    ? value.roots.flatMap((root): OriginRoot[] => {
        const form = isRecord(root) ? text(root.form) : null;
        return isRecord(root) && form ? [{ form, key: text(root.key), gloss: text(root.gloss) }] : [];
      })
    : [];
  return {
    relation,
    language: text(value.language),
    form: text(value.form),
    meaning: text(value.meaning),
    certainty: value.certainty === "probable" || value.certainty === "possible" ? value.certainty : null,
    via: text(value.via),
    viaForm: text(value.viaForm),
    roots,
    note: text(value.note),
    sources: text(value.sources),
    lewisShort,
  };
}

/** The words that open the origin line, before the source word or the Latin roots. */
export function originLead(origin: WordOrigin): string | null {
  const hedge = origin.certainty === "probable" ? "Probably " : origin.certainty === "possible" ? "Possibly " : "";
  const say = (phrase: string) => (hedge ? hedge + phrase : phrase.charAt(0).toUpperCase() + phrase.slice(1));
  switch (origin.relation) {
    case "borrowed":
      return say(`borrowed from ${origin.language ?? "another language"}`);
    case "greek_name":
      return "Greek form of the name:";
    case "formed":
      return say("formed from Latin");
    case "inherited":
      return say("inherited: part of Latin's own oldest stock, not borrowed");
    case "unknown":
      return "Origin unknown";
    default:
      return null;
  }
}

/** BCP 47 tag for a source word, so screen readers and fonts treat it as that language. */
export function originLang(language: string | null): string | undefined {
  if (language === "Greek") return "grc";
  if (language === "Hebrew") return "he";
  if (language === "Etruscan") return "ett";
  return undefined;
}

/** A root's word page when one entry matches, otherwise a search that lists every entry spelled that way. */
export function rootHref(root: OriginRoot): string {
  return root.key ? `#word/${encodeURIComponent(root.key)}` : `#search/${encodeURIComponent(root.form)}`;
}

/** Lewis & Short's abbreviations in etymologies, longest first so "O. H. Germ." is not read as "Germ." */
const ABBREVIATIONS: Array<[RegExp, string]> = [
  [/\bO\. H\. Germ\./g, "Old High German"],
  [/\bM\. H\. Germ\./g, "Middle High German"],
  [/\betym\. dub\./g, "etymology doubtful"],
  [/\bacc\. to\b/g, "according to"],
  [/\bSans[ck]r\.?(?= |$|;|,)/g, "Sanskrit"],
  [/\bGoth\./g, "Gothic"],
  [/\bGerm\./g, "German"],
  [/\bEngl\./g, "English"],
  [/\bHebr?\./g, "Hebrew"],
  [/\bCelt\./g, "Celtic"],
  [/\bEtrusc\./g, "Etruscan"],
  [/\bZend\b/g, "Avestan"],
  [/\bSlav\./g, "Slavic"],
  [/\bItal\./g, "Italian"],
  [/\bLat\./g, "Latin"],
  [/\bGr\./g, "Greek"],
  [/\bkindr?\. with\b/g, "related to"],
  [/\bkindred with\b/g, "related to"],
  [/\bkindr\./g, "related"],
  [/\bperh\./g, "perhaps"],
  [/\bprob\./g, "probably"],
  [/\borig\./g, "originally"],
  [/\bcf\.:?/g, "compare"],
];

/** A Greek word, or several listed together ("μέδομαι, μήστωρ" or "ἄκρις and κεραυνός"). */
const GREEK_WORDS =
  /[\p{Script=Greek}][\p{Script=Greek}\p{M}’'-]*(?:(?:,? (?:and |or )?)[\p{Script=Greek}][\p{Script=Greek}\p{M}’'-]*)*/gu;

/** Say which language Greek letters are, unless the same clause already does. */
function nameGreek(etymology: string): string {
  return etymology.replace(GREEK_WORDS, (words: string, at: number) => {
    const clause = etymology.slice(0, at).split(";").at(-1) ?? "";
    return clause.includes("Greek") ? words : `Greek ${words}`;
  });
}

/**
 * Lewis & Short's etymology with its abbreviations written out and its Greek words named as Greek;
 * citations are left as printed.
 */
export function expandAbbreviations(etymology: string): string {
  return nameGreek(ABBREVIATIONS.reduce((result, [pattern, words]) => result.replace(pattern, words), etymology));
}

/**
 * True when there is no origin line and Lewis & Short sets other languages' words beside this one,
 * which a reader could take for the source.
 */
export function comparesRelatives(origin: WordOrigin): boolean {
  return (
    !origin.relation &&
    /\b(compare|related|Sanskrit|Avestan)\b/.test(expandAbbreviations(origin.lewisShort ?? ""))
  );
}
