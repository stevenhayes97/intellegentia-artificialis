-- Part of speech for the last curated entries with part_of_speech = NULL.
--
-- Fix 0007 labels unlabelled rows from their headers; these eight have curated
-- learner definitions but no header it can read, because they are not ordinary
-- inflected words: inseparable prefixes (in-, re-, semi-), enclitic particles
-- (-ce, -ne), a suffix (-pte), a contracted courtesy word (sodes, "if you
-- please", from si audes) and a charm formula (arse verse). The labels follow how Lewis & Short describes each
-- one in main_notes ("an inseparable particle", "a pronominal suffix", ...).
--
-- dicis (a frozen genitive, only in "dicis causa") stays NULL: it is a noun, but
-- a noun row with no genitive or declension would count against the audit.
--
-- Only rows still NULL are touched, so re-running changes nothing.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0016-curated-particles-and-prefixes.sql [--db <path>]

UPDATE entries SET part_of_speech = 'prefix'   WHERE part_of_speech IS NULL AND entry_key IN ('in2', 're1', 'semi');
UPDATE entries SET part_of_speech = 'particle' WHERE part_of_speech IS NULL AND entry_key IN ('ce', 'ne2');
UPDATE entries SET part_of_speech = 'suffix'   WHERE part_of_speech IS NULL AND entry_key = 'pte';
UPDATE entries SET part_of_speech = 'adverb'   WHERE part_of_speech IS NULL AND entry_key = 'sodes';
UPDATE entries SET part_of_speech = 'phrase'   WHERE part_of_speech IS NULL AND entry_key = 'arse verse';
