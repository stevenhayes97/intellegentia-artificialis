/** Matches a run of Roman numeral letters (classical subset used in this app). */
const ROMAN_LETTERS = /[ivxlcdm]+/gi;

function isLatinMacronLetter(char: string | undefined): boolean {
  if (!char) return false;
  return /[āēīōūĀĒĪŌŪ]/u.test(char);
}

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
  return text.replace(ROMAN_LETTERS, (letters, offset, whole) => {
    const after = whole[offset + letters.length];
    if (isLatinMacronLetter(after)) return letters;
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
