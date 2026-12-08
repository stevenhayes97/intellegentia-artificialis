-- gigas, a giant, was shown as a proper noun with no learner definitions.
--
-- Lewis & Short prints the headword capitalized (Gĭgās, antis, m.) because the
-- article is mostly about the Giants of myth, so the entry was keyed `Gigas`:
-- the word page tagged it "proper noun", search marked it "pn", and the
-- declension table capitalized every form. The word is an ordinary noun for
-- any giant (the Vulgate's gigantem, acc. giganta in Statius and Martial), and
-- the sentence generator already offers it as "a giant (gigas)".
--
-- Renames the entry to `gigas` (headword gĭgās) in every table keyed by entry,
-- adds learner definitions and a sample sentence, and an "In the plural" note,
-- since Lewis & Short says the word is "usually in plur.: Gigantes".
--
-- Idempotent: the rename runs only while `Gigas` exists and `gigas` does not;
-- the inserts skip rows that are already there.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0031-gigas-common-noun.sql [--db <path>]

CREATE TEMP TABLE rename_0031 AS
SELECT 'Gigas' AS old_key, 'gigas' AS new_key
WHERE EXISTS (SELECT 1 FROM entries WHERE entry_key = 'Gigas')
  AND NOT EXISTS (SELECT 1 FROM entries WHERE entry_key = 'gigas');

-- pronunciations references entries, so park its row while the key changes.
CREATE TEMP TABLE pronunciation_0031 AS
SELECT * FROM pronunciations WHERE entry_key IN (SELECT old_key FROM rename_0031);
DELETE FROM pronunciations WHERE entry_key IN (SELECT old_key FROM rename_0031);

UPDATE entries
SET entry_key = 'gigas',
    title_orthography = 'gĭgās',
    raw_json = json_set(raw_json, '$.key', 'gigas', '$.title_orthography', 'gĭgās')
WHERE entry_key IN (SELECT old_key FROM rename_0031);

UPDATE senses SET entry_key = 'gigas' WHERE entry_key IN (SELECT old_key FROM rename_0031);
UPDATE entry_forms SET entry_key = 'gigas' WHERE entry_key IN (SELECT old_key FROM rename_0031);
UPDATE entry_extra SET entry_key = 'gigas' WHERE entry_key IN (SELECT old_key FROM rename_0031);
UPDATE curated_definitions SET entry_key = 'gigas' WHERE entry_key IN (SELECT old_key FROM rename_0031);
UPDATE curated_sentences SET entry_key = 'gigas' WHERE entry_key IN (SELECT old_key FROM rename_0031);
UPDATE curated_skips SET entry_key = 'gigas' WHERE entry_key IN (SELECT old_key FROM rename_0031);
UPDATE curated_tags SET entry_key = 'gigas' WHERE entry_key IN (SELECT old_key FROM rename_0031);
UPDATE curated_plural_senses SET entry_key = 'gigas' WHERE entry_key IN (SELECT old_key FROM rename_0031);

-- 0014 (derived) rebuilds this row from the new headword when run-all re-runs it;
-- this keeps the entry pronounced when the file is applied on its own.
INSERT INTO pronunciations
SELECT 'gigas', lower(substr(headword, 1, 1)) || substr(headword, 2),
       lower(substr(syllables, 1, 1)) || substr(syllables, 2),
       syllable_count, stress_syllable, academic, simplified, stress_certain, source
FROM pronunciation_0031
WHERE EXISTS (SELECT 1 FROM entries WHERE entry_key = 'gigas')
  AND NOT EXISTS (SELECT 1 FROM pronunciations WHERE entry_key = 'gigas');

INSERT INTO curated_definitions (entry_key, rank, definition)
SELECT 'gigas', rank, definition
FROM (
  SELECT 1 AS rank, 'giant' AS definition
  UNION ALL SELECT 2, 'a giant, a man or creature of huge size'
  UNION ALL SELECT 3, 'in the plural, the Giants of myth, sons of Earth who stormed heaven and were struck down by Jupiter''s thunderbolt: gigantum more bellare, to make war like the Giants'
)
WHERE EXISTS (SELECT 1 FROM entries WHERE entry_key = 'gigas')
  AND NOT EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'gigas');

INSERT INTO curated_sentences (entry_key, latin, english)
SELECT 'gigas', 'Gigas saxum ingens in mare iacit', 'The giant throws a huge rock into the sea'
WHERE EXISTS (SELECT 1 FROM entries WHERE entry_key = 'gigas')
  AND NOT EXISTS (SELECT 1 FROM curated_sentences WHERE entry_key = 'gigas');

INSERT INTO curated_plural_senses (entry_key, rank, plural, singular, meaning, latin, english, note)
SELECT 'gigas', 1, 'gigantes',
  'a giant',
  'the Giants, the sons of Earth who stormed heaven and were buried under Etna by Jupiter',
  'Juppiter [gigantes] fulmine percussit.', 'Jupiter struck the Giants with his thunderbolt.',
  'Lewis & Short notes the word is usually plural. The singular is rarer and mostly poetic; its accusative is gigantem or, in the Greek form, giganta. The Giants are often capitalized (Gigantes), like the Titans.'
WHERE EXISTS (SELECT 1 FROM entries WHERE entry_key = 'gigas')
  AND NOT EXISTS (SELECT 1 FROM curated_plural_senses WHERE entry_key = 'gigas');

DROP TABLE rename_0031;
DROP TABLE pronunciation_0031;
