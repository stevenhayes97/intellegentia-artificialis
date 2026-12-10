-- Errors and weak glosses found in an audit of the curated learner layer
-- (curated_definitions, curated_sentences): every sentence was parsed with the
-- form recognizer, every gloss was linted, and the vocabulary-ladder words were
-- read in full against Lewis & Short.
--
-- Errors:
--   saucio       sentence "Hostis militem saucit": saucio is first conjugation, sauciat.
--   detrimentum  rank 3 held an em dash.
--   parvus       rank 4 glossed quominus with no word of how it belongs to parvus
--                (quo minus, minus being the neuter comparative).
--   oppidum      rank 2 said only Rome is called urbs; urbs is any large city,
--                and Urbs on its own means Rome.
--   delubrum     sentence used the rare fourth-declension ablative lauru; lauro is
--                the usual form.
--
-- Glosses that put a rare or Lewis & Short-first sense ahead of the one a learner
-- needs (the flashcards papered over the first three in flashcard-entries.json):
--   liber4    bark before book, and a sentence about bark in the School unit.
--   infans    speechless before infant.
--   pedes     on foot before foot-soldier.
--   oro       had no sense "pray".
--   pater     no patres, senators; "ancestors" did not say it is plural.
--   pes       no foot as a measure of length; rank 2 was a bare "sheet" (a sail rope).
--   navis     rank 2 was a Plautine euphemism; now last.
--   quoque1   ne ... quoque with no word that the classical form is ne ... quidem.
--   victima   "sacrifice" reads as the act; it is the animal.
--   curia, manumitto, lictor, nomenclator, interregnum: rank 1 only repeated the
--             headword (or an obscure English cognate), with nothing to explain it.
--
-- A rewritten entry is deleted and re-inserted only while its old text is still
-- there, and inserted only when the entry has no rows, so re-running changes
-- nothing. Rows that earlier fixes find by rank (0009: oro 2, parvus 4, pedes 3,
-- pes 3) keep their rank and text, so the whole chain still re-runs cleanly.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0038-curated-latin-audit.sql [--db <path>]

-- Single-row corrections.

UPDATE curated_sentences SET latin = 'Hostis militem sauciat'
WHERE entry_key = 'saucio' AND latin = 'Hostis militem saucit';

UPDATE curated_sentences SET latin = 'Delubrum lauro ornatur'
WHERE entry_key = 'delubrum' AND latin = 'Delubrum lauru ornatur';

UPDATE curated_definitions
SET definition = 'ne quid respublica detrimenti capiat, "that the state come to no harm", the formula investing the consuls with emergency powers'
WHERE entry_key = 'detrimentum' AND rank = 3 AND definition LIKE '%—%';

UPDATE curated_definitions
SET definition = 'from the neuter comparative minus, quominus (quo minus), so that... not (after verbs of hindering or preventing)'
WHERE entry_key = 'parvus' AND rank = 4 AND definition LIKE 'quominus%';

UPDATE curated_definitions
SET definition = 'oppidum vs urbs: oppidum is a town of any size, urbs a large city, and Urbs on its own means Rome'
WHERE entry_key = 'oppidum' AND rank = 2 AND definition LIKE '%which alone is called urbs%';

UPDATE curated_definitions
SET definition = 'ne ... quoque, not even, a rare early form of the usual ne ... quidem'
WHERE entry_key = 'quoque1' AND rank = 2 AND definition = 'ne ... quoque, not even that';

UPDATE curated_definitions SET definition = 'sacrificial animal'
WHERE entry_key = 'victima' AND rank = 1 AND definition = 'sacrifice';

-- Rewritten entries: delete while the old text is there, then insert when empty.

DELETE FROM curated_definitions WHERE entry_key = 'liber4'
  AND EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'liber4' AND rank = 1 AND definition = 'bark');
INSERT INTO curated_definitions (entry_key, rank, definition)
SELECT 'liber4', column1, column2 FROM (VALUES
  (1, 'book'),
  (2, 'bark'),
  (3, 'the inner bark of a tree, which was written on before papyrus, and so came to mean a book'),
  (4, 'a chapter, a division of a longer work'),
  (5, 'register, list, catalogue'),
  (6, 'letter, epistle'))
WHERE NOT EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'liber4');
UPDATE curated_sentences SET latin = 'Liber in mensa iacet', english = 'The book lies on the table'
WHERE entry_key = 'liber4' AND latin = 'Liber a trunco pendet';

DELETE FROM curated_definitions WHERE entry_key = 'infans'
  AND EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'infans' AND rank = 1 AND definition = 'speechless');
