import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  COUNCILS,
  COUNCIL_ERAS,
  EMPERORS,
  ERAS,
  PANTHEON,
  PANTHEON_SUMMARY,
  RANK_CATEGORIES,
  SECTIONS,
  TOPICS,
  erasFor,
  topicsFor,
} from "./src/roman-history.ts";

describe("roman history", () => {
  // Checks the sub-tabs in display order: the two topics, then the four eras each topic is split into.
  // The History page builds its tabs from these lists, so a missing or reordered entry changes the page.
  it("lists military and political ranks for every era", () => {
    assert.deepEqual(
      RANK_CATEGORIES.map((category) => category.id),
      ["military", "political"],
    );
    assert.deepEqual(
      ERAS.map((era) => era.id),
      ["kingdom", "republic", "early-empire", "late-empire"],
    );
    for (const category of RANK_CATEGORIES) {
      assert.deepEqual(Object.keys(category.ranks).sort(), ERAS.map((era) => era.id).sort(), category.id);
      for (const era of ERAS) {
        assert.ok(category.ranks[era.id].length >= 4, `${category.id}/${era.id} has fewer than four ranks`);
      }
    }

    const republic = RANK_CATEGORIES.find((category) => category.id === "political")?.ranks.republic ?? [];
    const consul = republic.find((rank) => rank.latin === "cōnsul");
    assert.ok(consul);
    assert.equal(consul.english, "Consul");
    assert.ok(republic.some((rank) => rank.latin === "tribūnus plēbis" && rank.english === "Tribune of the plebs"));
  });

  // Checks every rank is well formed: Latin, English, and description all present, no padding, no em dashes
  // (the UI text rule), and no Latin title twice in one era, since the table keys its rows by the Latin title.
  it("keeps every rank well formed", () => {
    for (const era of ERAS) {
      for (const field of ["title", "dates", "summary"] as const) {
        assert.ok(era[field].trim() === era[field] && era[field].length > 0, `${era.id}.${field}`);
        assert.ok(!era[field].includes("—"), `${era.id}.${field} has an em dash`);
      }
    }
    for (const category of RANK_CATEGORIES) {
      assert.ok(!category.title.includes("—"));
      for (const era of ERAS) {
        const seen = new Set<string>();
        for (const rank of category.ranks[era.id]) {
          const where = `${category.id}/${era.id}/${rank.latin}`;
          assert.ok(!seen.has(rank.latin), `duplicate ${where}`);
          seen.add(rank.latin);
          for (const field of ["latin", "english", "about"] as const) {
            const value = rank[field];
            assert.ok(value.length > 0 && value === value.trim(), `${where}.${field} is empty or padded`);
            assert.ok(!value.includes("—"), `${where}.${field} has an em dash`);
          }
          // Latin titles are plain words with macrons: no stray English or punctuation.
          assert.match(rank.latin, /^[A-Za-zāēīōūȳĀĒĪŌŪ]+( [A-Za-zāēīōūȳĀĒĪŌŪ]+)*$/, where);
          assert.match(rank.about, /[.!?]$/, `${where}.about should end with a full stop`);
        }
      }
    }
  });

  // Checks the Emperors topic: a third tab after the ranks, covering only the two imperial eras, from Augustus to
  // Romulus Augustulus, each emperor once, in order of accession, with a reign and a one-sentence summary.
  it("lists the emperors of the imperial eras", () => {
    assert.deepEqual(
      topicsFor("roman").map((topic) => topic.id),
      ["military", "political", "emperors", "pantheon"],
    );
    assert.deepEqual(
      erasFor("emperors").map((era) => era.id),
      ["early-empire", "late-empire"],
    );
    assert.deepEqual(erasFor("military"), ERAS);

    const all = [...EMPERORS["early-empire"], ...EMPERORS["late-empire"]];
    assert.equal(all[0].name, "Augustus");
    assert.equal(all[0].reign, "27 BC to AD 14");
    assert.equal(all.at(-1)?.name, "Romulus Augustulus");
    assert.equal(EMPERORS["late-empire"][0].name, "Diocletian");

    const seen = new Set<string>();
    let lastStart = -27;
    for (const emperor of all) {
      assert.ok(!seen.has(emperor.name), `duplicate ${emperor.name}`);
      seen.add(emperor.name);
      for (const field of ["name", "reign", "about"] as const) {
        const value = emperor[field];
        assert.ok(value.length > 0 && value === value.trim(), `${emperor.name}.${field} is empty or padded`);
        assert.ok(!value.includes("—"), `${emperor.name}.${field} has an em dash`);
      }
      assert.match(emperor.reign, /^(27 BC to AD 14|\d{2,3}( to \d{2,3})?(, (East|West))?)$/, `${emperor.name} reign`);
      assert.match(emperor.about, /^[^.!?]+([.!?][^ ][^.!?]*)*[.!?]$/, `${emperor.name} should be one sentence`);
      const start = emperor.name === "Augustus" ? -27 : Number(emperor.reign.match(/^\d+/)?.[0]);
      assert.ok(start >= lastStart, `${emperor.name} is out of order`);
      lastStart = start;
      // After 395 the empire had two courts, so each reign says which half.
      assert.equal(/, (East|West)$/.test(emperor.reign), start >= 395, `${emperor.name} East or West`);
    }
  });

  // Checks the Pantheon topic: no era tabs, the twelve great gods first (Livy 22.10), each god once and well formed,
  // and a Greek name only where there is one.
  it("lists the gods with what they were patrons of and their Greek names", () => {
    assert.deepEqual(erasFor("pantheon"), []);
    assert.deepEqual(
      PANTHEON.slice(0, 12).map((god) => god.english),
      [
        "Jupiter",
        "Juno",
        "Neptune",
        "Minerva",
        "Mars",
        "Venus",
        "Apollo",
        "Diana",
        "Vulcan",
        "Vesta",
        "Mercury",
        "Ceres",
      ],
    );
    const greek = (english: string) => PANTHEON.find((god) => god.english === english)?.greek;
    assert.equal(greek("Jupiter"), "Zeus");
    assert.equal(greek("Minerva"), "Athena");
    assert.ok(PANTHEON.some((god) => god.english === "Janus"));
    assert.equal(greek("Janus"), undefined);

    assert.ok(!PANTHEON_SUMMARY.includes("—"));
    const seen = new Set<string>();
    for (const god of PANTHEON) {
      assert.ok(!seen.has(god.latin), `duplicate ${god.latin}`);
      seen.add(god.latin);
      for (const value of [god.latin, god.english, god.patron, ...(god.greek === undefined ? [] : [god.greek])]) {
        assert.ok(value.length > 0 && value === value.trim(), `${god.latin} has an empty or padded field`);
        assert.ok(!value.includes("—"), `${god.latin} has an em dash`);
      }
      assert.match(god.latin, /^[A-Za-zāēīōūȳĀĒĪŌŪ]+( [A-Za-zāēīōūȳĀĒĪŌŪ]+)*$/, god.latin);
      assert.match(god.patron, /[.]$/, `${god.latin}.patron should end with a full stop`);
    }
  });

  // Checks the page's top-level tabs: Roman history first, then Christian history, with every topic in one of them.
  it("splits the page into Roman and Christian history", () => {
    assert.deepEqual(
      SECTIONS.map((section) => section.title),
      ["Roman history", "Christian history"],
    );
    assert.deepEqual(
      topicsFor("christian").map((topic) => topic.id),
      ["councils", "popes"],
    );
    assert.deepEqual(
      SECTIONS.flatMap((section) => topicsFor(section.id)),
      TOPICS,
    );
    for (const section of SECTIONS) assert.ok(!section.lede.includes("—"));
  });

  // Checks the councils: all twenty-one of the Catholic count, each once, in order, well formed, and inside the dates
  // of the era tab they are listed under.
  it("lists the twenty-one ecumenical councils in order", () => {
    assert.deepEqual(erasFor("councils"), COUNCIL_ERAS);
    assert.deepEqual(
      COUNCIL_ERAS.map((era) => COUNCILS[era.id].length),
      [8, 9, 4],
    );
    const seen = new Set<string>();
    let lastEnd = 0;
    for (const era of COUNCIL_ERAS) {
      for (const field of ["title", "dates", "summary"] as const) assert.ok(!era[field].includes("—"));
      const years = COUNCILS[era.id].map((council) => council.dates.split(" to ").map(Number));
      assert.equal(era.dates, `${years[0][0]} to ${years.at(-1)?.at(-1)}`, `${era.id} dates`);
      for (const council of COUNCILS[era.id]) {
        assert.ok(!seen.has(council.latin), `duplicate ${council.latin}`);
        seen.add(council.latin);
        for (const field of ["latin", "english", "dates", "about"] as const) {
          const value = council[field];
          assert.ok(value.length > 0 && value === value.trim(), `${council.latin}.${field} is empty or padded`);
          assert.ok(!value.includes("—"), `${council.latin}.${field} has an em dash`);
        }
        assert.match(council.latin, /^Concilium( [A-Za-zāēīōūȳĀĒĪŌŪ]+){1,2}$/);
        assert.match(council.dates, /^\d{3,4}( to \d{3,4})?$/, `${council.latin} dates`);
        assert.match(council.about, /[.]$/, `${council.latin}.about should end with a full stop`);
        const [start, end = start] = council.dates.split(" to ").map(Number);
        assert.ok(start > lastEnd && end >= start, `${council.latin} is out of order`);
        lastEnd = end;
      }
    }
  });
});
