-- Four content errors found by the word-by-word quality check of curated data.
--
-- demolior, destruo: the sentence used nominative "vetus" with a masculine
--   accusative noun (Murum vetus, Pontem vetus); the accusative is "veterem".
-- putrefacio rank 2: "make friable, soften, rock, by heat and vinegar" garbled
--   the L&S sense "to make friable, to soften", whose citation is Livy 21, 37
--   (ardentia saxa infuso aceto putrefaciunt).
-- numquid rank 1: "anything" misread num-quid; it is an interrogative particle
--   introducing a direct question that expects the answer no.
--
-- Each UPDATE matches the exact old text, so re-running changes nothing.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0013-curated-content-errors.sql [--db <path>]

UPDATE curated_sentences SET latin = 'Murum veterem demolior'
WHERE entry_key = 'demolior' AND latin = 'Murum vetus demolior';

UPDATE curated_sentences SET latin = 'Pontem veterem destruo'
WHERE entry_key = 'destruo' AND latin = 'Pontem vetus destruo';

UPDATE curated_definitions SET definition = 'to make friable, soften (rocks) by heat and vinegar'
WHERE entry_key = 'putrefacio' AND rank = 2 AND definition = 'make friable, soften, rock, by heat and vinegar';

UPDATE curated_definitions SET definition = 'surely not'
WHERE entry_key = 'numquid' AND rank = 1 AND definition = 'anything';
