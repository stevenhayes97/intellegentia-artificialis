-- Second-declension -er / -ir nouns imported without a declension.
--
-- The converter set `declension` from the genitive only for the plain
-- endings (ae -> 1, i -> 2, -is -> 3). Lewis & Short writes the genitive of
-- an -er noun from its last consonant cluster ("ager, gri", "liber, bri",
-- "vir, vĭri"), so those rows were left null and the word page could not
-- build a table for them. Every masculine -er / -ir noun whose genitive
-- fragment ends in -i (and is not a fifth-declension -ei) is second declension.
--
-- Applied with: sqlite3 apps/api/lewis_short.db < apps/api/db-fixes/0003-er-noun-declension.sql

UPDATE entries
SET declension = 2
WHERE part_of_speech = 'noun'
  AND declension IS NULL
  AND gender = 'M'
  AND (title_orthography LIKE '%er' OR title_orthography LIKE '%ĕr' OR title_orthography LIKE '%ēr'
    OR title_orthography LIKE '%ir' OR title_orthography LIKE '%ĭr' OR title_orthography LIKE '%īr')
  AND (title_genitive LIKE '%i' OR title_genitive LIKE '%ī' OR title_genitive LIKE '%ĭ')
  AND title_genitive NOT LIKE '%ei'
  AND title_genitive NOT LIKE '% %';
