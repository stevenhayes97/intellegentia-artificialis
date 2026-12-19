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
        "symbolum-nicaenum",
        "oratio-fatimae",
        "salve-regina",
        "memorare",
        "angelus",
        "regina-caeli",
        "ave-regina-caelorum",
        "alma-redemptoris-mater",
        "sub-tuum-praesidium",
        "angele-dei",
        "sancte-michael",
        "anima-christi",
        "benedic-domine",
        "agimus-tibi-gratias",
        "requiem-aeternam",
        "proficiscere",
        "gloria-in-excelsis",
        "sanctus",
        "agnus-dei",
        "domine-non-sum-dignus",
        "veni-creator-spiritus",
        "veni-sancte-spiritus",
        "o-salutaris-hostia",
        "tantum-ergo",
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
    assert.equal(prayerLabel(veni), "Veni, Creator Spiritus (Come, Creator Spirit)");
    assert.match(veni.latinText, /^Veni, Creator Spiritus/);
    assert.match(veni.englishText, /^Come, Holy Spirit, Creator blest/);

    // "Come, Holy Spirit" names the short prayer Veni, Sancte Spiritus, not the hymn above.
    const veniSancte = prayerById("veni-sancte-spiritus");
    assert.ok(veniSancte);
    assert.equal(prayerLabel(veniSancte), "Veni, Sancte Spiritus (Come, Holy Spirit)");
    assert.match(veniSancte.latinText, /^Veni, Sancte Spiritus,\nreple tuorum corda fidelium/);

    const nicene = prayerById("symbolum-nicaenum");
    assert.ok(nicene);
    assert.equal(prayerLabel(nicene), "Symbolum Nicaenum (Nicene Creed)");
    assert.match(nicene.latinText, /^Credo in unum Deum,/);
    assert.match(nicene.latinText, /qui ex Patre Filioque procedit\./);
    assert.match(nicene.englishText, /^I believe in one God,/);

    const sub = prayerById("sub-tuum-praesidium");
    assert.ok(sub);
    assert.equal(prayerLabel(sub), "Sub tuum praesidium (We fly to thy protection)");
    assert.match(sub.latinText, /^Sub tuum praesidium confugimus,\nsancta Dei Genetrix\./);

    const sanctus = prayerById("sanctus");
    assert.ok(sanctus);
    assert.match(sanctus.latinText, /^Sanctus, Sanctus, Sanctus Dominus Deus Sabaoth\./);
    assert.match(sanctus.englishText, /^Holy, Holy, Holy Lord God of hosts\./);

    // The commendation of the dying from the Church's rite (Ordo Unctionis Infirmorum, 1972, no. 146).
    const proficiscere = prayerById("proficiscere");
    assert.ok(proficiscere);
    assert.equal(prayerLabel(proficiscere), "Proficiscere, anima christiana (Prayer of Commendation)");
    assert.match(
      proficiscere.latinText,
      /^Proficiscere, anima christiana, de hoc mundo,\nin nomine Dei Patris omnipotentis/,
    );
    assert.match(proficiscere.latinText, /cum sancto Ioseph\net omnibus Angelis et Sanctis Dei\.$/);
    assert.match(proficiscere.englishText, /^Go forth, Christian soul, from this world,/);

    const tantum = prayerById("tantum-ergo");
    assert.ok(tantum);
    assert.match(tantum.latinText, /^Tantum ergo Sacramentum\nveneremur cernui:/);

    // No two prayers share an English title, so every dropdown label is unambiguous.
    const englishTitles = PRAYERS.map((prayer) => prayer.englishTitle);
    assert.equal(new Set(englishTitles).size, englishTitles.length);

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
