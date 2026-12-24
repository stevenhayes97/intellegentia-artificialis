-- Two verb headers had "ăi", a misreading of the perfect ending "ŭi", so the word
-- pages showed obrigai for obrigui and pallai for pallui. The quotations under
-- obrigesco have the u (obriguerit, obriguisse), and Gaffiot gives obrigesco,
-- rigŭī and pallesco, pallŭī.
--
-- A second run changes nothing.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0077-misread-perfects.sql [--db <path>]

UPDATE entries
SET main_notes = 'ob-rĭgesco, gŭi, 3'
WHERE entry_key = 'obrigesco'
  AND main_notes = 'ob-rĭgesco, găi, 3';

UPDATE entries
SET main_notes = 'pallesco, pallŭi, 3'
WHERE entry_key = 'pallesco'
  AND main_notes = 'pallesco, pallăi, 3';
