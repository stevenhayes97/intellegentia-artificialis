-- Curated definitions and examples from contentio to dissero1: errors found by /praetor,
-- checked one by one against Lewis & Short (and Gaffiot), and approved by the owner.
--
-- dies: the idiom takes the accusative, diem dicere. demiror: qui is "how" here (Plaut. Am. 2, 2, 133).
-- crimen: "accusation" stood twice, and "crime" was missing (Lucr. 3, 49).
-- creatrix: a poetic word, used of nature (Lucr. 1, 630), not of a mother at home.
-- convena: the noun is found only in the plural (Cic. de Or. 1, 9, 37); the singular is an adjective.
-- derigesco: found only in the perfect (Verg. A. 3, 260).
-- dispesco: separates one thing from another; it does not share out (Plin. 5, 9, 10).
-- dissereno: impersonal when it means "clear up" (Plin. 18, 35, 82).
-- depono: the English is an infinitive. deductus: a note on usage stood as a second sense.
-- deseco: capillus in the singular is the hair, not a lock. digestio: orno is "adorn", not "tidy".
-- decimanus: the porta decumana faced away from the enemy, opposite the porta praetoria.
--   Lewis & Short calls it "the main entrance", which a learner would take for the front gate.
-- crimino: no genitive of the charge is recorded; aliquem apud aliquem is (Plaut. Ps. 1, 5, 78).
-- cor: the heart is what pulso strikes (Verg. G. 3, 105); a beating heart palpitat.
-- contractio: contractio nervorum is a cramp of the sinews (Scrib. Comp. 255).
--
-- Each row changes only while it still has the old text, so a second run changes nothing.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0087-curated-praetor-fourth-batch.sql [--db <path>]

UPDATE curated_definitions
SET definition = 'diem dicere alicui, to summon someone to trial, set a day for their prosecution'
WHERE entry_key = 'dies' AND rank = 5
  AND definition = 'dies dicere alicui, to summon someone to trial, set a day for their prosecution';

UPDATE curated_definition_examples
SET english = 'I wonder how he knows'
WHERE entry_key = 'demiror' AND rank = 2 AND position = 1
  AND latin = 'demiror qui sciat'
  AND english = 'I wonder who could know';

UPDATE curated_definitions
SET definition = 'crime, fault, offence'
WHERE entry_key = 'crimen' AND rank = 2
  AND definition = 'accusation';

UPDATE curated_sentences
SET latin = 'Natura rerum creatrix est',
    english = 'Nature is the creator of things'
WHERE entry_key = 'creatrix'
  AND latin = 'Creatrix filium ad cenam vocat'
  AND english = 'The mother calls her son to dinner';

UPDATE curated_definitions
SET definition = 'coming together, meeting (adjective)'
WHERE entry_key = 'convena' AND rank = 1
  AND definition = 'assembled';

UPDATE curated_sentences
SET latin = 'Convenae ex agris ad ludos properant',
    english = 'The strangers hurry from the fields to the games'
WHERE entry_key = 'convena'
  AND latin = 'Convena ex agris ad ludos properat'
  AND english = 'The newcomer hurries from the fields to the games';

UPDATE curated_sentences
SET latin = 'Toga madida frigore deriguit',
    english = 'The wet toga stiffened in the cold'
WHERE entry_key = 'derigesco'
  AND latin = 'Toga madida frigore derigescit'
  AND english = 'The wet toga stiffens in the cold';

UPDATE curated_sentences
SET latin = 'Nilus Africam ab Aethiopia dispescit',
    english = 'The Nile separates Africa from Ethiopia'
WHERE entry_key = 'dispesco'
  AND latin = 'Gregem pastoribus dispesco'
  AND english = 'I divide the flock among the shepherds';

UPDATE curated_sentences
SET latin = 'Post imbrem disserenat',
    english = 'It clears up after the rain',
    third_note = 'impersonal when it means "clear up"'
WHERE entry_key = 'dissereno'
  AND latin = 'Caelum post imbrem disserenat'
  AND english = 'The sky clears up after the rain';

UPDATE curated_definition_examples
SET latin = 'arma deponere'
WHERE entry_key = 'depono' AND rank = 3 AND position = 1
  AND latin = 'depono arma'
  AND english = 'to lay down arms';

UPDATE curated_definitions
SET definition = 'a dragging down (of a weight; rare)'
WHERE entry_key = 'deductus3' AND rank = 1
  AND definition = 'a dragging down';

DELETE FROM curated_definitions
WHERE entry_key = 'deductus3' AND rank = 2
  AND definition = 'said of a weight, and rare';

UPDATE curated_sentences
SET english = 'I cut off the hair with scissors'
WHERE entry_key = 'deseco'
  AND latin = 'Capillum forfice deseco'
  AND english = 'I cut off a lock of hair with scissors';

UPDATE curated_sentences
SET english = 'The arrangement of the clothes adorns the bedroom'
WHERE entry_key = 'digestio'
  AND latin = 'Digestio vestium cubiculum ornat'
  AND english = 'The arrangement of the clothes tidies the bedroom';

UPDATE curated_definitions
SET definition = 'of the tenth cohort or tenth legion; porta decumana, the rear gate of a Roman camp'
WHERE entry_key = 'decimanus' AND rank = 3
  AND definition = 'of the tenth cohort or tenth legion; porta decumana, the main gate of a Roman camp';

UPDATE curated_sentences
SET latin = 'Servum apud dominum crimino',
    english = 'I accuse the slave before his master'
WHERE entry_key = 'crimino'
  AND latin = 'Servum furti crimino'
  AND english = 'I accuse the slave of theft';

UPDATE curated_sentences
SET latin = 'Cor meum celeriter palpitat'
WHERE entry_key = 'cor'
  AND latin = 'Cor meum celeriter pulsat'
  AND english = 'My heart beats quickly';

UPDATE curated_sentences
SET english = 'The cramp in the sinew hinders the athlete'
WHERE entry_key = 'contractio'
  AND latin = 'Contractio nervi athletam impedit'
  AND english = 'The contraction of the muscle hinders the athlete';
