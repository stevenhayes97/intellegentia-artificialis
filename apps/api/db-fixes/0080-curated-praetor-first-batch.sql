-- Curated definitions and examples from Aegyptus to araneus: errors found by /praetor,
-- checked one by one, and approved by the owner.
--
-- admisceo: the dative is what a thing is mixed into (aquae admixtum calorem, Cic. N. D. 2, 26),
--   the ablative is what is mixed in (aër multo calore admixtus, ib. 2, 27).
-- aedilicius: munus is the show an aedile gave, not his duty (Cic. Off. 2, 57).
-- aeratus: Cicero's joke needs "ut appellantur" to be clear (Att. 1, 16, 3): the tribuni
--   aerarii were a class of men, and "paid off" hid that.
-- ambedo, anguinus, angustiae: the English translated words the example had left out; they are
--   restored from Tac. A. 15, 5, Cat. 64, 193, and Cic. Agr. 2, 32. ambages: "maze" is not in
--   the Latin.
-- aeternalis: "the sleep of death" left out aeternalis itself.
-- ante: Roman dates count both ends, so a. d. V Kal. Apr. is 28 March.
-- aper: saltus here is a woodland glade, not a leap.
-- Roma: Romanus and Romani are related words, not a meaning of Roma.
--
-- Each row changes only while it still has the old text, so a second run changes nothing.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0080-curated-praetor-first-batch.sql [--db <path>]

UPDATE curated_definitions
SET definition = 'to mix one thing in with another, with the dative of what it is mixed into, or the ablative of what is mixed in'
WHERE entry_key = 'admisceo' AND rank = 2
  AND definition = 'to mix one thing in with another, with the ablative of what it is mixed into';

UPDATE curated_definitions
SET definition = 'related words: the adjective Romanus, Roman; Romani, the Romans'
WHERE entry_key = 'Roma' AND rank = 2
  AND definition = 'the adjective Romanus, Roman; Romani, the Romans';

UPDATE curated_definition_examples SET english = 'the public show given by an aedile'
WHERE entry_key = 'aedilicius' AND rank = 2 AND position = 1
  AND latin = 'munus aedilicium' AND english = 'an aedile''s public duty';

UPDATE curated_definition_examples
SET latin = 'tribuni non tam aerati quam, ut appellantur, aerarii',
    english = 'tribunes not so much moneyed as "treasury" men, as they are called'
WHERE entry_key = 'aeratus' AND rank = 4 AND position = 1
  AND latin = 'tribuni non tam aerati quam aerarii'
  AND english = 'tribunes not so much well-heeled as paid off';

UPDATE curated_definition_examples SET english = 'the everlasting sleep, that is, death'
WHERE entry_key = 'aeternalis' AND rank = 2 AND position = 1
  AND latin = 'aeternalis somnus' AND english = 'the sleep of death';

UPDATE curated_definition_examples SET english = 'the windings of the roads'
WHERE entry_key = 'ambages' AND rank = 3 AND position = 1
  AND latin = 'ambages viarum' AND english = 'the twists of the maze';

UPDATE curated_definition_examples
SET latin = 'vis locustarum ambederat quidquid herbidum',
    english = 'a plague of locusts had eaten away everything green'
WHERE entry_key = 'ambedo' AND rank = 2 AND position = 1
  AND latin = 'vis locustarum ambederat' AND english = 'a plague of locusts had stripped everything';

UPDATE curated_definition_examples SET latin = 'anguinus capillus Eumenidum'
WHERE entry_key = 'anguinus' AND rank = 2 AND position = 1
  AND latin = 'anguinus capillus' AND english = 'the snaky hair of the Furies';

UPDATE curated_definition_examples
SET latin = 'Corinthus posita in angustiis atque in faucibus Graeciae',
    english = 'Corinth, set in the narrows and gateway of Greece'
WHERE entry_key = 'angustiae' AND rank = 3 AND position = 1
  AND latin = 'Corinthus posita in angustiis' AND english = 'Corinth set in the narrows of Greece';

UPDATE curated_definition_examples
SET english = 'the fifth day before the first of April (28 March, counting inclusively)'
WHERE entry_key = 'ante' AND rank = 8 AND position = 1
  AND latin = 'ante diem quintum Kalendas Apriles' AND english = 'the fifth day before the first of April';

UPDATE curated_definition_examples
SET english = 'to catch two boars in one glade, our two birds with one stone'
WHERE entry_key = 'aper1' AND rank = 3 AND position = 1
  AND latin = 'uno saltu duos apros capere'
  AND english = 'to take two boars at one leap, our two birds with one stone';
