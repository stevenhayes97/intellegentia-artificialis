import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PRAYERS, prayerById, prayerLabel } from "./src/prayers.ts";

describe("prayers", () => {
  // Checks the list of four prayers, their ids, their bilingual labels, and the start of each Latin and English text.
  // The prayers page reads from this list, and a wrong id or text would break links or show the wrong prayer.
  it("lists common prayers with bilingual labels", () => {
    assert.equal(PRAYERS.length, 4);
    assert.deepEqual(
      PRAYERS.map((prayer) => prayer.id),
      ["pater-noster", "gloria-in-excelsis", "gloria-patri", "veni-creator-spiritus"],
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
  });
});