import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { dictionaryDb } from "./dictionary/db.ts";
import {
  macronViolationsForGeneratedDegrees,
  macronViolationsForGeneratedParadigm,
  type DictionaryEntryRow,
  unmarkedParadigmTableFromEntry,
} from "./dictionary/paradigm-macron.ts";
import { loadWord } from "./dictionary/word.ts";

// The full sweep of the dictionary's generated tables for lost macrons, shared by the
// paradigm-macron-sweep-N.test.ts files. Building every word page is the slowest thing the tests
// do, and the runner gives each file its own process, so each file checks one part of the entries
// and builds each page once for both checks. To change the number of parts, add or remove files.

export const SWEEP_PARTS = 4;

export function sweepParadigmMacrons(part: number): void {
  describe(`every code-generated paradigm table, part ${part + 1} of ${SWEEP_PARTS}`, () => {
    let tables = 0;
    let degrees = 0;
    const tableViolations: string[] = [];
    const degreeViolations: string[] = [];

    before(() => {
      const entries = dictionaryDb.prepare(`
        SELECT entry_key, part_of_speech, title_orthography, title_genitive, declension, gender, main_notes
        FROM entries
        WHERE rowid % ${SWEEP_PARTS} = ${part}
      `);
      for (const row of entries.iterate() as Iterable<DictionaryEntryRow>) {
        const loaded = loadWord(row.entry_key);
        if (loaded?.table && unmarkedParadigmTableFromEntry(row)) {
          tables += 1;
          const [violation] = macronViolationsForGeneratedParadigm(row, loaded.table);
          if (violation) tableViolations.push(`${row.entry_key}: ${violation.message}`);
        }
        if (loaded?.degrees) {
          degrees += 1;
          const [violation] = macronViolationsForGeneratedDegrees(row, loaded.degrees);
          if (violation) degreeViolations.push(`${row.entry_key}: ${violation.message}`);
        }
      }
    });

    // Checks every generated declension and conjugation table in this part of the dictionary for lost macrons and for differences from what loadWord returns.
    // Sample words can miss rare patterns, and a full sweep finds any entry where macrons are dropped.
    it("preserves macrons and matches loadWord() for all declension and conjugation tables", () => {
      assert.deepEqual(tableViolations.slice(0, 5), []);
      assert.ok(tables > 5_000, `expected thousands of generated tables, got ${tables}`);
    });

    // Checks every adjective degree table in this part of the dictionary is served exactly as generated, with macrons.
    // Comparative and superlative tables are built separately, so they need their own full sweep.
    it("ships adjective degree tables exactly as generated, with macrons", () => {
      assert.deepEqual(degreeViolations.slice(0, 5), []);
      assert.ok(degrees > 100, `expected many adjective degree tables, got ${degrees}`);
    });
  });
}
