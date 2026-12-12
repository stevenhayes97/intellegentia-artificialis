-- Errors found in an audit of 100 random entries of the curated learner layer
-- (curated_definitions). Only project-written glosses change; Lewis & Short
-- senses are untouched.
--
--   quater  rank 2 glossed "quater decies" as forty times. The Lewis & Short
--           sense it summarizes says fourteen times (Cic. Verr. 2, 1, 39).
--   loquor  rank 2 said "in the active", but loquor is deponent and has no active.
--           Lewis & Short's "Act." means used transitively, with an object.
--   regno   rank 3 glossed "oratio regnat" as "the emotional style predominates".
--           The source (L&S, Cic. Or. 37, 128: Παθητικόν, in quo uno regnat
--           oratio) means oratory reigns supreme in the emotional style; the
--           sense is any feeling or quality that prevails. New examples are
--           L&S's own (Ov. M. 12, 221; Quint. 7, 4, 24).
--
-- Each update only matches the old text, so re-running changes nothing.

UPDATE curated_definitions
SET definition = 'with other numerals, to form compound multiples: quater deni, forty; quater decies, fourteen times'
WHERE entry_key = 'quater' AND rank = 2
  AND definition = 'with other numerals, to form compound multiples: quater deni, forty; quater decies, forty times';

UPDATE curated_definitions
SET definition = 'with a direct object, mention, talk about (constantly)'
WHERE entry_key = 'loquor' AND rank = 2
  AND definition = 'in the active, mention, talk about (constantly)';

UPDATE curated_definitions
SET definition = 'figuratively, of a feeling or quality, to have the mastery, prevail: ebrietas regnat, drunkenness holds sway; (eloquentia) hic regnat, here eloquence reigns'
WHERE entry_key = 'regno' AND rank = 3
  AND definition = 'figuratively, of a style or quality, to prevail, predominate: oratio regnat, the emotional style predominates';
