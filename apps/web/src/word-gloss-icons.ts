import gladiusSvg from "../future-assets/gladius.svg?raw";

function prepareWordGlossIcon(svg: string): string {
  return svg
    .replace(/\s*role="img"/, "")
    .replace(/\s*<title>[\s\S]*?<\/title>/, "")
    .replace("<svg ", '<svg class="word-gloss-icon" aria-hidden="true" ')
    .replace(/width="24" height="24"/, 'width="56" height="56"');
}

const ICONS_BY_KEY: Record<string, string> = {
  gladius: prepareWordGlossIcon(gladiusSvg),
};

/** Inline SVG markup for dictionary gloss decorations, if any. */
export function wordGlossIconHtml(wordKey: string): string | null {
  return ICONS_BY_KEY[wordKey.toLowerCase()] ?? null;
}
