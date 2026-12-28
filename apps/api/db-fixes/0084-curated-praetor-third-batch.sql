-- Curated definitions and examples from causarius to contendo: errors found by /praetor,
-- checked one by one against Lewis & Short (and Gaffiot), and approved by the owner.
--
-- centuria: the 193 units were centuries; the classes were a smaller grouping (Liv. 1, 43).
-- consultor: the one who calls on a lawyer is the client (Hor. S. 1, 1, 10).
-- circumjaceo: used absolutely or with the dative, not the accusative (Liv. 37, 54, 11).
-- clavus: moving the year's nail is no example of the nail of desire (Plaut. As. 1, 3, 4).
-- collibet: found only in the past tenses. colurus: an adjective, "mutilated".
-- citharoedus: a singer to the cithara, not just a player (Varr. R. R. 2, 1, 3).
-- circumstantia: "circumstances" was missing (Quint. 5, 10, 104; Gell. 14, 1, 15).
-- claudeo, clientela, clamator, circumsto: words the English translated are restored from Caecil.
--   ap. Prisc. p. 889, Cic. Fam. 13, 64, 2, Cic. Brut. 182, and Cic. Phil. 10, 20.
-- conceptio: the singular liber, "child", is late. commolior: machina with this verb is a scheme;
--   storms set thunderbolts in motion (Lucr. 6, 255).
-- compotio: its object is the person who gets a share. conspondeo: the pledge is mutual.
-- consentes: found only in di consentes.
-- cohibeo: the jar contains the wine. concubinus: a man.
-- chele: the claws of a living animal are late (Ambrose); the Claws of the Scorpion are classical.
--
-- Each row changes only while it still has the old text, so a second run changes nothing.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0084-curated-praetor-third-batch.sql [--db <path>]

UPDATE curated_definitions
SET definition = 'of the Roman people, one of the hundred and ninety-three voting units Servius Tullius divided them into by property'
WHERE entry_key = 'centuria' AND rank = 5
  AND definition = 'of the Roman people, one of the hundred and ninety-three classes Servius Tullius divided them into by property';

UPDATE curated_sentences
SET latin = 'Consultor iuris peritum mane visitat',
    english = 'The client visits the legal expert in the morning'
WHERE entry_key = 'consultor1'
  AND latin = 'Consultor advocatum mane visitat'
  AND english = 'The adviser visits the lawyer in the morning';

UPDATE curated_sentences
SET latin = 'Pratum villae circumiacet'
WHERE entry_key = 'circumjaceo'
  AND latin = 'Pratum villam circumiacet'
  AND english = 'The meadow lies round the farmhouse';

UPDATE curated_definition_examples
SET latin = 'fixus animus clavo Cupidinis',
    english = 'a mind pinned by Cupid''s nail'
WHERE entry_key = 'clavus' AND rank = 4 AND position = 1
  AND latin = 'ex hoc die clavum anni movebis'
  AND english = 'from this day you will reckon the year''s beginning';

UPDATE curated_sentences
SET latin = 'Quod tibi collibuit facio',
    english = 'I do what has taken your fancy'
WHERE entry_key = 'collibet'
  AND latin = 'Quod tibi collibet facio'
  AND english = 'I do what pleases you';

UPDATE curated_definitions
SET definition = 'cut short'
WHERE entry_key = 'colurus' AND rank = 1
  AND definition = 'colure';

UPDATE curated_definition_examples
SET english = 'not all who own a cithara are singers to the cithara'
WHERE entry_key = 'citharoedus' AND rank = 2 AND position = 1
  AND latin = 'non omnes qui habent citharam sunt citharoedi'
  AND english = 'not all who own a lyre can play it';

INSERT INTO curated_definitions (entry_key, rank, definition)
SELECT 'circumstantia', 4, 'figuratively, the circumstances or condition of a matter'
WHERE EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'circumstantia' AND rank = 3)
  AND NOT EXISTS (SELECT 1 FROM curated_definitions WHERE entry_key = 'circumstantia' AND rank = 4);

