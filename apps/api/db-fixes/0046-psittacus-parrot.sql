-- psittacus, a parrot, had no curated layer: no learner definitions, no sample
-- sentence and no tag, so its word page showed only the Lewis & Short article
-- ("A parrot, Plin. 10, 42, 58, § 117; ...") and search listed it with no gloss.
-- It was never picked up by the earlier curation passes, which worked from
-- frequency and ladder lists.
--
-- Adds the gloss, a fuller rank 2 from Pliny's description (N.H. 10.117: the
-- bird comes from India, is green all over with a red ring at the neck, and
-- learns to speak), a sample sentence, and the "animal" tag.
--
-- Idempotent: each insert skips rows that are already there.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0046-psittacus-parrot.sql [--db <path>]

INSERT INTO curated_definitions (entry_key, rank, definition)
SELECT 'psittacus', rank, definition
FROM (
  SELECT 1 AS rank, 'parrot' AS definition
  UNION ALL SELECT 2, 'a parrot from India, green with a red ring at the neck, kept as a pet in Rome and taught to speak'
)
WHERE EXISTS (SELECT 1 FROM entries WHERE entry_key = 'psittacus')
  AND NOT EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'psittacus');

INSERT INTO curated_sentences (entry_key, latin, english)
SELECT 'psittacus', 'Psittacus verba hominum imitatur', 'The parrot imitates people''s words'
WHERE EXISTS (SELECT 1 FROM entries WHERE entry_key = 'psittacus')
  AND NOT EXISTS (SELECT 1 FROM curated_sentences WHERE entry_key = 'psittacus');

INSERT INTO curated_tags (entry_key, tag)
SELECT 'psittacus', 'animal'
WHERE EXISTS (SELECT 1 FROM entries WHERE entry_key = 'psittacus')
  AND NOT EXISTS (SELECT 1 FROM curated_tags WHERE entry_key = 'psittacus');
