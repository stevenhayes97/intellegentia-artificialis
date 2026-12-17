-- gallus was curated only as "cock", so English search for "rooster" missed it,
-- and the word page used a gloss that reads as dated or crude to many learners.
-- The flashcards, the word icon and the vocabulary ladder already call it
-- "rooster".
--
-- Puts "rooster" first and keeps "cock" (Lewis & Short's "a cock, dunghill-cock")
-- as the second word of the gloss, as 0028 did for corvus. The sample sentence's
-- English follows. Rank 2 keeps "cock-crow", the usual English for cantus galli.
--
-- Idempotent: each update matches only the old text.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0053-gallus-rooster.sql [--db <path>]

UPDATE curated_definitions
SET definition = 'rooster, cock'
WHERE entry_key = 'gallus1' AND rank = 1 AND definition = 'cock';

UPDATE curated_sentences
SET english = 'The rooster crows before dawn'
WHERE entry_key = 'gallus1' AND english = 'The cock crows before dawn';
