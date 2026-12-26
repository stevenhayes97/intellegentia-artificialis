-- Search lists three entries spelled Phoenix, but only the bird (phoenix3) had a
-- curated definition, so the Phoenician (Phoenix1) and the hero (Phoenix2) both
-- showed "-" and looked like the same word twice. The first line is the headline
-- search shows: short, no comma. The bird's headline was only "phoenix", which
-- does not tell it from the other two.
--
-- Phoenix1: Lewis & Short "A Phoenician; v. 1. Phoenice, A.": Phoenices, um, m., the
--   Phoenicians, "the earliest navigators and ... founders of many colonies, especially of
--   Carthage" (Cic. N. D. 2, 41, 106); in sing., a Carthaginian (Sil. 16, 25). Gaffiot agrees.
--   Its gender was empty because the entry only points to Phoenice; m. is from there.
-- Phoenix2: Lewis & Short and Gaffiot: son of Amyntor, companion of Achilles
--   (Cic. de Or. 3, 15, 57; Ov. M. 8, 307); also a son of Agenor, brother of Cadmus (Hyg. Fab. 178).
--
-- A second run changes nothing.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0081-phoenix-homographs.sql [--db <path>]

UPDATE entries SET gender = 'M' WHERE entry_key = 'Phoenix1' AND gender IS NULL;

INSERT INTO curated_definitions (entry_key, rank, definition)
SELECT 'Phoenix1', rank, definition
FROM (
  SELECT 1 AS rank, 'a Phoenician' AS definition
  UNION ALL SELECT 2, 'in the plural, Phoenices, the Phoenicians, famous as seafarers and as the founders of Carthage'
  UNION ALL SELECT 3, 'by extension, in poetry, a Carthaginian'
)
WHERE NOT EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'Phoenix1');

INSERT INTO curated_definitions (entry_key, rank, definition)
SELECT 'Phoenix2', rank, definition
FROM (
  SELECT 1 AS rank, 'companion of Achilles at Troy' AS definition
  UNION ALL SELECT 2, 'Phoenix, son of Amyntor, sent by Peleus with the young Achilles to the Trojan War'
  UNION ALL SELECT 3, 'another Phoenix, a son of Agenor and brother of Cadmus and Europa'
)
WHERE NOT EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'Phoenix2');

UPDATE curated_definitions SET definition = 'phoenix (mythical bird)'
WHERE entry_key = 'phoenix3' AND rank = 1 AND definition = 'phoenix';
