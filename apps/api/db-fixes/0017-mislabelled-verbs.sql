-- Label as verbs the curated entries the converter filed under another part of speech.
--
-- The converter took part_of_speech from the labels it found in the article, and
-- for these verbs the first one belongs to a derived word, not the headword:
-- "P. a." (abstineo, apto: participial adjectives such as abstinens, aptus),
-- "adv." (nescio, dubito, meditor: adverbs such as dubitanter), "prep." (devoco).
-- Every header in main_notes is a plain verb header, lemma then principal parts
-- and a conjugation digit ("ne-scĭo, īvi or ĭi, ītum, 4"), so with the label
-- right they get conjugation tables and the verb label in search.
--
-- The list was read by hand from every row whose label is not a verb but whose
-- header parses as one (parseVerbHeader). Left out on purpose: arx (a noun whose
-- notes open with a quotation from Varro), Olynthus (a place name, "or -os, 1"),
-- and uncurated rows such as tempestivo and alterim, whose "1"/"3" is a line
-- number in a citation ("Plaut. Truc. 1, 1"), not a conjugation.
--
-- Deponents (meditor, veneror), impersonal decet and defective for get the
-- label but no table: conjugationTable() still refuses them.
--
-- Only rows not already labelled verb are touched, so re-running changes nothing.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0017-mislabelled-verbs.sql [--db <path>]

UPDATE entries SET part_of_speech = 'verb'
WHERE part_of_speech IS NOT 'verb' AND entry_key IN (
  'abstineo', 'advento', 'apto', 'ardeo', 'concludo', 'concresco', 'confido',
  'confirmo', 'congero1', 'conjungo', 'conscelero', 'consero2', 'consocio', 'consono',
  'contraho', 'coorior', 'cumulo', 'decet', 'demergo', 'deminuo', 'deperdo', 'depono',
  'devoco', 'diffundo', 'digero', 'dubito', 'egredior', 'excludo', 'excresco',
  'exsequor', 'exsero', 'famulor', 'ferior', 'for', 'graecor', 'grator', 'indignor',
  'mansuesco', 'meditor', 'nescio', 'obsisto', 'obsolesco', 'parturio', 'persequor',
  'pervagor', 'praefor', 'proficio', 'progredior', 'redundo', 'reor', 'scisco',
  'secludo', 'sermocinor', 'stomachor', 'subirascor', 'tergiversor', 'tueor', 'usitor',
  'veneror', 'vermiculor'
);
