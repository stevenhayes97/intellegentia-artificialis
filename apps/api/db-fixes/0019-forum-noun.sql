-- forum was imported with label adj.adj. and no headword fields.
--
-- The Lewis & Short header opens with an archaic-form parenthetical that
-- contains "m." (for forus) before the neuter gender marker "n." for forum
-- itself ("fŏrum, i, (archaic form fŏrus, i, m., …), n."). The converter
-- never parsed the header and probably picked up "adj." from elsewhere in
-- the article.
--
-- Restores noun metadata the way correctly imported second-declension neuters
-- carry it (compare hortus, domus): lemma and genitive split out; main_notes
-- keeps the parenthetical remainder and what follows.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0019-forum-noun.sql [--db <path>]

UPDATE entries
SET part_of_speech = 'noun',
    title_orthography = 'fŏrum',
    title_genitive = 'i',
    declension = 2,
    gender = 'N',
    main_notes = '(archaic form fŏrus, i, m., to accord with locus, Lucil. ap. Charis. p. 55 P., and ap. Non. 206, 15; Pompon. ib.), n. etym. dub.; perh. root Sanscr. dhar-, support; dhar-as, mountain, etc.; Lat. forma, fortis, frenum, etc.; lit., a place or space with set bounds, Corss. Ausspr. 1, 149'
WHERE entry_key = 'forum'
  AND (part_of_speech IS NOT 'noun' OR title_orthography IS NULL OR trim(title_orthography) = '');
