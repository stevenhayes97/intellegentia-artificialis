-- Errors found in a full read of the curated learner layer: all 8,389 example
-- sentences (curated_sentences), all 3,924 definition examples
-- (curated_definition_examples), the 35 plural senses, and a check of the
-- definitions (curated_definitions) of every vocabulary-ladder word plus a
-- random sample. Each change was checked against the bundled Lewis & Short.
-- Only project-written text changes; Lewis & Short senses are untouched.
--
-- Example sentences
--   affor       "Hospitem affor": L&S notes affor is not found in the first
--               person singular present. Third person, as attested.
--   apo         "Funem ad palum apo": apo survives only in the participle aptus.
--   anticipo    "Vigilias anticipo" (I am awake ahead of the watches) is a
--               calque of Vulg. Ps. 76:5 and reads oddly; L&S's classical use
--               is Cic. Att. 8, 14 (anticipes molestiam).
--   boiae       Collars on oxen: boiae are collars or fetters for prisoners and
--               slaves (Plaut. As. 550); the ox (bos) is only the etymology.
--   coepio      "Laborare coepio": the present stem is ante-classical and very
--               rare; the perfect coepi is the normal form.
--   centeni     A distributive shown as a plain "a hundred". Now distributive,
--               after Hirt. B. Alex. 48 (centenos sestertios militibus).
--   converso    The active means turn round; "live among" is the deponent
--               conversor.
--   decurio1    "in decem partes decurio", into ten parts: decurio means to
--               divide into decuries, squads of ten (Liv. 22, 38).
--   cuppedia    "the cook's daintiness": cuppedia is a fondness for dainties
--               (Cic. Tusc. 4, 26), not a cook's skill.
--   divulgo     novitas means newness or novelty, never news.
--   ferruumino  The sentence copied a digitization slip in the headword; the
--               verb is ferrumino (L&S's own citations spell it so).
--   fluor       molendinum is late Latin (Augustine), out of place here; mola.
--   infitiae    The noun is found only in the accusative, in infitias ire
--               (Nep. Epam. 10, 4; Liv. 10, 10, 8).
--   matula      A pot keeping olives reads as a joke: matula is above all the
--               chamber pot (Plaut. Most. 386).
--   pascha      "ad Hierosolymam": a city name takes the bare accusative, and
--               the classical form is neuter plural Hierosolyma (Cic. Flacc. 67).
--   recutio     The verb is transitive, strike back, make rebound (Verg. A. 2,
--               52 utero recusso). Gloss and sentence both corrected.
--   praepedio   "funi": the ablative of funis is fune (funi only in Lucretius).
--   salutatrix  A salutatrix is one who comes to greet (Juv. 5, 21; Mart. 7,
--               87, 6 of a magpie), not a host's door-keeper.
--   spisso      salsa is not a classical noun for sauce; ius.
--   tricor      The verb means to make difficulties, play for time (Cic. Att.
--               14, 19, 4), never to shuffle about. Gloss and sentence corrected.
--
-- Definitions
--   pendo 3     a stray quotation mark and space in "magni pendere, ".
--   divido 5    an example cut off mid-sentence (flumen ... dividit, the river
--               separates...). Now Caesar's sentence in full (B. G. 1, 2, 3).
--
-- Definition examples
--   accipio 8/2      "vulnus" on its own for "to be wounded": vulnus accipere.
--   adjungo 5/1, juxta 5/1  English was empty. (Bare lists of forms, such as
--                    in1 5 and ce 4, keep no English by design.)
--   apparitor 2/1    the Latin column held English ("a lictor").
--   aurarius1 2/1    "aurariae metallae": metallum is neuter (Plin. 37, 193).
--   caeruleus1 7/2   "arbor Palladis" lacked the headword: Ov. A. A. 2, 518.
--   cymbalum 3/1     "the cymbal of the world" explained (Plin. H. N. praef. 25).
--   quinquertium 2/1 the Latin held only "discus"; Festus's full list.
--   ramus 2/1        the Latin column held English; now Sen. Q. N. 4, 2, 11.
--
-- Each update only matches the old text, so re-running changes nothing.

-- Example sentences

UPDATE curated_sentences
SET latin = 'Rex hospitem affatur', english = 'The king addresses the guest',
    third_note = 'affor is not found in the first person singular present'
WHERE entry_key = 'affor' AND latin = 'Hospitem affor';

UPDATE curated_sentences
SET latin = 'Funis e palo aptus pendet', english = 'The rope hangs fastened from the post',
    third_note = 'apo survives only in the participle aptus'
WHERE entry_key = 'apo' AND latin = 'Funem ad palum apo';

UPDATE curated_sentences
SET latin = 'Molestiam anticipo', english = 'I anticipate the trouble'
WHERE entry_key = 'anticipo' AND latin = 'Vigilias anticipo';

UPDATE curated_sentences
SET latin = 'Boiae colla captivorum cingunt', english = 'The collars encircle the prisoners'' necks'
WHERE entry_key = 'boiae' AND latin = 'Boiae colla boum cingunt';

UPDATE curated_sentences
SET latin = 'Laborare coepi', english = 'I have begun to work'
WHERE entry_key = 'coepio' AND latin = 'Laborare coepio';

UPDATE curated_sentences
SET latin = 'Centenos sestertios militibus promitto', english = 'I promise the soldiers a hundred sesterces each'
WHERE entry_key = 'centeni' AND latin = 'Centeni equites ad castra veniunt';

UPDATE curated_sentences
SET latin = 'Inter agricolas conversor', english = 'I live among farmers'
WHERE entry_key = 'converso' AND latin = 'Inter agricolas converso';

UPDATE curated_sentences
SET latin = 'Equites decurio', english = 'I divide the horsemen into squads of ten'
WHERE entry_key = 'decurio1' AND latin = 'Equites in decem partes decurio';

UPDATE curated_sentences
SET latin = 'Cuppedia hospitem ad macellum ducit', english = 'A fondness for dainties leads the guest to the market'
WHERE entry_key = 'cuppedia' AND latin = 'Cuppedia coci hospites allicit';

UPDATE curated_sentences
SET latin = 'Nuntium in omnibus vicis divulgo', english = 'I spread the news in all the villages'
WHERE entry_key = 'divulgo' AND latin = 'Novitatem in omnibus vicis divulgo';

UPDATE curated_sentences
SET latin = 'Fistulam ferrumino'
WHERE entry_key = 'ferruumino' AND latin = 'Fistulam ferruumino';

UPDATE curated_sentences
SET latin = 'Fluor aquae molam movet'
WHERE entry_key = 'fluor' AND latin = 'Fluor aquae molendinum movet';

UPDATE curated_sentences
SET latin = 'Debitor infitias it', english = 'The debtor denies it'
WHERE entry_key = 'infitiae' AND latin = 'Infitiae rei iudices non movent';

UPDATE curated_sentences
SET latin = 'Matula aquae in cubiculo stat', english = 'A pot of water stands in the bedroom'
WHERE entry_key = 'matula' AND latin = 'Matula olivas servat';

UPDATE curated_sentences
SET latin = 'Pascha Iudaeos Hierosolyma vocat'
WHERE entry_key = 'pascha' AND latin = 'Pascha Iudaeos ad Hierosolymam vocat';

UPDATE curated_sentences
SET latin = 'Murus pilam recutit', english = 'The wall makes the ball rebound',
    third_note = '"I make it rebound" is unnatural; a wall is what strikes a ball back'
WHERE entry_key = 'recutio' AND latin = 'Pila a pariete recutit';

UPDATE curated_sentences
SET latin = 'Equum fune praepedio'
WHERE entry_key = 'praepedio' AND latin = 'Equum funi praepedio';

UPDATE curated_sentences
SET latin = 'Pica salutatrix hospitem in atrio salutat', english = 'The talking magpie greets the guest in the hall'
WHERE entry_key = 'salutatrix' AND latin = 'Salutatrix hospites in atrio accipit';

UPDATE curated_sentences
SET latin = 'Ius farina spisso'
WHERE entry_key = 'spisso' AND latin = 'Salsam farina spisso';

UPDATE curated_sentences
SET latin = 'Cum creditore tricor', english = 'I play for time with my creditor'
WHERE entry_key = 'tricor' AND latin = 'In atrio tricor';

-- Definitions

UPDATE curated_definitions
SET definition = 'strike back, make rebound'
WHERE entry_key = 'recutio' AND rank = 1 AND definition = 'rebound';

UPDATE curated_definitions
SET definition = 'make difficulties, play for time'
WHERE entry_key = 'tricor' AND rank = 1 AND definition = 'shuffle';

UPDATE curated_definitions
SET definition = 'figuratively, value, esteem (with the genitive of value, e.g. magni pendere, to value highly)'
WHERE entry_key = 'pendo' AND rank = 3
  AND definition = 'figuratively, value, esteem (with the genitive of value, e.g. "magni pendere, " to value highly)';

UPDATE curated_definitions
SET definition = 'to separate, mark the boundary between (two regions), e.g. flumen Rhenus agrum Helvetium a Germanis dividit, the Rhine separates the land of the Helvetii from the Germans'
WHERE entry_key = 'divido' AND rank = 5
  AND definition = 'to separate, mark the boundary between (two regions), e.g. flumen ... dividit, the river separates...';

-- Definition examples

UPDATE curated_definition_examples
SET latin = 'vulnus accipere'
WHERE entry_key = 'accipio' AND rank = 8 AND position = 2 AND latin = 'vulnus';

UPDATE curated_definition_examples
SET english = 'to apply one''s mind to study'
WHERE entry_key = 'adjungo' AND rank = 5 AND position = 1
  AND latin = 'animum adjungere ad studium' AND english IS NULL;

UPDATE curated_definition_examples
SET english = 'according to the command, according to custom'
WHERE entry_key = 'juxta' AND rank = 5 AND position = 1
  AND latin = 'juxta praeceptum, juxta morem' AND english IS NULL;

UPDATE curated_definition_examples
SET latin = 'lictores, scribae, praecones', english = 'lictors, clerks, heralds'
WHERE entry_key = 'apparitor' AND rank = 2 AND position = 1 AND latin = 'a lictor';

UPDATE curated_definition_examples
SET latin = 'auraria metalla'
WHERE entry_key = 'aurarius1' AND rank = 2 AND position = 1 AND latin = 'aurariae metallae';

UPDATE curated_definition_examples
SET latin = 'caerula Palladis arbor'
WHERE entry_key = 'caeruleus1' AND rank = 7 AND position = 2 AND latin = 'arbor Palladis';

UPDATE curated_definition_examples
SET english = 'the world''s cymbal, Tiberius'' name for Apion, who made the world ring with his boasting'
WHERE entry_key = 'cymbalum' AND rank = 3 AND position = 1
  AND english = 'the cymbal of the world';

UPDATE curated_definition_examples
SET latin = 'discus, cursus, saltus, lucta, jaculatio', english = 'discus, running, jumping, wrestling, javelin'
WHERE entry_key = 'quinquertium' AND rank = 2 AND position = 1 AND latin = 'discus';

UPDATE curated_definition_examples
SET latin = 'multos ignobiles ramos porrigit (Nilus)', english = '(the Nile) puts out many obscure arms'
WHERE entry_key = 'ramus' AND rank = 2 AND position = 1 AND latin = 'an antler tine';
