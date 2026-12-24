-- falx was glossed only "sickle", so English search for "scythe" never found it.
--
-- Lewis & Short: "A sickle, reaping-hook, a pruning-hook, scythe." The new word
-- follows the old one, as in 0054, so "sickle" still finds falx first.
--
-- A second run changes nothing.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0076-falx-scythe.sql [--db <path>]

UPDATE curated_definitions SET definition = 'sickle, scythe'
WHERE entry_key = 'falx' AND rank = 1 AND definition = 'sickle';
