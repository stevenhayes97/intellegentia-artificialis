-- Verb headers the import cut or garbled, which paradigm.ts patched with
-- HEADER_OVERRIDES (and api-rs with header_override). Each repair changes only the
-- damaged part of main_notes and keeps the rest as Lewis & Short print it (variant
-- spellings, editors, citations, labels such as "v. a."). Where the header was cut,
-- the missing text is the start of sense 1 in raw_json, copied back unchanged.
--
--   utor        the header was cut after the parenthesis; the principal parts "ūsus (inf. utier, ...), 3" went into sense 1
--   appello1    the parenthesis after the lemma lost its closing ")", so the parser read the principal parts as part of it
--   apprehendo  the header was cut after the parenthesis; "di, sum, 3" went into sense 1
--   averto      the header was cut after the parenthesis; "ti, sum, 3, v. a." went into sense 1
--
-- Only main_notes changes; senses and raw_json stay as imported.
--
-- Each statement matches the damaged text exactly, so it only touches a row that
-- still has the error and re-running changes nothing.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0035-verb-header-overrides.sql [--db <path>]

UPDATE entries
SET main_notes = 'ūtor (old form oetor, oesus, etc., from oitor, oisus, Lex. Thor. lin. 11; inf. parag. oetier, Rogat. Tribun. ap. Fest. p. 246 Müll.; Cic. Leg. 3, 4), ūsus (inf. utier, Plaut. Cas. 2, 3, 4; Ter. Phorm. 4, 2, 13), 3'
WHERE entry_key = 'utor'
  AND main_notes = 'ūtor (old form oetor, oesus, etc., from oitor, oisus, Lex. Thor. lin. 11; inf. parag. oetier, Rogat. Tribun. ap. Fest. p. 246 Müll.; Cic. Leg. 3, 4)';

UPDATE entries
SET main_notes = 'ap-pello (adp-, Fleck., Halm (in Tac.); app-, Merk., B. and K., Rib., Weissenb., Halm (in Nep.)), pŭli, pulsum, 3,  and n.'
WHERE entry_key = 'appello1'
  AND main_notes = 'ap-pello (adp-, Fleck., Halm (in Tac.); app-, Merk., B. and K., Rib., Weissenb., Halm (in Nep.), pŭli, pulsum, 3,  and n.';

UPDATE entries
SET main_notes = 'ap-prĕhendo (adp-, Fleck., Baiter, Halm; app-, Kayser) (poet. sometimes apprendo: adprendas, Caecil. ap. Gell. 15, 9; apprensus,Tac. A. 4, 8; Stat. S. 3, 4, 43; apprendere,Sil. 13, 653), di, sum, 3'
WHERE entry_key = 'apprehendo'
  AND main_notes = 'ap-prĕhendo (adp-, Fleck., Baiter, Halm; app-, Kayser) (poet. sometimes apprendo: adprendas, Caecil. ap. Gell. 15, 9; apprensus,Tac. A. 4, 8; Stat. S. 3, 4, 43; apprendere,Sil. 13, 653)';

UPDATE entries
SET main_notes = 'ā-verto (arch. -vorto; in MSS. also abverto; cf. ab init.), ti, sum, 3, v. a.'
WHERE entry_key = 'averto'
  AND main_notes = 'ā-verto (arch. -vorto; in MSS. also abverto; cf. ab init.)';
