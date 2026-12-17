/**
 * Matches a standalone run of Roman numeral letters: no letter or combining mark
 * (macron vowels included, precomposed or decomposed) directly before or after,
 * so `l` in `Irregular` and `i` in `-iō` or a decomposed `-ī` are left alone.
 */
const ROMAN_LETTERS = /(?<![\p{L}\p{M}])[ivxlcdm]+(?![\p{L}\p{M}])/giu;

function parseRomanToken(value: string): number | null {
  if (!/^[IVXLCDM]+$/.test(value)) return null;
  let remaining = value;
  let arabic = 0;
  for (const [amount, letters] of ROMAN_PAIRS) {
    while (remaining.startsWith(letters)) {
      arabic += amount;
      remaining = remaining.slice(letters.length);
    }
  }
  return remaining.length === 0 && arabic > 0 ? arabic : null;
}

/** Uppercase Roman numeral letter runs in UI copy (e.g. `iv` → `IV`, leaves `(-iō)` alone). */
export function normalizeRomanDisplay(text: string): string {
  return text.replace(ROMAN_LETTERS, (letters) => {
    const upper = letters.toUpperCase();
    return parseRomanToken(upper) !== null ? upper : letters;
  });
}

const ROMAN_PAIRS: readonly (readonly [number, string])[] = [
  [1000, "M"],
  [900, "CM"],
  [500, "D"],
  [400, "CD"],
  [100, "C"],
  [90, "XC"],
  [50, "L"],
  [40, "XL"],
  [10, "X"],
  [9, "IX"],
  [5, "V"],
  [4, "IV"],
  [1, "I"],
];

/** Positive integers up to 3999, for labels shown in the UI. */
export function formatRomanNumeral(value: number): string | null {
  if (!Number.isInteger(value) || value <= 0 || value > 3999) return null;
  let remaining = value;
  let out = "";
  for (const [amount, letters] of ROMAN_PAIRS) {
    while (remaining >= amount) {
      out += letters;
      remaining -= amount;
    }
  }
  return out.toUpperCase();
}

export function formatRomanOfTotal(current: number, total: number): string | null {
  const left = formatRomanNumeral(current);
  const right = formatRomanNumeral(total);
  return left && right ? normalizeRomanDisplay(`${left} of ${right}`) : null;
}

export function formatRomanRange(low: number, high: number): string | null {
  const left = formatRomanNumeral(low);
  const right = formatRomanNumeral(high);
  return left && right ? normalizeRomanDisplay(`${left} to ${right}`) : null;
}
