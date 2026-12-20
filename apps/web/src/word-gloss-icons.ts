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

/**
 * Each icon is its own small chunk, fetched only when a word page shows it, so the main bundle carries
 * just the list of names (about 200 icons would otherwise add ~140 kB to every first visit).
 */
const iconLoaders = import.meta.glob<string>("../future-assets/**/*.svg", {
  query: "?raw",
  import: "default",
});

const LOADERS_BY_SLUG = new Map<string, () => Promise<string>>();
for (const [path, load] of Object.entries(iconLoaders)) {
  const match = /\/future-assets\/(.+)\.svg$/.exec(path);
  if (match) LOADERS_BY_SLUG.set(match[1], load);
}
const ICON_SLUGS: ReadonlySet<string> = new Set(LOADERS_BY_SLUG.keys());
const loadedIcons = new Map<string, Promise<string | null>>();

export { svgSlugForWordKey };

/** Inline SVG markup for dictionary gloss decorations, or null when the word has none (or it failed to load). */
export function loadWordGlossIconHtml(wordKey: string, gloss?: string | null): Promise<string | null> {
  const slug = svgSlugForWordKey(wordKey, ICON_SLUGS, gloss);
  const load = slug ? LOADERS_BY_SLUG.get(slug) : undefined;
  if (!slug || !load) return Promise.resolve(null);
  let icon = loadedIcons.get(slug);
  if (!icon) {
    icon = load().then(
      (svg) => (typeof svg === "string" ? prepareWordGlossIcon(svg) : null),
      () => {
        loadedIcons.delete(slug);
        return null;
      },
    );
    loadedIcons.set(slug, icon);
  }
  return icon;
}
