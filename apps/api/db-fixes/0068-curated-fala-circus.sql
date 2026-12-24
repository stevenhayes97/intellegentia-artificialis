-- fala, sense 3, called the circus falae "turning-posts". Those were the metae.
-- Lewis & Short: "One of the seven wooden pillars in the spina of the Circus"
-- (Juv. 6, 590). Georges (1913) agrees: wooden columns on the spina, which held
-- the seven eggs that counted the laps.
--
-- A second run changes nothing.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0068-curated-fala-circus.sql [--db <path>]

UPDATE curated_definitions
SET definition = 'at the circus, one of the seven wooden pillars on the spina, the low wall down the middle'
WHERE entry_key = 'fala'
  AND rank = 3
  AND definition = 'at the circus, one of the turning-posts (pillars in the spina)';
