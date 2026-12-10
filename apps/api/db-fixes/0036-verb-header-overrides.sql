-- Verb headers the import garbled, which paradigm.ts and paradigm.rs papered
-- over with hard-coded HEADER_OVERRIDES entries. The headers are repaired here
-- so the parser reads main_notes directly and the overrides can go.
--
--   loquor   "lŏquor, cātus (quūtus), lŏqui": cātus is a misread cūtus, and the
--            conjugation digit is missing. Written out in full as
--            lŏquor, lŏcūtus (lŏquūtus), 3 so the participle builds lŏcūtus sum.
--   punio    "pūnĭoor (in archaic form) poenĭo": the "or" is glued to the
--            lemma, so the header no longer opens with pūnĭo. The archaic form
--            is moved into the parenthesis after the lemma, and the alternate
--            perfect into a parenthesis (the override showed īvi only).
--   ostendo  "ostendo, di, sum, and tum (...)": the conjugation digit was lost
--            before the parenthesis. The alternate supine goes in a parenthesis:
--            ostendo, di, sum (and tum), 3.
--
-- Only main_notes changes; raw_json keeps the import as it was.
--
-- Each statement only touches a row that still has the error, so re-running
-- changes nothing.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0036-verb-header-overrides.sql [--db <path>]

UPDATE entries
SET main_notes = 'lŏquor, lŏcūtus (lŏquūtus), 3, lŏqui' || substr(main_notes, length('lŏquor, cātus (quūtus), lŏqui') + 1)
WHERE entry_key = 'loquor' AND main_notes LIKE 'lŏquor, cātus (quūtus), lŏqui%';

UPDATE entries
SET main_notes = 'pūnĭo (in archaic form poenĭo), īvi (or ii),' || substr(main_notes, length('pūnĭoor (in archaic form) poenĭo, īvi or ii,') + 1)
WHERE entry_key = 'punio' AND main_notes LIKE 'pūnĭoor (in archaic form) poenĭo, īvi or ii,%';

UPDATE entries
SET main_notes = 'ostendo, di, sum (and tum), 3 (' || substr(main_notes, length('ostendo, di, sum, and tum (') + 1)
WHERE entry_key = 'ostendo' AND main_notes LIKE 'ostendo, di, sum, and tum (%';
