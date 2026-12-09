-- Verb headers the import garbled, which paradigm.ts patched with HEADER_OVERRIDES
-- (and api-rs with header_override). The notes were cut inside a parenthesis, list
-- alternates the parser cannot follow, or (loquor) misread cūtus as "cātus", so no
-- conjugation table could be built from them. This sets main_notes to the principal
-- parts as Lewis & Short print them (the same strings the code override used), so
-- the override entries for these keys can be deleted:
--
--   loquor      lŏquor, lŏcūtus, 3
--   utor        ūtor, ūsus, 3
--   abicio      ab-ĭcĭo, jēci, jectum, 3
--   anclo       anclo, āre, 1
--   annuntio    an-nuntĭo, āvi, ātum, 1
--   appello1    ap-pello, pŭli, pulsum, 3
--   apprehendo  ap-prĕhendo, di, sum, 3
--   averto      ā-verto, ti, sum, 3
--   boo         bŏo, āre, 1
--   calo1       călo, āvi, ātum, 1
--
-- Only main_notes changes; raw_json keeps the import as it was.
--
-- Each statement matches the garbled text exactly, so it only touches a row that
-- still has the error and re-running changes nothing.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0035-verb-header-overrides.sql [--db <path>]

UPDATE entries
SET main_notes = 'lŏquor, lŏcūtus, 3'
WHERE entry_key = 'loquor'
  AND main_notes = 'lŏquor, cātus (quūtus), lŏqui (inf. loquier, Naev. ap. Gell. 1, 24, 2), v. dep. n. and a.';

UPDATE entries
SET main_notes = 'ūtor, ūsus, 3'
WHERE entry_key = 'utor'
  AND main_notes = 'ūtor (old form oetor, oesus, etc., from oitor, oisus, Lex. Thor. lin. 11; inf. parag. oetier, Rogat. Tribun. ap. Fest. p. 246 Müll.; Cic. Leg. 3, 4)';

UPDATE entries
SET main_notes = 'ab-ĭcĭo, jēci, jectum, 3'
WHERE entry_key = 'abicio'
  AND main_notes = 'ăbĭcĭo or abjĭc- (in the best MSS. abicio; cf. ăbĭci,Ov. P. 2, 3, 37; ăbĭcit,Juv. 15, 17)';

UPDATE entries
SET main_notes = 'anclo, āre, 1'
WHERE entry_key = 'anclo'
  AND main_notes = 'anclo or ancŭlo, āre,  anculus';

UPDATE entries
SET main_notes = 'an-nuntĭo, āvi, ātum, 1'
WHERE entry_key = 'annuntio'
  AND main_notes = 'an-nuntĭo (better adn-), not an-nuncĭo (adn-), āre';

UPDATE entries
SET main_notes = 'ap-pello, pŭli, pulsum, 3'
WHERE entry_key = 'appello1'
  AND main_notes = 'ap-pello (adp-, Fleck., Halm (in Tac.); app-, Merk., B. and K., Rib., Weissenb., Halm (in Nep.), pŭli, pulsum, 3,  and n.';

UPDATE entries
SET main_notes = 'ap-prĕhendo, di, sum, 3'
WHERE entry_key = 'apprehendo'
  AND main_notes = 'ap-prĕhendo (adp-, Fleck., Baiter, Halm; app-, Kayser) (poet. sometimes apprendo: adprendas, Caecil. ap. Gell. 15, 9; apprensus,Tac. A. 4, 8; Stat. S. 3, 4, 43; apprendere,Sil. 13, 653)';

UPDATE entries
SET main_notes = 'ā-verto, ti, sum, 3'
WHERE entry_key = 'averto'
  AND main_notes = 'ā-verto (arch. -vorto; in MSS. also abverto; cf. ab init.)';

UPDATE entries
SET main_notes = 'bŏo, āre, 1'
WHERE entry_key = 'boo'
  AND main_notes = 'bŏo (with the digamma bŏvo, Enn.; v.infra)';

UPDATE entries
SET main_notes = 'călo, āvi, ātum, 1'
WHERE entry_key = 'calo1'
  AND main_notes = 'călo (as a very ancient word, with its derivatives also written kălo; v. the letter K)';
