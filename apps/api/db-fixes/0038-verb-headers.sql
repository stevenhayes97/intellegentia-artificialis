-- Ten more verbs that paradigm.ts patched with HEADER_OVERRIDES (and api-rs with
-- header_override). Same two steps as 0037.
--
-- 1. Repair the header text. The import cut nine headers at a bracket and left
--    the principal parts at the start of sense 1; each repair appends them to
--    main_notes exactly as sense 1 prints them, and the rest of main_notes is
--    unchanged. Senses stay as imported (as in 0035 and 0037). insuo has a
--    period where Lewis & Short print a comma before the conjugation digit.
--
--      insuo       "ūtum. 3"  ->  "ūtum, 3"
--      dinosco     ", ĕre, 3"
--      infelicito  ", āre, 1"
--      trado       ", dĭdi, dĭtum, 3"
--      retundo     ", tūsum (retunsus, Plaut. Ps. 1, 2, 27; 4, 4, 8), 3, v. a."
--      offoco      ", āre"
--      perpluo     ", ĕre"
--      polleo      ", ēre, v. n."
--      renideo     ", ēre"
--      suboleo     ", ēre"
--
--    The first five now parse to the same clause HEADER_OVERRIDES held.
--
-- 2. The last five print no conjugation digit, so the repaired header reads as
--    "offōco, āre" rather than "offōco, āre, 1". verb_headers keeps the clause
--    HEADER_OVERRIDES held, so word pages do not change.
--
-- Re-running changes nothing: the repairs only match the damaged text, and the
-- inserts only update a row whose value differs.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0038-verb-headers.sql [--db <path>]

UPDATE entries SET main_notes = 'in-sŭo, ŭi, ūtum, 3'
WHERE entry_key = 'insuo' AND main_notes = 'in-sŭo, ŭi, ūtum. 3';

UPDATE entries SET main_notes = main_notes || ', ĕre, 3'
WHERE entry_key = 'dinosco' AND main_notes = 'dī-nosco (old form, dīgnosco—no perf. nor sup.)';

UPDATE entries SET main_notes = main_notes || ', āre, 1'
WHERE entry_key = 'infelicito' AND main_notes = 'infēlīcĭto (or infēlīco v.infra)';

UPDATE entries SET main_notes = main_notes || ', dĭdi, dĭtum, 3'
WHERE entry_key = 'trado'
  AND main_notes = 'trādo (transdo, C. I. L. 1, 198, 54 and 58; Ter. Phorm. prol. 2, and most freq. in Caes.; v.infra; cf. Neue, Formenl. 2, 734)';

UPDATE entries SET main_notes = main_notes || ', tūsum (retunsus, Plaut. Ps. 1, 2, 27; 4, 4, 8), 3, v. a.'
WHERE entry_key = 'retundo' AND main_notes = 'rĕ-tundo, tŭdi (also rettŭdi, Phaedr. 4, 22, 21 Orell. n. cr.)';

UPDATE entries SET main_notes = main_notes || ', āre'
WHERE entry_key = 'offoco' AND main_notes = 'offōco (obf-; collat. form offuco; v.in the foll.)';

UPDATE entries SET main_notes = main_notes || ', ĕre'
WHERE entry_key = 'perpluo' AND main_notes = 'per-plŭo (old form perplouo, Fest. s. v. patera, p. 250 Müll.; v.in the foll.)';

UPDATE entries SET main_notes = main_notes || ', ēre, v. n.'
WHERE entry_key = 'polleo'
  AND main_notes = 'pollĕo (polet, pollet: quia nondum geminabant antiqui consonantes,Fest. p. 205 Müll.)';

UPDATE entries SET main_notes = main_notes || ', ēre'
WHERE entry_key = 'renideo' AND main_notes = 'rĕ-nīdĕo (perf. reniduit, ἐμειδίασεν, Gloss. Philox.)';

UPDATE entries SET main_notes = main_notes || ', ēre'
WHERE entry_key = 'suboleo' AND main_notes = 'sŭb-ŏlĕo (-ŏlo pres. subj. subolat, Ter. Heaut. 5, 1, 26; cf. oleo init.)';

INSERT INTO verb_headers (entry_key, principal_parts) VALUES
  ('offoco', 'offōco, āre, 1'),
  ('perpluo', 'per-plŭo, ĕre, 3'),
  ('polleo', 'pollĕo, ēre, 2'),
  ('renideo', 'rĕ-nīdĕo, ēre, 2'),
  ('suboleo', 'sŭb-ŏlĕo, ēre, 2')
ON CONFLICT (entry_key) DO UPDATE SET principal_parts = excluded.principal_parts
WHERE verb_headers.principal_parts IS NOT excluded.principal_parts;