UPDATE curated_definition_examples
SET latin = 'an ubi vos sitis, ibi consilium claudeat',
    english = 'or is good judgment to go lame where you are?'
WHERE entry_key = 'claudeo' AND rank = 3 AND position = 1
  AND latin = 'consilium claudeat'
  AND english = 'the plan is unsound';

UPDATE curated_sentences
SET latin = 'Conceptio infantis familiam beat',
    english = 'The conception of a baby blesses the family'
WHERE entry_key = 'conceptio'
  AND latin = 'Conceptio novi liberi familiam beat'
  AND english = 'The conception of a new child blesses the family';

UPDATE curated_sentences
SET latin = 'Tempestas fulmina commolitur',
    english = 'The storm sets thunderbolts in motion'
WHERE entry_key = 'commolior'
  AND latin = 'Machinam novam commolior'
  AND english = 'I set a new machine in motion';

UPDATE curated_definitions
SET definition = 'make a sharer in'
WHERE entry_key = 'compotio' AND rank = 1
  AND definition = 'grant';

UPDATE curated_sentences
SET latin = 'Foedus inter nos conspondemus',
    english = 'We pledge a treaty to each other'
WHERE entry_key = 'conspondeo'
  AND latin = 'Auxilium vicino conspondeo'
  AND english = 'I pledge help to my neighbour';

UPDATE curated_definitions
SET definition = 'di consentes, the twelve major gods of the Roman council'
WHERE entry_key = 'consentes' AND rank = 1
  AND definition = 'united';

DELETE FROM curated_definitions
WHERE entry_key = 'consentes' AND rank = 2
  AND definition = 'di consentes, the twelve major gods of the Roman council'
  AND EXISTS (
    SELECT 1 FROM curated_definitions AS first
    WHERE first.entry_key = 'consentes' AND first.rank = 1 AND first.definition = 'di consentes, the twelve major gods of the Roman council'
  );

UPDATE curated_definition_examples
SET latin = 'amplissimas clientelas acceptas a majoribus confirmare',
    english = 'to make good the great following inherited from one''s ancestors'
WHERE entry_key = 'clientela' AND rank = 3 AND position = 1
  AND latin = 'amplissimas clientelas confirmare'
  AND english = 'to make good the great following one has inherited';

UPDATE curated_definition_examples
SET latin = 'quem existimem clamatorem, quem oratorem fuisse',
    english = 'which man I judge to have been a bawler, and which an orator'
WHERE entry_key = 'clamator' AND rank = 2 AND position = 1
  AND latin = 'quem clamatorem, quem oratorem fuisse'
  AND english = 'which of them I count a bawler and which an orator';

UPDATE curated_definition_examples
SET latin = 'cum omnia nos undique fata circumstent'
WHERE entry_key = 'circumsto' AND rank = 5 AND position = 1
  AND latin = 'omnia nos undique fata circumstent'
  AND english = 'when all fates hem us in on every side';

UPDATE curated_sentences
SET latin = 'Amphora vinum cohibet',
    english = 'The amphora holds the wine'
WHERE entry_key = 'cohibeo'
  AND latin = 'Vinum in amphora cohibeo'
  AND english = 'I contain the wine in the amphora';

UPDATE curated_definitions
SET definition = 'male concubine'
WHERE entry_key = 'concubinus' AND rank = 1
  AND definition = 'concubine';

UPDATE curated_sentences
SET english = 'The male concubine lives in the villa'
WHERE entry_key = 'concubinus'
  AND latin = 'Concubinus in villa habitat'
  AND english = 'The concubine lives in the villa';

UPDATE curated_sentences
SET latin = 'Chelae Scorpionis in caelo lucent',
    english = 'The Claws of the Scorpion shine in the sky'
WHERE entry_key = 'chele'
  AND latin = 'Chele scorpionis arenam tangit'
  AND english = 'The claw of the scorpion touches the sand';
