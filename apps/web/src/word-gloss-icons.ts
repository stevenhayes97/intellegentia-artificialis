/**
 * Word gloss icons live in `future-assets/`. The SVG basename is the default
 * dictionary key (e.g. `gladius.svg` → `#word/gladius`). Add overrides here
 * only when the file name does not match the lemma.
 */
const WORD_KEY_OVERRIDES: Record<string, string> = {
  // canis: "dog",
};

function prepareWordGlossIcon(svg: string): string {
  return svg
    .replace(/\s*role="img"/, "")
    .replace(/\s*<title>[\s\S]*?<\/title>/, "")
    .replace("<svg ", '<svg class="word-gloss-icon" aria-hidden="true" ')
    .replace(/width="24" height="24"/, 'width="56" height="56"');
}

const iconSources = import.meta.glob<string>("../future-assets/*.svg", {
  query: "?raw",
  import: "default",
  eager: true,
});

const ICONS_BY_SLUG: Record<string, string> = {};
for (const [path, svg] of Object.entries(iconSources)) {
  const match = /\/([^/]+)\.svg$/.exec(path);
  if (!match || typeof svg !== "string") continue;
  ICONS_BY_SLUG[match[1]] = prepareWordGlossIcon(svg);
}

function slugForWordKey(wordKey: string): string {
  const key = wordKey.toLowerCase();
  return WORD_KEY_OVERRIDES[key] ?? key;
}

/** Inline SVG markup for dictionary gloss decorations, if any. */
export function wordGlossIconHtml(wordKey: string): string | null {
  return ICONS_BY_SLUG[slugForWordKey(wordKey)] ?? null;
}
