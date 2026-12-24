-- The header of obrigesco gave its perfect as "găi", a misreading of "gŭi", so the
-- word page showed obrigai for obrigui. The entry's own quotations have the u
-- (obriguerit, obriguisse), and Gaffiot gives obrigesco, rigŭī.
--
-- A second run changes nothing.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0077-obrigesco-perfect.sql [--db <path>]

UPDATE entries
SET main_notes = 'ob-rĭgesco, gŭi, 3'
WHERE entry_key = 'obrigesco'
  AND main_notes = 'ob-rĭgesco, găi, 3';
