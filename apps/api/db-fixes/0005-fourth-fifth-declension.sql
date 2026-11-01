-- Fourth- and fifth-declension nouns imported without a declension.
--
-- The converter set `declension` only from the endings -ae (1), -i (2), and
-- -is (3). Fourth-declension nouns ("mănus, ūs", "exercĭtus, ūs", "cornū, ūs")
-- and fifth-declension nouns ("ăcĭēs, ēi", "fĭdes, ĕi", "spes, spēi") were left
-- NULL: before this fix only 12 nouns in the database had declension 4 or 5.
--
-- Fourth: the genitive is exactly -ūs and the nominative ends in -us or -u.
--   Greek names in -ō with genitive -ūs (Sapphō, Calypso, ēcho) are left NULL,
--   as 0002 does. "ficus, i and ūs" (two genitives) is left alone.
-- Fifth: the genitive is a single word ending in -ei and the nominative ends
--   in -es. Greek names in -eus with genitive -ei (Atreus, Orpheus) are left NULL.
-- dies: the header was split by a parenthetical ("dĭes, (dīes, …), ēi"), so
--   the genitive never reached title_genitive. It is set by hand.
--
-- Applied with: sqlite3 apps/api/lewis_short.db < apps/api/db-fixes/0005-fourth-fifth-declension.sql
-- (or, without the sqlite3 CLI: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0005-fourth-fifth-declension.sql)

UPDATE entries
SET declension = 4
WHERE part_of_speech = 'noun'
  AND declension IS NULL
  AND trim(title_genitive) IN ('ūs', 'us', 'ŭs')
  AND (title_orthography LIKE '%us' OR title_orthography LIKE '%ŭs' OR title_orthography LIKE '%ūs'
    OR title_orthography LIKE '%u' OR title_orthography LIKE '%ū' OR title_orthography LIKE '%ŭ');

UPDATE entries
SET declension = 5
WHERE part_of_speech = 'noun'
  AND declension IS NULL
  AND trim(title_genitive) NOT LIKE '% %'
  AND (trim(title_genitive) LIKE '%ei' OR trim(title_genitive) LIKE '%ēi' OR trim(title_genitive) LIKE '%ĕi'
    OR trim(title_genitive) LIKE '%ēī' OR trim(title_genitive) LIKE '%eī')
  AND (title_orthography LIKE '%es' OR title_orthography LIKE '%ēs' OR title_orthography LIKE '%ĕs');

UPDATE entries
SET declension = 5,
    title_genitive = 'ēi'
WHERE entry_key = 'dies'
  AND part_of_speech = 'noun'
  AND declension IS NULL
  AND title_genitive IS NULL;
