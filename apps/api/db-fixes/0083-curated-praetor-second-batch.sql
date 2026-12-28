-- Curated definitions and examples from aratio to causalis: errors found by /praetor,
-- checked one by one against Lewis & Short, and approved by the owner.
--
-- avius: se abdidit is "hid himself" (Verg. A. 11, 810).
-- aspello: the person is driven away from death, not death from the person (Att. ap. Cic. Tusc. 2, 25).
-- auro: Lewis & Short finds the finite verb in one doubtful example only; auratus is the usual form.
-- aversio: Lewis & Short and Gaffiot limit the literal sense to set phrases such as per
--   aversionem emere (Dig. 18, 6, 4). ex aversione rests on a disputed reading (B. Hisp. 22).
-- avolo: "fly to" is advolo, which Lewis & Short sets against avolo.
-- calamitas: nostri is "our" (Ter. Eun. 1, 1, 34).
-- blatta: a cockroach, chafer, or moth, not a grub (Verg. G. 4, 243).
-- caneo, calator, aspiro, astrepo: the English translated words the example had left out; they are
--   restored from Verg. A. 5, 416, Plaut. Merc. 5, 2, 11, Cels. 2, 17, and Tac. A. 11, 17.
-- bimus: altera is "another", beside one veteran legion (Planc. ap. Cic. Fam. 10, 24, 3).
-- caesariatus: said of the Numidians who wear the helmets, not of a helmet (Tert. Pall. 4).
-- arcarius: nomina is plural. captivus: nothing in the Latin says "alive" (Liv. 31, 46, 16).
-- castra: the feminine castra, ae is a rarity in Attius; the word learners meet is castra, ōrum, n.
-- bidental: the bidental is itself the sacred place.
-- caliginosus: the Latin is "a murky night"; the future is what Horace means by it (C. 3, 29, 30).
--
-- Each row changes only while it still has the old text, so a second run changes nothing.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0083-curated-praetor-second-batch.sql [--db <path>]

UPDATE curated_definition_examples
SET english = 'straying from the path, he hid himself in the hills'
WHERE entry_key = 'avius' AND rank = 4 AND position = 1
  AND latin = 'avius in montes se abdidit'
  AND english = 'he went astray into the high hills';

UPDATE curated_definition_examples
SET english = 'to drive someone far away from death'
WHERE entry_key = 'aspello' AND rank = 3 AND position = 1
  AND latin = 'longe a leto aspellere'
  AND english = 'to hold death far off';

UPDATE curated_sentences
SET latin = 'Statua aurata in templo stat',
    english = 'The gilded statue stands in the temple'
WHERE entry_key = 'auro'
  AND latin = 'Statuam auro'
  AND english = 'I gild the statue';

UPDATE curated_sentences
SET latin = 'Mercator vinum per aversionem emit',
    english = 'The merchant buys the wine in the lump'
WHERE entry_key = 'aversio'
  AND latin = 'Aversio oculorum amicum offendit'
  AND english = 'The turning away of the eyes offends the friend';

UPDATE curated_sentences
SET english = 'I fly away to the tall tree'
WHERE entry_key = 'avolo'
  AND latin = 'Ad altam arborem avolo'
  AND english = 'I fly to the tall tree';

UPDATE curated_definition_examples
SET english = 'the blight of our farm, said of a girl'
WHERE entry_key = 'calamitas' AND rank = 3 AND position = 1
  AND latin = 'nostri fundi calamitas'
  AND english = 'the blight of my farm, said of a girl';

UPDATE curated_definition_examples
SET english = 'the light-shunning cockroach'
WHERE entry_key = 'blatta1' AND rank = 2 AND position = 1
  AND latin = 'blatta lucifuga'
  AND english = 'the light-shunning grub';

UPDATE curated_definition_examples
SET latin = 'temporibus geminis canebat sparsa senectus',
    english = 'old age showed grey, scattered over both temples'
WHERE entry_key = 'caneo' AND rank = 2 AND position = 1
  AND latin = 'canebat sparsa senectus'
  AND english = 'old age showed grey about the temples';

UPDATE curated_definition_examples
SET latin = 'egomet mihi comes, calator, equus, agaso, armiger',
    english = 'I am my own companion, attendant, horse, groom and armour-bearer'
WHERE entry_key = 'calator' AND rank = 3 AND position = 1
  AND latin = 'comes calator equus agaso armiger'
  AND english = 'my own companion, attendant, horse, groom and armour-bearer';

UPDATE curated_definition_examples
SET english = 'another legion, two years in service'
WHERE entry_key = 'bimus' AND rank = 3 AND position = 1
  AND latin = 'altera legio bima'
  AND english = 'the second legion two years in service';

UPDATE curated_definitions
SET definition = 'of people, wearing a helmet plumed with horsehair'
WHERE entry_key = 'caesariatus' AND rank = 3
  AND definition = 'of a helmet plumed with horsehair';

UPDATE curated_definition_examples
SET latin = 'ne ad eum frigus aspiret'
WHERE entry_key = 'aspiro' AND rank = 3 AND position = 1
  AND latin = 'ne frigus aspiret'
  AND english = 'so that no chill blows on him';

UPDATE curated_definition_examples
SET latin = 'astrepebat huic vulgus',
    english = 'the crowd roared approval at him'
WHERE entry_key = 'astrepo' AND rank = 3 AND position = 1
  AND latin = 'astrepebat vulgus'
  AND english = 'the crowd roared him on';

UPDATE curated_definition_examples
SET english = 'debts of actual coin paid over'
WHERE entry_key = 'arcarius' AND rank = 2 AND position = 1
  AND latin = 'nomina arcaria'
  AND english = 'a debt of actual coin paid over';

UPDATE curated_definition_examples
SET english = 'captive persons, prisoners'
WHERE entry_key = 'captivus' AND rank = 2 AND position = 1
  AND latin = 'captiva corpora'
  AND english = 'prisoners taken alive';

UPDATE entries SET title_genitive = 'ōrum'
WHERE entry_key = 'castra' AND title_genitive = 'ōrum and ae';

UPDATE curated_sentences
SET latin = 'Bidental locus sacer est',
    english = 'The lightning shrine is a sacred place'
WHERE entry_key = 'bidental'
  AND latin = 'Bidental locum sacrum signat'
  AND english = 'The lightning shrine marks a sacred place';

UPDATE curated_definition_examples
SET english = 'a murky night, Horace''s image for the uncertain future'
WHERE entry_key = 'caliginosus' AND rank = 4 AND position = 1
  AND latin = 'caliginosa nox'
  AND english = 'the darkness of a future no one can read';
