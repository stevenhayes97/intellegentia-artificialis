-- puer was imported as an adjective with no headword fields.
--
-- The Lewis & Short header for puer opens with a long parenthetical
-- ("pŭer, ĕri (old voc. puere, Plaut. As. 2, 3, 2; ...") and the gender
-- marker "m." only appears after it, inside what the converter stored as the
-- first sense. The converter never parsed the header, left orthography,
-- genitive, gender, and declension empty, and fell back to "adjective",
-- probably from the closing sense "As adj., youthful: puera facies".
--
-- This restores the fields the way correctly imported nouns carry them
-- (compare puella, gener, socer): headword and genitive split out of
-- main_notes, which keeps only the parenthetical remainder.
--
-- Applied with: sqlite3 apps/api/lewis_short.db < apps/api/db-fixes/0001-puer-noun.sql

UPDATE entries
SET part_of_speech = 'noun',
    title_orthography = 'pŭer',
    title_genitive = 'ĕri',
    declension = 2,
    gender = 'M',
    main_notes = '(old voc. puere, Plaut. As. 2, 3, 2; 5, 2, 42; id. Most. 4, 2, 32 et saep.; Caecil. and Afran. ap. Prisc. p. 697 P.;'
WHERE entry_key = 'puer'
  AND part_of_speech = 'adjective';
