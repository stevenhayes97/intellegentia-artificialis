-- Curated entries whose example sentence used a meaning that the definitions did not give, found by
-- comparing every sentence with its definitions (/praetor), checked one by one against
-- Lewis & Short, and approved by the owner.
--
-- oppono: the literal "set against" was missing (Caes. B. C. 3, 39).
-- putamen: of nuts it is the shell (Cic. Tusc. 5, 20, 58).
-- convena: Lewis & Short has "assembled strangers, refugees" (Cic. de Or. 1, 9, 37).
-- dispando, minio, fermento, proludo: the first definition only carried a cognate into English.
-- congenero: "at the same time" is part of the meaning (Varr. R. R. 2, 4, 19).
-- percelebro: "to have often in one's mouth" (Cic. Verr. 2, 5, 31, 81), not "make known".
-- tractatus: "handling, management, treatment" of the arts (Cic. de Or. 3, 23, 86).
-- offensatio: the literal sense was missing (Quint. 11, 3, 130).
-- irrubesco: found only of things that turn red, not of a blush (Stat. Th. 6, 231).
-- insum: the literal examples are of things, not people (Plaut. Rud. 5, 2, 26).
--
-- Each row changes only while it still has the old text, so a second run changes nothing.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0088-curated-sentence-senses.sql [--db <path>]

UPDATE curated_definitions
SET definition = 'set or place against, oppose'
WHERE entry_key = 'oppono' AND rank = 1
  AND definition = 'oppose';

UPDATE curated_definitions
SET definition = 'shell, husk, peel'
WHERE entry_key = 'putamen' AND rank = 1
  AND definition = 'peel';

UPDATE curated_definitions
SET definition = 'creator, she who brings forth, mother'
WHERE entry_key = 'creatrix' AND rank = 1
  AND definition = 'mother';

UPDATE curated_definitions
SET definition = 'in the plural as a noun, assembled strangers, refugees, a mixed multitude gathered from various places'
WHERE entry_key = 'convena' AND rank = 2
  AND definition = 'in the plural as a noun, a mixed multitude gathered from various places';

UPDATE curated_definitions
SET definition = 'a special quality, property'
WHERE entry_key = 'proprietas' AND rank = 1
  AND definition = 'property';

UPDATE curated_definitions
SET definition = 'spread out, stretch out'
WHERE entry_key = 'dispando' AND rank = 1
  AND definition = 'distend';

UPDATE curated_definitions
SET definition = 'buy provisions, cater'
WHERE entry_key = 'obsono1' AND rank = 1
  AND definition = 'cater';

UPDATE curated_definitions
SET definition = 'practise beforehand, prelude'
WHERE entry_key = 'proludo' AND rank = 1
  AND definition = 'prelude';

UPDATE curated_definitions
SET definition = 'beget or bring forth at the same time'
WHERE entry_key = 'congenero' AND rank = 1
  AND definition = 'beget';

UPDATE curated_definitions
SET definition = 'strike back, strike'
WHERE entry_key = 'relido' AND rank = 1
  AND definition = 'strike back';

UPDATE curated_definitions
SET definition = 'leaven, cause to rise, ferment'
WHERE entry_key = 'fermento' AND rank = 1
  AND definition = 'ferment';

UPDATE curated_definitions
SET definition = 'paint red, colour with red lead'
WHERE entry_key = 'minio1' AND rank = 1
  AND definition = 'redden';

-- offensatio: the literal sense takes rank 1, and the figurative one moves to rank 2.
INSERT INTO curated_definitions (entry_key, rank, definition)
SELECT entry_key, 2, 'figuratively, a slip, blunder'
FROM curated_definitions
WHERE entry_key = 'offensatio' AND rank = 1
  AND definition = 'blunder'
  AND NOT EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'offensatio' AND rank = 2);

UPDATE curated_definitions
SET definition = 'a striking or knocking against something'
WHERE entry_key = 'offensatio' AND rank = 1
  AND definition = 'blunder';

UPDATE curated_sentences
SET english = 'I have the new song constantly on my lips'
WHERE entry_key = 'percelebro'
  AND latin = 'Carmen novum percelebro'
  AND english = 'I make the new song widely known';

UPDATE curated_sentences
SET english = 'The handling of the arts sharpens the mind'
WHERE entry_key = 'tractatus'
  AND latin = 'Tractatus artium ingenium acuit'
  AND english = 'The practice of the arts sharpens the mind';

UPDATE curated_sentences
SET latin = 'Ferrum sanguine irrubescit',
    english = 'The sword grows red with blood'
WHERE entry_key = 'irrubesco'
  AND latin = 'Ob laudem irrubesco'
  AND english = 'I blush at the praise';

UPDATE curated_sentences
SET latin = 'Nummi in marsupio insunt',
    english = 'There are coins in the purse'
WHERE entry_key = 'insum'
  AND latin = 'In navi insum'
  AND english = 'I am on the ship';
