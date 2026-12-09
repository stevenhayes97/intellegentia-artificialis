-- Import errors found while building the flashcards, which showed these words
-- with wrong forms, declension, gender or part of speech (the word page did too).
--
-- Nouns:
--   via        filed as third declension (genitive "vium") and gender "F.m": the
--              genitive field held "ĭum" from a plural note. First declension, f.
--   lux        gender "M.m.f" (the import took the "m." of a note on Plautus'
--              usage first). Lewis & Short: lux, lūcis, f.
--   proconsul  genitive "is" was expanded against "prō-consul" to "proconsis".
--              Spelled out in full: prōconsŭlis.
--
-- Adjectives:
--   niger, piger  declined nigera, nigerum: with no header, the -er rule keeps the
--              e for -iger compounds (armiger, corniger), and these are not
--              compounds. A header with the feminine fragment (gra, grum) settles it.
--   celeber    "ēbris, ēbre" was expanded to celebebris, celebebre (the long ē of
--              the fragment does not match the short ĕ of the headword). Spelled out
--              in full: cĕlĕbris, cĕlĕbre.
--
-- Verbs:
--   absolvo    header "ab-solvo, vi, ūtum" gave absolvi, absolvutum. Spelled out:
--              solvi, sŏlūtum (as solvo).
--   occido2    (to fall, set) header "occĭdo, cĭdi, cāsum" gave ocidi, ocasum.
--              Spelled out: occĭdi, occāsum.
--   orior      header "ŏrĭor, ortus" has no conjugation, so it was taken as third
--              (infinitive "ori"). Lewis & Short gives orīri, fourth conjugation
--              (some present forms follow the third: ŏrĕris, ŏrĭtur).
--   polliceor  labelled "preposition", so it had no conjugation table. Its header
--              (pollĭcĕor, ĭtus, 2, v. dep.) is a plain deponent header.
--
-- Only the columns the app reads change; raw_json keeps the import as it was.
--
-- Each statement only touches a row that still has the error, so re-running
-- changes nothing.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0032-flashcard-entry-errors.sql [--db <path>]

UPDATE entries
SET declension = 1, gender = 'F', title_genitive = 'ae'
WHERE entry_key = 'via' AND declension = 3;

UPDATE entries
SET gender = 'F'
WHERE entry_key = 'lux' AND gender = 'M.m.f';

UPDATE entries
SET title_genitive = 'prōconsŭlis'
WHERE entry_key = 'proconsul' AND title_genitive = 'is';

UPDATE entries
SET main_notes = 'nĭger, gra, grum'
WHERE entry_key = 'niger1' AND main_notes = '';

UPDATE entries
SET main_notes = 'pĭger, gra, grum ' || main_notes
WHERE entry_key = 'piger' AND main_notes LIKE '(late Lat.%';

UPDATE entries
SET title_genitive = 'cĕlĕbris, cĕlĕbre'
WHERE entry_key = 'celeber' AND title_genitive = 'ēbris, ēbre';

UPDATE entries
SET main_notes = 'ab-solvo, solvi, sŏlūtum, 3, v. a.'
WHERE entry_key = 'absolvo' AND main_notes = 'ab-solvo, vi, ūtum, 3, v. a.';

UPDATE entries
SET main_notes = 'occĭdo, occĭdi, occāsum, 3, obcado'
WHERE entry_key = 'occido2' AND main_notes = 'occĭdo, cĭdi, cāsum, 3, obcado';

UPDATE entries
SET main_notes = 'ŏrĭor, ortus, 4, v. dep.'
WHERE entry_key = 'orior' AND main_notes = 'ŏrĭor, ortus';

UPDATE entries
SET part_of_speech = 'verb'
WHERE entry_key = 'polliceor' AND part_of_speech = 'preposition';
