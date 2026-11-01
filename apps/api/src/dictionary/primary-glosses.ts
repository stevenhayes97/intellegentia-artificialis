/** Headline glosses at the start of the curated list (e.g. imperium: command, empire). */
export const PRIMARY_GLOSS_MAX_LENGTH = 40;

export type RankedDefinition = { rank: number; definition: string };

export function isPrimaryGlossLine(definition: string): boolean {
  const text = definition.trim();
  return text.length > 0 && text.length <= PRIMARY_GLOSS_MAX_LENGTH && !text.includes(",");
}

/** Consecutive ranks from 1 while each line is a short headline gloss (no comma, within length). */
export function primaryGlossParts(ranked: RankedDefinition[]): string[] {
  const byRank = new Map<number, string>();
  for (const row of ranked) {
    if (!Number.isInteger(row.rank) || row.rank < 1) continue;
    const text = row.definition.trim();
    if (text) byRank.set(row.rank, text);
  }

  const parts: string[] = [];
  for (let rank = 1; ; rank += 1) {
    const text = byRank.get(rank);
    if (text === undefined || !isPrimaryGlossLine(text)) break;
    parts.push(text);
  }
  return parts;
}

export function primaryGlossText(ranked: RankedDefinition[]): string | null {
  const parts = primaryGlossParts(ranked);
  return parts.length > 0 ? parts.join(", ") : null;
}
