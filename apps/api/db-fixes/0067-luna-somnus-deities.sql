-- The Pantheon table on the History page links Luna and Somnus to these
-- entries, but their curated definitions named only the everyday word. Adds the
-- deity as a last sense, worded like sol ("as a deity, Sol, the sun-god").
--
-- luna1: Lewis & Short, "Personified: Luna, the Moon-goddess" (Plaut. Bacch. 2,
--   3, 21; Ov. F. 4, 374).
-- somnus: Gaffiot, "le Sommeil [divinite]" (Verg. A. 5, 838; Ov. M. 11, 586).
--
-- A second run changes nothing.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0067-luna-somnus-deities.sql [--db <path>]

INSERT INTO curated_definitions (entry_key, rank, definition)
SELECT 'luna1', 4, 'as a deity, Luna, the goddess of the moon'
WHERE NOT EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'luna1' AND rank = 4);

INSERT INTO curated_definitions (entry_key, rank, definition)
SELECT 'somnus', 4, 'as a deity, Somnus, the god of sleep'
WHERE NOT EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'somnus' AND rank = 4);