INSERT INTO curated_definitions (entry_key, rank, definition)
SELECT 'infans', column1, column2 FROM (VALUES
  (1, 'infant, baby'),
  (2, 'speechless'),
  (3, 'as a noun, a young child, a baby, including the unborn'),
  (4, 'not yet able to speak, young, little'),
  (5, 'not capable of speech, not eloquent'),
  (6, 'childish, silly'))
WHERE NOT EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'infans');
INSERT INTO curated_sentences (entry_key, latin, english)
SELECT 'infans', 'Infans in cunis dormit', 'The baby sleeps in the cradle'
WHERE NOT EXISTS (SELECT 1 FROM curated_sentences WHERE entry_key = 'infans');

DELETE FROM curated_definitions WHERE entry_key = 'pedes'
  AND EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'pedes' AND rank = 1 AND definition = 'on foot');
INSERT INTO curated_definitions (entry_key, rank, definition)
SELECT 'pedes', column1, column2 FROM (VALUES
  (1, 'foot soldier'),
  (2, 'on foot'),
  (3, 'equites peditesque, cavalry and infantry ("the whole army" or "everyone")'))
WHERE NOT EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'pedes');

UPDATE curated_definitions SET definition = 'beg, pray'
WHERE entry_key = 'oro' AND rank = 1 AND definition = 'beg';
INSERT INTO curated_definitions (entry_key, rank, definition)
SELECT 'oro', 4, 'to pray to a god, to ask the gods for something: deos orare, to pray to the gods'
WHERE NOT EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'oro' AND rank = 4);

DELETE FROM curated_definitions WHERE entry_key = 'pater'
  AND EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'pater' AND rank = 2 AND definition = 'ancestors');
INSERT INTO curated_definitions (entry_key, rank, definition)
SELECT 'pater', column1, column2 FROM (VALUES
  (1, 'father'),
  (2, 'in the plural, ancestors; senators'),
  (3, 'patres conscripti, "enrolled fathers", the form of address to the senate'),
  (4, 'pater familias, the head of a household'),
  (5, 'in Christian Latin, Pater, God the Father'))
WHERE NOT EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'pater');

UPDATE curated_definitions SET definition = 'foot (a measure of length)'
WHERE entry_key = 'pes' AND rank = 2 AND definition = 'sheet';
INSERT INTO curated_definitions (entry_key, rank, definition)
SELECT 'pes', 6, 'the Roman foot, about 29.6 cm, divided into twelve unciae or sixteen digiti'
WHERE NOT EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'pes' AND rank = 6);

DELETE FROM curated_definitions WHERE entry_key = 'navis'
  AND EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'navis' AND rank = 2 AND definition LIKE '%genitals%');
INSERT INTO curated_definitions (entry_key, rank, definition)
SELECT 'navis', column1, column2 FROM (VALUES
  (1, 'ship'),
  (2, 'figuratively, the ship of state (of political affairs)'),
  (3, 'in Plautus, as a euphemism, the female genitals'))
WHERE NOT EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'navis');

DELETE FROM curated_definitions WHERE entry_key = 'curia'
  AND EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'curia' AND rank = 1 AND definition = 'curia');
INSERT INTO curated_definitions (entry_key, rank, definition)
SELECT 'curia', column1, column2 FROM (VALUES
  (1, 'senate house'),
  (2, 'senate'),
  (3, 'by extension, the Senate itself, the assembled body'),
  (4, 'originally, one of the thirty curiae into which the early Roman people was divided, and the building where one met'))
WHERE NOT EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'curia');
UPDATE curated_sentences SET english = 'The old senate house stands near the forum'
WHERE entry_key = 'curia' AND english = 'The old curia stands near the forum';

UPDATE curated_definitions SET definition = 'free (a slave)'
WHERE entry_key = 'manumitto' AND rank = 1 AND definition = 'manumit';
INSERT INTO curated_definitions (entry_key, rank, definition)
SELECT 'manumitto', 2, 'to set a slave free by one of the formal legal procedures, to manumit'
WHERE NOT EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'manumitto' AND rank = 2);
UPDATE curated_sentences SET english = 'I set my cook free'
WHERE entry_key = 'manumitto' AND english = 'I manumit my cook';

INSERT INTO curated_definitions (entry_key, rank, definition)
SELECT 'lictor', 2, 'an attendant who walked before a magistrate carrying the fasces, the bundle of rods that stood for his power'
WHERE NOT EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'lictor' AND rank = 2);

INSERT INTO curated_definitions (entry_key, rank, definition)
SELECT 'nomenclator', 2, 'a slave who told his master the names of the people he met, much used by candidates canvassing for votes'
WHERE NOT EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'nomenclator' AND rank = 2);

INSERT INTO curated_definitions (entry_key, rank, definition)
SELECT 'interregnum', 2, 'the gap between two reigns, and in the Republic between two pairs of consuls, filled by an interrex who held power for five days'
WHERE NOT EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'interregnum' AND rank = 2);
