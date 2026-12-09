-- Genitive fields the import garbled, found while fixing the doubled-syllable
-- genitives (compēs, compēpĕdis) in expandGenitive. With that fix these show the
-- bare field ("flāmen, flāmis", "mĭnōrātĭo, nis", "gălĕos, găl"), so they are set
-- from Lewis & Short here.
--
--   flamen1    genitive "mis" (Lewis & Short: flāmen, ĭnis, m.).
--   minoratio  genitive "nis" (the ō of ōnis was lost): mĭnōrātĭo, ōnis, f.
--   galeos     genitive "l" (a misread i) and no declension: gălĕos, i, m.,
--              second declension (Greek -os).
--
-- Only the columns the app reads change; raw_json keeps the import as it was.
--
-- Each statement only touches a row that still has the error, so re-running
-- changes nothing.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0034-genitive-field-errors.sql [--db <path>]

UPDATE entries
SET title_genitive = 'ĭnis'
WHERE entry_key = 'flamen1' AND title_genitive = 'mis';

UPDATE entries
SET title_genitive = 'ōnis'
WHERE entry_key = 'minoratio' AND title_genitive = 'nis';

UPDATE entries
SET title_genitive = 'i', declension = 2
WHERE entry_key = 'galeos' AND title_genitive = 'l';
