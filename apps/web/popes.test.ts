import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { POPES, POPE_ERAS } from "./src/popes.ts";
import { erasFor } from "./src/roman-history.ts";

const allPopes = POPE_ERAS.flatMap((era) => POPES[era.id]);

/** Every year in a reign or an era's dates, in the order written. */
function yearsIn(text: string): number[] {
  return (text.match(/\d+/g) ?? []).map(Number);
}

describe("popes", () => {
  // Checks the list is complete: the Holy See counts 267 pontificates, Benedict IX's three among them.
  it("lists every pontificate from Peter to Leo XIV", () => {
    assert.deepEqual(erasFor("popes"), POPE_ERAS);
    assert.deepEqual(Object.keys(POPES), [...POPE_ERAS.map((era) => era.id)]);
    assert.equal(allPopes.length, 267);
    assert.equal(allPopes[0].name, "Peter");
    assert.equal(allPopes.at(-1)?.name, "Leo XIV");
    assert.equal(allPopes.filter((pope) => pope.name === "Benedict IX").length, 3);
    // The page keys its rows by name and years.
    assert.equal(new Set(allPopes.map((pope) => `${pope.name}, ${pope.years}`)).size, 267);
  });

  // Checks regnal numbers run without gaps, which would show a skipped pope. The known gaps are antipopes (or, for
  // John XX, a miscount), and Felix II, Alexander V, Boniface VII, Benedict X, and John XVI are left out as antipopes.
  it("skips only the numbers of antipopes and miscounts", () => {
    const values: Record<string, number> = { I: 1, V: 5, X: 10 };
    const fromRoman = (roman: string) =>
      [...roman].reduce((sum, digit, i) => {
        const value = values[digit];
        return sum + (value < (values[roman[i + 1]] ?? 0) ? -value : value);
      }, 0);
    const lastNumber = new Map<string, number>();
    const skipped: string[] = [];
    for (const pope of allPopes) {
      const [, base, roman] = pope.name.match(/^(.+?)(?: ([IVX]+))?(?: \(.+\))?$/) ?? [];
      const number = roman ? fromRoman(roman) : 1;
      const last = lastNumber.get(base) ?? 0;
      if (pope.name !== "Benedict IX" || last !== 9) {
        for (let missing = last + 1; missing < number; missing += 1) skipped.push(`${base} ${missing}`);
        assert.ok(number > last, `${pope.name} is out of order`);
      }
      lastNumber.set(base, number);
    }
    // Deusdedit is also Adeodatus I, and Marinus I and II are sometimes miscounted as Martin II and III.
    assert.deepEqual(skipped.sort(), [
      "Adeodatus 1",
      "Alexander 5",
      "Benedict 10",
      "Boniface 7",
      "Felix 2",
      "John 16",
      "John 20",
      "Martin 2",
      "Martin 3",
    ]);
  });

  // Checks each entry is well formed, and that the reigns run in order and inside the dates of their era tab.
  it("keeps every pope well formed, in order, and in the right era", () => {
    let lastStart = 0;
    for (const era of POPE_ERAS) {
      for (const field of ["title", "dates", "summary"] as const) assert.ok(!era[field].includes("—"), era.id);
      const popes = POPES[era.id];
      const dates = yearsIn(era.dates);
      if (popes[0].name !== "Peter") assert.equal(yearsIn(popes[0].years)[0], dates[0], `${era.id} start`);
      if (era !== POPE_ERAS.at(-1))
        assert.equal(yearsIn(popes.at(-1)?.years ?? "").at(-1), dates.at(-1), `${era.id} end`);

      for (const pope of popes) {
        for (const value of [
          pope.name,
          pope.years,
          pope.from,
          ...(pope.birthName === undefined ? [] : [pope.birthName]),
        ]) {
          assert.ok(value.length > 0 && value === value.trim(), `${pope.name} has an empty or padded field`);
          assert.ok(!value.includes("—"), `${pope.name} has an em dash`);
        }
        assert.match(pope.years, /^(until )?\d+( or \d+)?( to (today|\d+( or \d+)?))?$/, `${pope.name} years`);
        const start = yearsIn(pope.years)[0];
        assert.ok(start >= lastStart, `${pope.name} is out of order`);
        lastStart = start;
      }
    }
  });

  // Checks that every pope since 996, when new names became the custom, has a birth name.
  it("gives a birth name for every pope since Gregory V", () => {
    const later = allPopes.slice(allPopes.findIndex((pope) => pope.name === "Gregory V"));
    for (const pope of later) assert.ok(pope.birthName, `${pope.name} has no birth name`);
  });
});
