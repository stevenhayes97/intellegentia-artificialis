// Which accuracy skill checks what: /cicero (classical Latin, Roman history) or /jerome (Church
// Latin, Christian history, artwork). The one source of truth for the split, used by the helper
// (.claude/skills/cicero/cicero.ts) and the reminder hook (.claude/hooks/latin-check.mjs).

/** @typedef {"cicero" | "jerome"} AccuracySkill */

/** The History tab. It holds both kinds of content, so it is split item by item. */
export const HISTORY_FILES = /^apps\/web\/src\/(roman-history\.ts|History\.svelte)$/;

/** Files that are Church content throughout. */
export const CHURCH_FILES =
  /^apps\/web\/(src\/(prayers\.ts|Prayers\.svelte|liturgical-calendar\.ts|popes\.ts)|(prayers|liturgical-calendar|popes)\.test\.ts)$/;

/** The lists of the site's artwork. Jerome checks every picture, whatever its subject. */
export const ART_FILES = /^apps\/web\/(src\/feast-art\.ts|images\/SOURCES\.md)$/;

/**
 * The pictures themselves, so that one replaced under the same file name is checked too. Only those
 * the site shows: not the review copies in apps/web/images. SVG files are our own icons, not artwork.
 */
export const ART_IMAGES = /^apps\/web\/(src|public)\/.+\.(jpe?g|png|webp|avif|gif)$/i;

/** Files whose content is split item by item. Everything else (the dictionary included) is Cicero's. */
const MIXED_FILES =
  /^apps\/web\/(src|public)\/|^apps\/web\/index\.html$|^apps\/web\/[\w-]+\.test\.ts$|^apps\/api\/src\/(phrases|lexical-sets|magister|generate-context|translate|passage)\.ts$|^apps\/api\/tutor\/|^\.cursor\/skills\/magister\//;

/** Words that make an item Christian content, whatever else it mentions. */
const CHURCH_WORDS =
  /\b(christ|christians?|christianity|christus|church(es)?|bishops?|popes?|papal|papacy|nicaea|nicene|arians?|arianism|donatists?|here(sy|sies|tics?)|martyrs?|martyrdom|apostles?|apostate|gospels?|vulgate|ecclesiastical|liturg(y|ical)|monks?|monastic|benedictine|baptis(m|ed)|baptized|altar of victory|persecut(ion|ions|ed|or|ors)|council of (?!war\b)[a-z]+|ecumenical|lateran|vatican|reformation|edict of (milan|toleration)|sacrifice to the gods|jesus|iesus|augustine|jerome|ambrose)\b/i;
/** Case matters for these: `.saint` is also a CSS class. */
const SAINT = /\bSaints?\b|\bSt\.? [A-Z]/;

/**
 * The skill that checks one item. `text` is the whole item (a rank, an emperor, a motto with the
 * comment above it), so that one skill checks every claim in it and nothing is checked twice.
 *
 * @param {string} path repo-relative path
 * @param {string} text
 * @returns {AccuracySkill}
 */
export function skillFor(path, text) {
  if (CHURCH_FILES.test(path) || ART_FILES.test(path) || ART_IMAGES.test(path)) return "jerome";
  if (!MIXED_FILES.test(path)) return "cicero";
  return CHURCH_WORDS.test(text) || SAINT.test(text) ? "jerome" : "cicero";
}

/**
 * The item a line belongs to: the innermost `{ ... }` block of the data files that spans several
 * lines, or the line alone, with the comment lines directly above it.
 *
 * @param {readonly string[]} lines the whole file
 * @param {number} index 0-based
 * @returns {string}
 */
export function itemAround(lines, index) {
  let from = index;
  let to = index;
  const indent = (/** @type {string} */ line) => line.length - line.trimStart().length;
  const own = indent(lines[index] ?? "");
  const opens = /^\s*\{\s*$/;
  const closes = /^\s*\},?\s*$/;
  if (opens.test(lines[index] ?? "")) {
    while (to < lines.length - 1 && !(closes.test(lines[to]) && indent(lines[to]) === own)) to += 1;
  } else {
    // Look a few lines up for the brace that opens this item; an item is never longer than this.
    for (let i = index - 1; i >= Math.max(0, index - 12); i -= 1) {
      if (closes.test(lines[i])) break;
      if (!opens.test(lines[i]) || indent(lines[i]) >= own) continue;
      const end = lines.findIndex((line, j) => j >= index && closes.test(line) && indent(line) === indent(lines[i]));
      if (end >= 0 && end - i <= 12) {
        from = i;
        to = end;
      }
      break;
    }
  }
  while (from > 0 && /^\s*\/\//.test(lines[from - 1])) from -= 1;
  return lines.slice(from, to + 1).join("\n");
}
