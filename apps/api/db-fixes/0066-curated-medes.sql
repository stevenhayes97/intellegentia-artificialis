-- Curated gloss for Medi, the Medes, which the proper-name sweep (fix 0057)
-- missed. Same shape as the names there: the English name alone at rank 1,
-- then who they were and the poets' wider use, both read from the Lewis &
-- Short article (Gaffiot agrees: "Mèdes, Perses").
--
-- The importer left a garbled gender ("M.f.m"); the article's header is "m.".
--
-- A second run changes nothing.

INSERT INTO curated_definitions (entry_key, rank, definition)
SELECT 'Medi', column1, column2
FROM (VALUES
  (1, 'the Medes'),
  (2, 'the people of Media, a country of Asia lying between Armenia, Parthia and Assyria'),
  (3, 'in poetry, also the Persians, Parthians or Assyrians'))
WHERE NOT EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'Medi');

UPDATE entries SET gender = 'M' WHERE entry_key = 'Medi' AND gender = 'M.f.m';
