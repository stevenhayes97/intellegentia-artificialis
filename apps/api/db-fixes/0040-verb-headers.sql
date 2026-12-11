-- Ten more verbs that paradigm.ts patched with HEADER_OVERRIDES (and api-rs with
-- header_override). Same approach as 0037 and 0039.
--
-- 1. Repair the one plainly garbled header text: the import dropped the space in
--    deliquo's "dē-lĭquoand". The rest of main_notes is unchanged.
--
-- 2. Each of these headers keeps text the parser cannot read the way Lewis &
--    Short mean it, so verb_headers holds the clause HEADER_OVERRIDES held and
--    main_notes keeps the dictionary text:
--
--      canesco     "cānesco. ĕre": a period before the infinitive, no digit
--      circumicio  "circum-ĭcĭo or circum-jĭcĭo (...)": "or" variant first
--      comparco    "com-parco (conp-) or comperco (...), parsi or persi, 3"
--      conitor     "cō-nītor (...)": the participle was cut into sense 1
--      decurro     "dē-curro, cŭcurri": "or curri, cursum, 3" cut into sense 1
--      defraudo    "dē-fraudo or defrūdo (...)"
--      deliquo     "dē-lĭquo and (...) dē-lĭco, āre": "and" variant, no digit
--      deprehendo  "dē-prĕhendo or dēprendo (...)"
--      designo     "dē-signo or dissigno (...)"
--      deverto     "dē-verto or dēvorto, ti, sum (...)"
--
-- Each value is the one HEADER_OVERRIDES held, so word pages do not change.
-- Re-running changes nothing: the repair only matches the damaged text, and the
-- insert only updates a row whose value differs.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0040-verb-headers.sql [--db <path>]

UPDATE entries SET main_notes = replace(main_notes, 'dē-lĭquoand ', 'dē-lĭquo and ')
WHERE entry_key = 'deliquo' AND main_notes LIKE 'dē-lĭquoand %';

INSERT INTO verb_headers (entry_key, principal_parts) VALUES
  ('canesco', 'cānesco, nŭi, 3'),
  ('circumicio', 'circum-ĭcĭo, jēci, jectum, 3'),
  ('comparco', 'com-parco, parsi, 3'),
  ('conitor', 'cō-nītor, nīsus, 3'),
  ('decurro', 'dē-curro, curri, cursum, 3'),
  ('defraudo', 'dē-fraudo, āvi, ātum, 1'),
  ('deliquo', 'dē-lĭquo, āre, 1'),
  ('deprehendo', 'dē-prĕhendo, di, sum, 3'),
  ('designo', 'dē-signo, āvi, ātum, 1'),
  ('deverto', 'dē-verto, ti, sum, 3')
ON CONFLICT (entry_key) DO UPDATE SET principal_parts = excluded.principal_parts
WHERE verb_headers.principal_parts IS NOT excluded.principal_parts;
