import { dictionaryDb } from "./db.ts";
import { displayHeadword, displayLatin, ijKeyVariants, normalizeSearch } from "./latin.ts";
import { paradigmTableFromEntry } from "./paradigm-lookup.ts";
import {
  classifyPart,
  conjugationTable,
  declensionTable,
  adjectivePrincipalClause,
  parseVerbHeader,
  type ParadigmTable,
  type WordClass,
} from "./paradigm.ts";

export type SenseNode = {
  path: string;
  text: string;
  children: SenseNode[];
};

export type WordDetail = {
  ok: true;
  word: {
    key: string;
    headword: string;
    principal: string | null;
    partOfSpeech: string | null;
    class: WordClass;
    gender: string | null;
    declension: number | null;
    conjugation: number | null;
    gloss: string | null;
  };
  table: ParadigmTable | null;
  customDefinition: Array<{ rank: number; text: string }>;
  customSentence: { latin: string; english: string } | null;
  lewisShort: SenseNode[];
};

type EntryRow = {
  entry_key: string;
  part_of_speech: string | null;
  title_orthography: string | null;
  title_genitive: string | null;
  declension: number | null;
  gender: string | null;
  main_notes: string | null;
};

const entryByKey = dictionaryDb.prepare(`
  SELECT entry_key, part_of_speech, title_orthography, title_genitive,
         declension, gender, main_notes
  FROM entries
  WHERE entry_key = ?
`);

const keysByFold = dictionaryDb.prepare(`
  SELECT entry_key
  FROM entries
  WHERE entry_key = ? COLLATE NOCASE
`);

const definitionsByKey = dictionaryDb.prepare(`
  SELECT rank, definition
  FROM curated_definitions
  WHERE entry_key = ?
  ORDER BY rank
`);

const sentenceByKey = dictionaryDb.prepare(`
  SELECT latin, english
  FROM curated_sentences
  WHERE entry_key = ?
`);

const sensesByKey = dictionaryDb.prepare(`
  SELECT sense_id, parent_sense_id, path, sense_text
  FROM senses
  WHERE entry_key = ?
  ORDER BY sort_key
`);

export function loadWord(rawKey: string): WordDetail | null {
  const entry = findEntry(rawKey.trim());
  if (!entry) return null;

  const className = classifyPart(entry.part_of_speech);
  const orthography = blankToNull(entry.title_orthography);
  const genitive = blankToNull(entry.title_genitive);
  const header = className === "verb" ? parseVerbHeader(entry.main_notes, entry.entry_key) : null;
  const definitions = definitionsByKey.all(entry.entry_key) as Array<{ rank: number; definition: string }>;
  const sentence = sentenceByKey.get(entry.entry_key) as { latin: string; english: string } | undefined;
  const gloss = definitions.find((item) => item.rank === 1)?.definition ?? null;

  const principalRaw =
    (className === "noun" || className === "adjective") && orthography && genitive
      ? `${orthography}, ${genitive}`
      : className === "verb" && header
        ? header.clause
        : className === "adjective"
          ? adjectivePrincipalClause(entry.main_notes, entry.entry_key, asInt(entry.declension))
          : null;
  const principal = principalRaw ? displayLatin(principalRaw) : null;

  let table =
    className === "verb"
      ? conjugationTable(header)
      : declensionTable({
          className,
          declension: asInt(entry.declension),
          gender: blankToNull(entry.gender),
          orthography,
          genitive,
          mainNotes: entry.main_notes,
          key: entry.entry_key,
        });
  if (!table && className === "noun") {
    table = paradigmTableFromEntry(entry);
  }

  return {
    ok: true,
    word: {
      key: entry.entry_key,
      headword: displayHeadword(entry.entry_key, orthography),
      principal,
      partOfSpeech: blankToNull(entry.part_of_speech),
      class: className,
      gender: blankToNull(entry.gender),
      declension: asInt(entry.declension),
      conjugation: header?.conjugation ?? null,
      gloss,
    },
    table: displayParadigmTable(table),
    customDefinition: definitions.map((item) => ({ rank: item.rank, text: item.definition })),
    customSentence: sentence
      ? { latin: displayLatin(sentence.latin), english: sentence.english }
      : null,
    lewisShort: senseTree(sensesByKey.all(entry.entry_key) as SenseRow[]),
  };
}

function findEntry(key: string): EntryRow | null {
  if (!key) return null;
  const exact = entryByKey.get(key) as EntryRow | undefined;
  if (exact) return exact;

  for (const variant of ijKeyVariants(normalizeSearch(key))) {
    const alternate = entryByKey.get(variant) as EntryRow | undefined;
    if (alternate) return alternate;
  }

  const folded = keysByFold.all(key) as Array<{ entry_key: string }>;
  if (folded.length !== 1) return null;
  return (entryByKey.get(folded[0].entry_key) as EntryRow | undefined) ?? null;
}

type SenseRow = {
  sense_id: number;
  parent_sense_id: number | null;
  path: string;
  sense_text: string | null;
};

type LinkedSense = SenseNode & { id: number; parent: number | null };

function senseTree(rows: SenseRow[]): SenseNode[] {
  const nodes = new Map<number, LinkedSense>();
  for (const row of rows) {
    nodes.set(row.sense_id, {
      id: row.sense_id,
      parent: row.parent_sense_id,
      path: row.path,
      text: row.sense_text ?? "",
      children: [],
    });
  }

  const roots: LinkedSense[] = [];
  for (const row of rows) {
    const node = nodes.get(row.sense_id);
    if (!node) continue;
    const parent = node.parent == null ? undefined : nodes.get(node.parent);
    if (parent) parent.children.push(node);
    else roots.push(node);
  }

  return prune(roots);
}

function prune(nodes: LinkedSense[]): SenseNode[] {
  const kept: SenseNode[] = [];
  for (const node of nodes) {
    const children = prune(node.children as LinkedSense[]);
    if (!node.text.trim()) {
      kept.push(...children);
      continue;
    }
    kept.push({ path: node.path, text: node.text, children });
  }
  return kept;
}

function blankToNull(value: string | null): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed || null;
}

function asInt(value: number | null): number | null {
  return typeof value === "number" && Number.isInteger(value) ? value : null;
}

function displayParadigmTable(table: ParadigmTable | null): ParadigmTable | null {
  if (!table) return null;
  return {
    ...table,
    rows: table.rows.map((row) => ({
      ...row,
      cells: row.cells.map((cell) => displayLatin(cell)),
    })),
  };
}
