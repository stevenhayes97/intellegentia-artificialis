/**
 * Labels and links for entries that are not ordinary words: false readings (not Latin at all)
 * and cross-references (entries whose only content is a pointer to another entry). The API's
 * `reference` field (from db-fixes/0052) says which; this module words it for the UI.
 */

export type EntryReferenceRelation = "spurious" | "see" | "same_as" | "see_end";

export type EntryReference = {
  relation: EntryReferenceRelation;
  target: string | null;
  targetKey: string | null;
  detail: string | null;
};

const RELATIONS = new Set<EntryReferenceRelation>(["spurious", "see", "same_as", "see_end"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Parse the API's `reference` field; anything malformed reads as an ordinary entry. */
export function readEntryReference(value: unknown): EntryReference | null {
  if (!isRecord(value)) return null;
  if (typeof value.relation !== "string" || !RELATIONS.has(value.relation as EntryReferenceRelation)) return null;
  const relation = value.relation as EntryReferenceRelation;
  const target = typeof value.target === "string" && value.target.trim() ? value.target : null;
  // A cross-reference with nothing to point at says nothing useful.
  if (relation !== "spurious" && !target) return null;
  return {
    relation,
    target: relation === "spurious" ? null : target,
    targetKey:
      relation !== "spurious" && typeof value.targetKey === "string" && value.targetKey ? value.targetKey : null,
    detail: typeof value.detail === "string" && value.detail.trim() ? value.detail.trim() : null,
  };
}

/** Short tag for search results and the word page heading. */
export function referenceTag(reference: EntryReference): { label: string; title: string } {
  return reference.relation === "spurious"
    ? { label: "false reading", title: "Not a genuine Latin word: a misreading or corruption found in some texts" }
    : { label: "cross-reference", title: "This entry has no definition of its own; it points to another entry" };
}

/**
 * Where the target link goes: its word page when the dictionary has exactly one entry for it,
 * otherwise a search for the printed form (which lists every homograph). Never for false readings.
 */
export function referenceHref(reference: EntryReference): string | null {
  if (reference.relation === "spurious" || !reference.target) return null;
  if (reference.targetKey) return `#word/${encodeURIComponent(reference.targetKey)}`;
  const query = reference.target.replace(/^-+|-+$/g, "");
  return query ? `#search/${encodeURIComponent(query)}` : null;
}

/** "See", "Same as": the words before the target link in search results. */
export function referenceLead(reference: EntryReference): string {
  return reference.relation === "same_as" ? "Same as" : "See";
}

/** Should search results tag this match? A cross-reference to a word with its own curated gloss (plus,
 * v. multus) is an ordinary word to a student, so only the pointer-only entries and false readings are tagged. */
export function showReferenceTag(reference: EntryReference | null | undefined, gloss: string | null): boolean {
  if (!reference) return false;
  return reference.relation === "spurious" || !gloss;
}

export type ReferencePage = {
  /** The page shows curated definitions, so it must not say the word has none. */
  hasOwnDefinition?: boolean;
  /** The page shows Lewis & Short senses below the note. */
  hasSenses?: boolean;
};

/**
 * Lewis & Short's own line about a false reading ("acclāmĭto, āre, a false read. in Plaut. ... for
 * occlamitat"), shown under the note because word pages do not otherwise show it; null for the rest.
 */
export function spuriousSource(reference: EntryReference): string | null {
  return reference.relation === "spurious" ? reference.detail : null;
}

const PLACES: Record<string, string> = {
  init: "near the start",
  med: "in the middle",
  fin: "near the end",
  "sub fin": "near the end",
};

/**
 * Where in the target's article to look, in words. Lewis & Short abbreviates the place: "init." (at
 * the start), "med." (in the middle), "fin." (at the end), alone or with a section ("III. 2 init.",
 * "init. and I. 2."). A plain section stays a section: "II. E." -> "section II. E".
 */
export function referencePlace(detail: string): string {
  const text = detail.trim().replace(/\.$/, "");
  const match = /^(.*?)[\s,]*\b(sub fin|init|med|fin)\b\.?(.*)$/i.exec(text);
  if (!match) return `section ${text}`;
  const [, section, abbreviation, rest] = match;
  const place = PLACES[abbreviation.toLowerCase()];
  const head = section.trim() ? `section ${section.trim()}, ${place}` : `${place} of that entry`;
  const also = /^\s*and\s+(.+)$/.exec(rest);
  return also ? `${head} and in section ${also[1].trim()}` : `${head}${rest}`;
}

// A Lewis & Short "sense" that only says where to look ("Init.", "Fin.", "P. a. fin."): part
// of the pointer, not a meaning.
const PLACE_SENSE = /^\s*(?:(?:Init|Med|Fin|P\.? a\. fin|Ad fin|V\.facio fin)\.[^]{0,20}|(?:P\. a\. )?fin)$/i;

// The whole line is a pointer to a neighbor in the printed book ("V. the foll. art. fin.").
const NEIGHBOR_SENSE =
  /^\s*(?:Advv\., )?V\. ?(?:the )?(?:foll|preced|supra|infra|facio|Abdalonymus)\b[^;]{0,30}$|\bsee the (?:foll|preced)\. art\.[^;]{0,12}$/i;

/**
 * Should the word page hide the Lewis & Short senses? Yes when the entry is a cross-reference and its
 * only senses are place stubs: the note above already says where to look, and "Init." on its own
 * reads as the whole entry.
 */
export function onlyPlaceSenses(
  reference: EntryReference | null | undefined,
  senses: Array<{ text: string; children: unknown[] }>,
): boolean {
  if (!reference || reference.relation === "spurious" || senses.length === 0) return false;
  return senses.every(
    (sense) => sense.children.length === 0 && (PLACE_SENSE.test(sense.text) || NEIGHBOR_SENSE.test(sense.text)),
  );
}

/** The word page's explanation, split around the target so the target can be a link. */
export function referenceNote(reference: EntryReference, page: ReferencePage = {}): { before: string; after: string } {
  const section = reference.detail ? ` (${referencePlace(reference.detail)})` : "";
  if (page.hasOwnDefinition && reference.relation !== "spurious") {
    return { before: "Lewis & Short's full entry for this word is under ", after: `${section}.` };
  }
  switch (reference.relation) {
    case "spurious":
      return {
        before:
          "This is not a genuine Latin word. Lewis & Short lists it because it appears in some manuscripts, " +
          "editions or grammarians as a misreading, a corruption or an assumed form." +
          (page.hasSenses && !reference.detail ? " The Lewis & Short entry below gives the details." : ""),
        after: "",
      };
    case "see":
      return {
        before: "This entry has no definition of its own. Lewis & Short points to ",
        after: `${section} for it.`,
      };
    case "same_as":
      return {
        before: "Lewis & Short gives this word the same meaning as ",
        after: `${section}. See that entry for the definition.`,
      };
    case "see_end":
      return {
        before: "Lewis & Short gives the meaning of this word near the end of the entry for ",
        after: `${section}.`,
      };
  }
}
