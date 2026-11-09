/**
 * Word gloss icons live in `future-assets/`. SVG files are often named in English;
 * Latin `entry_key` → basename mapping is in `word-gloss-icon-map.json`.
 */
import { svgSlugForWordKey } from "./word-gloss-icon-resolve.ts";

function prepareWordGlossIcon(svg: string): string {
  return svg
    .replace(/\s*role="img"/, "")
    .replace(/\s*<title>[\s\S]*?<\/title>/, "")
    .replace("<svg ", '<svg class="word-gloss-icon" aria-hidden="true" ')
    .replace(/width="24" height="24"/, 'width="56" height="56"');
}

const iconSources = import.meta.glob<string>("../future-assets/**/*.svg", {
  query: "?raw",
  import: "default",
  eager: true,
});

const ICONS_BY_SLUG: Record<string, string> = {};
const ICON_SLUGS = new Set<string>();
for (const [path, svg] of Object.entries(iconSources)) {
  const match = /\/future-assets\/(.+)\.svg$/.exec(path);
  if (!match || typeof svg !== "string") continue;
  const slug = match[1];
  ICON_SLUGS.add(slug);
  ICONS_BY_SLUG[slug] = prepareWordGlossIcon(svg);
}

export { svgSlugForWordKey };

/** Inline SVG markup for dictionary gloss decorations, if any. */
export function wordGlossIconHtml(wordKey: string, gloss?: string | null): string | null {
  const slug = svgSlugForWordKey(wordKey, ICON_SLUGS, gloss);
  if (!slug) return null;
  return ICONS_BY_SLUG[slug] ?? null;
}
