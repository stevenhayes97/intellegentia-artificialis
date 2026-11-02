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
  return out;
}

export function formatRomanOfTotal(current: number, total: number): string | null {
  const left = formatRomanNumeral(current);
  const right = formatRomanNumeral(total);
  return left && right ? `${left} of ${right}` : null;
}

export function formatRomanRange(low: number, high: number): string | null {
  const left = formatRomanNumeral(low);
  const right = formatRomanNumeral(high);
  return left && right ? `${left} to ${right}` : null;
}
