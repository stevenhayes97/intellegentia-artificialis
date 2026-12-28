-- Curated entries whose definition and example sentence did not match: checked one by one against
-- Lewis & Short, and approved by the owner.
--
-- Most had a first definition that only carried the Latin word into English (viscus "viscera",
-- rictus "rictus"), while the sentence below it used the plain meaning.
--
-- viscus: classical prose uses only the plural; "flesh" was missing (Cic. Tusc. 2, 8, 20; N. D. 2, 159).
-- scortor: the one who goes to prostitutes, not the prostitute (Varr. L. L. 7, 84).
-- devotio: "loyalty" is late (Treb. Poll. Gall. 14); the classical sense is the vow of the Decii
--   (Cic. N. D. 3, 6, 15). conversatio: keeping company, not talk (Sen. Ep. 7, 1).
-- stadium: the accusative is the race run (Cic. Off. 3, 10, 42).
-- attenuo: Pompey's approach weakened the war, his arrival ended it (Cic. Imp. Pomp. 11, 30).
-- mutilo: hostium could be read with exercitus.
-- praeuro: "scorch" rests on a doubtful reading (Col. Arb. 11, 2); stakes are what is praeustum
--   (Caes. B. G. 5, 40).
--
-- A cognate that a learner may search for stays at the end of its definition (occiput, rictus).
--
-- Each row changes only while it still has the old text, so a second run changes nothing.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0086-curated-definition-sentence-mismatches.sql [--db <path>]

UPDATE curated_definitions
SET definition = 'an internal organ; in the plural, the internal organs, viscera'
WHERE entry_key = 'viscus1' AND rank = 1
  AND definition = 'viscera';

-- viscus: make room for "flesh" at rank 2, before the senses that come from it.
INSERT INTO curated_definitions (entry_key, rank, definition)
SELECT entry_key, 4, definition
FROM curated_definitions
WHERE entry_key = 'viscus1' AND rank = 3
  AND definition = 'figuratively, the depths or inmost part of something'
  AND NOT EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'viscus1' AND rank = 4);

UPDATE curated_definitions
SET definition = 'offspring'
WHERE entry_key = 'viscus1' AND rank = 3
  AND definition = 'figuratively, the depths or inmost part of something';

UPDATE curated_definitions
SET definition = 'the flesh beneath the skin'
WHERE entry_key = 'viscus1' AND rank = 2
  AND definition = 'offspring';

UPDATE curated_sentences
SET latin = 'Medicus viscera inspicit',
    english = 'The doctor examines the internal organs'
WHERE entry_key = 'viscus1'
  AND latin = 'Viscus in libro medici nominatur'
  AND english = 'The internal organ is named in the doctor''s book';

UPDATE curated_definitions
SET definition = 'the open mouth, gaping jaws, rictus'
WHERE entry_key = 'rictus' AND rank = 1
  AND definition = 'rictus';

UPDATE curated_definitions
SET definition = 'consort with prostitutes'
WHERE entry_key = 'scortor' AND rank = 1
  AND definition = 'whore';

UPDATE curated_definitions
SET definition = 'back of the head, occiput'
WHERE entry_key = 'occipitium' AND rank = 1
  AND definition = 'occiput';

UPDATE curated_definitions
SET definition = 'stalk of a fruit or leaf'
WHERE entry_key = 'pediculus1' AND rank = 1
  AND definition = 'pedicle';

UPDATE curated_definitions
SET definition = 'furnish with windows or openings, fenestrate'
WHERE entry_key = 'fenestro' AND rank = 1
  AND definition = 'fenestrate';

UPDATE curated_definitions
SET definition = 'choice'
WHERE entry_key = 'optio1' AND rank = 1
  AND definition = 'option';

UPDATE curated_definitions
SET definition = 'work, activity'
WHERE entry_key = 'operatio' AND rank = 1
  AND definition = 'operation';

UPDATE curated_definitions
SET definition = 'pour in by drops'
WHERE entry_key = 'instillo' AND rank = 1
  AND definition = 'instil';

UPDATE curated_definitions
SET definition = 'strike back, cause to rebound, reverberate'
WHERE entry_key = 'reverbero' AND rank = 1
  AND definition = 'reverberate';

UPDATE curated_definitions
SET definition = 'press down'
WHERE entry_key = 'deprimo' AND rank = 1
  AND definition = 'depress';

UPDATE curated_definitions
SET definition = 'a wrong'
WHERE entry_key = 'injuria' AND rank = 1
  AND definition = 'injury';

UPDATE curated_definitions
SET definition = 'break out again, recrudesce'
WHERE entry_key = 'recrudesco' AND rank = 1
  AND definition = 'recrudesce';

UPDATE curated_definitions
SET definition = 'a going before'
WHERE entry_key = 'antecessio' AND rank = 1
  AND definition = 'antecedent';

UPDATE curated_sentences
SET latin = 'Devotio consulis exercitum servat',
    english = 'The consul''s vowing of himself to death saves the army'
WHERE entry_key = 'devotio'
  AND latin = 'Devotio militum ducem movet'
  AND english = 'The devotion of the soldiers moves the general';

UPDATE curated_sentences
SET english = 'The old man''s company refreshes me'
WHERE entry_key = 'conversatio'
  AND latin = 'Conversatio cum sene me recreat'
  AND english = 'Conversation with the old man refreshes me';

UPDATE curated_definition_examples
SET english = 'he who runs a race'
WHERE entry_key = 'stadium' AND rank = 4 AND position = 1
  AND latin = 'qui stadium currit'
  AND english = 'he who runs in the stadium';

UPDATE curated_definition_examples
SET english = 'a war weakened'
WHERE entry_key = 'attenuo' AND rank = 2 AND position = 1
  AND latin = 'bellum attenuatum'
  AND english = 'a war worn down to nothing';

UPDATE curated_sentences
SET latin = 'Exercitus aciem hostium mutilat'
WHERE entry_key = 'mutilo'
  AND latin = 'Exercitus hostium aciem mutilat'
  AND english = 'The army cripples the enemy battle line';

UPDATE curated_sentences
SET latin = 'Miles sudem igni praeurit',
    english = 'The soldier chars the point of the stake in the fire'
WHERE entry_key = 'praeuro'
  AND latin = 'Sol herbam praeurit'
  AND english = 'The sun scorches the grass';
