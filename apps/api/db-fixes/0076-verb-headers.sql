-- Ten more verbs that paradigm.ts patched with HEADER_OVERRIDES (and api-rs with
-- header_override). Same approach as 0037, 0039, and 0040.
--
-- Each of these headers is text the parser cannot read the way Lewis & Short mean
-- it, so verb_headers holds the clause HEADER_OVERRIDES held and main_notes keeps
-- the dictionary text untouched:
--
--      dirigo     "dī-rĭgo or dērĭgo (...), rexi, rectum, 3": "or" variant first
--      dispando   "dis-pando or dispendo, no perf., sum": "or" variant, no digit
--      dissipo    "dis-sĭpo, or, acc. to many MSS., dis-sŭpo, āvi, ātum (...), 1"
--      elicio     "ē-lĭcĭo, lĭcŭi and lexi (...)": the supine was cut into sense 1
--      eneco      "ē-nĕco or ēnĭco, cŭi (...), ctum (...), 1"
--      evello     "velli (...), post-class., vulsi (...), vulsum, 3"
--      exdorsuo   "ex-dorsŭo or -dorso, āre,  dorsum; ...": "or" variant, no digit
--      exsilio    "ex-sĭlĭo or exĭlĭo, ĭlŭi (...), 4"
--      exsorbeo   "ex-sorbĕo or exorbĕo, ŭi (...), 2"
--      illucesco  "illūcesco or illūcisco (inl-), luxi, 3"
--
-- Each value is the one HEADER_OVERRIDES held, so word pages do not change.
-- Re-running changes nothing: the insert only updates a row whose value differs.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0076-verb-headers.sql [--db <path>]

INSERT INTO verb_headers (entry_key, principal_parts) VALUES
  ('dirigo', 'dī-rĭgo, rexi, rectum, 3'),
  ('dispando', 'dis-pando, pansum, 3'),
  ('dissipo', 'dis-sĭpo, āvi, ātum, 1'),
  ('elicio', 'ē-lĭcĭo, lĭcŭi, lĭcĭtum, 3'),
  ('eneco', 'ē-nĕco, cŭi, ctum, 1'),
  ('evello', 'ē-vello, velli, vulsum, 3'),
  ('exdorsuo', 'ex-dorsŭo, āre, 1'),
  ('exsilio', 'ex-sĭlĭo, ŭi, 4'),
  ('exsorbeo', 'ex-sorbĕo, ŭi, 2'),
  ('illucesco', 'il-lūcesco, luxi, 3')
ON CONFLICT (entry_key) DO UPDATE SET principal_parts = excluded.principal_parts
WHERE verb_headers.principal_parts IS NOT excluded.principal_parts;
