-- Six verbs that paradigm.ts patched with HEADER_OVERRIDES (and api-rs with
-- header_override). Their principal parts now live in the data, in two steps.
--
-- 1. Rejoin the headers the import cut at a bracket. 0022 moved the text back
--    up to the closing bracket, but the principal parts after it stayed at the
--    start of sense 1. Each repair appends them to main_notes exactly as sense 1
--    prints them; the rest of main_notes is unchanged. Senses stay as imported
--    (as in 0035).
--
--      abicio  ", ĕre, jēci, jectum, 3, v. a."
--      boo     ", āre or ĕre"
--      calo1   ", āre"
--
-- 2. verb_headers holds a curated principal-part clause for a verb whose
--    main_notes, even repaired, is a header parseVerbHeader() cannot read the
--    way Lewis & Short mean it. The parser reads principal_parts in place of
--    main_notes; main_notes keeps the dictionary text untouched.
--
--      loquor    "lŏquor, cūtus (quūtus), lŏqui": the parser stops at the
--                parenthesis and shows "lŏquor, cūtus"
--      abicio    "ăbĭcĭo or abjĭc- (...)": the "or" variant comes before the parenthesis
--      anclo     "anclo or ancŭlo, āre": the "or" variant and no digit
--      annuntio  "an-nuntĭo (better adn-), not an-nuncĭo (adn-), āre": the "not" clause
--      boo       "āre or ĕre": two conjugations, and no digit; the āre (first
--                conjugation) forms are the ones tabulated
--      calo1     "āre" alone reads as conjugation 1 with no perfect system; the
--                curated clause adds āvi, ātum (sense 1 cites calata comitia)
--
-- Each value is the one HEADER_OVERRIDES held, so word pages do not change.
--
-- Re-running changes nothing: the rejoins only match the cut text, and the
-- inserts only update a row whose value differs.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0037-verb-headers.sql [--db <path>]

UPDATE entries
SET main_notes = main_notes || ', ĕre, jēci, jectum, 3, v. a.'
WHERE entry_key = 'abicio'
  AND main_notes = 'ăbĭcĭo or abjĭc- (in the best MSS. abicio; cf. ăbĭci,Ov. P. 2, 3, 37; ăbĭcit,Juv. 15, 17)';

UPDATE entries
SET main_notes = main_notes || ', āre or ĕre'
WHERE entry_key = 'boo'
  AND main_notes = 'bŏo (with the digamma bŏvo, Enn.; v.infra)';

UPDATE entries
SET main_notes = main_notes || ', āre'
WHERE entry_key = 'calo1'
  AND main_notes = 'călo (as a very ancient word, with its derivatives also written kălo; v. the letter K)';

CREATE TABLE IF NOT EXISTS verb_headers (
  entry_key TEXT NOT NULL PRIMARY KEY REFERENCES entries (entry_key),
  principal_parts TEXT NOT NULL
);

INSERT INTO verb_headers (entry_key, principal_parts) VALUES
  ('loquor', 'lŏquor, lŏcūtus, 3'),
  ('abicio', 'ab-ĭcĭo, jēci, jectum, 3'),
  ('anclo', 'anclo, āre, 1'),
  ('annuntio', 'an-nuntĭo, āvi, ātum, 1'),
  ('boo', 'bŏo, āre, 1'),
  ('calo1', 'călo, āvi, ātum, 1')
ON CONFLICT (entry_key) DO UPDATE SET principal_parts = excluded.principal_parts
WHERE verb_headers.principal_parts IS NOT excluded.principal_parts;
