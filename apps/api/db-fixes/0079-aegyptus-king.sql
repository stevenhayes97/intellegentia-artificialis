-- Search lists two entries spelled Aegyptus, but only the country (Aegyptus1, f.)
-- had a curated definition, so the king (Aegyptus2, m.) showed "-" and nothing
-- told the two apart. The first line is the headline search shows: short, no comma.
--
-- Lewis & Short: "A king of Egypt, son of Belus (acc. to others, of Neptune), and
--   brother of Danaus. He had fifty sons, to whom the fifty daughters of Danaus
--   were espoused, Hyg. Fab. 168." Gaffiot: "frere de Danaus" (Hyg. Fab. 168).
--
-- A second run changes nothing.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0079-aegyptus-king.sql [--db <path>]

INSERT INTO curated_definitions (entry_key, rank, definition)
SELECT 'Aegyptus2', 1, 'a mythical king of Egypt'
WHERE NOT EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'Aegyptus2' AND rank = 1);

INSERT INTO curated_definitions (entry_key, rank, definition)
SELECT 'Aegyptus2', 2, 'brother of Danaus; in legend his fifty sons were married to the fifty daughters of Danaus'
WHERE NOT EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'Aegyptus2' AND rank = 2);
