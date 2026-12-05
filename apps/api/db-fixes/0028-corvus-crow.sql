-- corvus was curated only as "raven", so English search for "crow" found cornix
-- and missed corvus, the commoner word (corvus covers ravens and crows alike).
--
-- Adds "crow" as a second sense of the first definition. The primary gloss
-- stays "raven"; "crow" now matches at the boundary tier, just below cornix.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0028-corvus-crow.sql [--db <path>]

UPDATE curated_definitions
SET definition = 'raven, crow'
WHERE entry_key = 'corvus' AND rank = 1 AND definition = 'raven';
