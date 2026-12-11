import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PRAYERS, prayerById, prayerLabel } from "./src/prayers.ts";

describe("prayers", () => {
  // Checks the list of prayers in dropdown order, their bilingual labels, and the start of each Latin and English text.
  // The prayers page reads from this list, and a wrong id or text would break links or show the wrong prayer.
  it("lists common prayers with bilingual labels", () => {
    assert.deepEqual(
      PRAYERS.map((prayer) => prayer.id),
      [
        "signum-crucis",
        "pater-noster",
        "ave-maria",
        "gloria-patri",
        "symbolum-apostolorum",
        "oratio-fatimae",
        "salve-regina",
        "memorare",
        "angelus",
        "regina-caeli",
        "angele-dei",
        "sancte-michael",
        "anima-christi",
        "benedic-domine",
        "requiem-aeternam",
        "gloria-in-excelsis",
        "agnus-dei",
        "veni-creator-spiritus",
      ],
    );

    const pater = prayerById("pater-noster");
    assert.ok(pater);
    assert.equal(prayerLabel(pater), "Pater noster (Our Father)");

    const gloria = prayerById("gloria-in-excelsis");
    assert.ok(gloria);
    assert.equal(prayerLabel(gloria), "Gloria (Glory to God)");
    assert.match(gloria.latinText, /^Gloria in excelsis Deo/);

    const gloryBe = prayerById("gloria-patri");
    assert.ok(gloryBe);
    assert.equal(prayerLabel(gloryBe), "Doxology (Glory be)");
    assert.match(gloryBe.latinText, /^Gloria Patri/);
    assert.match(gloryBe.englishText, /^Glory be to the Father/);

    const veni = prayerById("veni-creator-spiritus");
    assert.ok(veni);
    assert.equal(prayerLabel(veni), "Veni, Creator Spiritus (Come, Holy Spirit)");
    assert.match(veni.latinText, /^Veni, Creator Spiritus/);
    assert.match(veni.englishText, /^Come, Holy Spirit, Creator blest/);

    const ave = prayerById("ave-maria");
    assert.ok(ave);
    assert.equal(prayerLabel(ave), "Ave Maria (Hail Mary)");
    assert.match(ave.latinText, /^Ave Maria, gratia plena/);
    assert.match(ave.englishText, /^Hail Mary, full of grace/);

    const creed = prayerById("symbolum-apostolorum");
    assert.ok(creed);
    assert.equal(prayerLabel(creed), "Symbolum Apostolorum (Apostles' Creed)");
    assert.match(creed.latinText, /^Credo in Deum Patrem omnipotentem/);
    assert.match(creed.englishText, /^I believe in God, the Father almighty/);
  });

  // Checks every entry is well formed: unique kebab-case ids, both titles and texts present, no blank or padded lines,
  // and no em dashes (the UI text rule). A slip in any one prayer would show up as a broken or untidy page.
  it("keeps every prayer well formed", () => {
    const ids = new Set<string>();
    for (const prayer of PRAYERS) {
      assert.match(prayer.id, /^[a-z]+(-[a-z]+)*$/, prayer.id);
      assert.ok(!ids.has(prayer.id), `duplicate id ${prayer.id}`);
      ids.add(prayer.id);
      assert.equal(prayerById(prayer.id), prayer);

      for (const field of ["latinTitle", "englishTitle", "latinText", "englishText"] as const) {
        const value = prayer[field];
        assert.ok(value.trim().length > 0, `${prayer.id}.${field} is empty`);
        assert.ok(!value.includes("—"), `${prayer.id}.${field} has an em dash`);
        for (const line of value.split("\n")) {
          assert.ok(line.length > 0 && line === line.trim(), `${prayer.id}.${field} has a blank or padded line`);
        }
      }
    }
    assert.equal(prayerById("no-such-prayer"), undefined);
  });
});
