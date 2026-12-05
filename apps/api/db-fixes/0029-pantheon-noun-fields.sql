-- Gods whose word page showed no declension table because the converter left
-- their noun fields empty or misread.
--
-- Vulcanus: only a cross-reference ("Vulcānus, v. Volcanus.") with no part of
--   speech, so it had no table, though Vulcānus is the usual textbook spelling.
--   It gets the noun fields of Volcanus (Volcānus, i, m., second declension).
-- Juppiter: the header ("Jūppĭter ... Jŏvis") was split into the article, so it
--   had no declension. Its table and principal parts come from irregular-nouns.ts
--   (the genitive Iovis is not built from the nominative); this sets the declension.
-- Ceres: genitive "ĕris" was left in main_notes (Cĕrēs, ĕris, f., third).
-- Minerva: title_genitive held article text ("like magester, leber"); the entry's
--   own alternative genitive is "ae" (first declension).
--
-- Each update only touches the row while it still has the problem.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0029-pantheon-noun-fields.sql [--db <path>]

UPDATE entries
SET part_of_speech = 'noun', title_orthography = 'Vulcānus', title_genitive = 'i',
    gender = 'M', declension = 2
WHERE entry_key = 'Vulcanus' AND part_of_speech IS NULL;

UPDATE entries
SET declension = 3
WHERE entry_key = 'Juppiter' AND declension IS NULL;

UPDATE entries
SET title_genitive = 'ĕris', declension = 3
WHERE entry_key = 'Ceres' AND title_genitive IS NULL;

UPDATE entries
SET title_genitive = 'ae', declension = 1
WHERE entry_key = 'Minerva' AND title_genitive = 'like magester, leber';
