-- Verb headers the import garbled. Each repair changes only the damaged text and
-- keeps the rest of main_notes as Lewis & Short print it.
--
--   loquor  "cātus" is a misread "cūtus" (lŏquor, cūtus (quūtus), lŏqui). The parser
--           then reads "lŏquor, cūtus" and builds the same table, but the word page
--           would show that clause instead of lŏquor, lŏcūtus, 3, so loquor keeps its
--           HEADER_OVERRIDES entry.
--   punio   "pūnĭoor" glues "or" to the lemma; a space restores "pūnĭo or (in
--           archaic form) poenĭo". The parser still cannot read that header, so
--           punio keeps its HEADER_OVERRIDES entry.
--
-- Only main_notes changes; senses and raw_json stay as imported.
--
-- Each statement only touches a row that still has the error, so re-running
-- changes nothing.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0036-verb-header-overrides.sql [--db <path>]

UPDATE entries
SET main_notes = replace(main_notes, 'lŏquor, cātus (quūtus),', 'lŏquor, cūtus (quūtus),')
WHERE entry_key = 'loquor' AND main_notes LIKE 'lŏquor, cātus (quūtus),%';

UPDATE entries
SET main_notes = replace(main_notes, 'pūnĭoor (in archaic form) poenĭo,', 'pūnĭo or (in archaic form) poenĭo,')
WHERE entry_key = 'punio' AND main_notes LIKE 'pūnĭoor (in archaic form) poenĭo,%';
