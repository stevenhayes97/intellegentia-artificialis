-- Senses tied for first that English search could not reach.
--
-- Search now scores a headline gloss below rank 1 (the short glosses the word
-- page shows together, "command, empire" for imperium) with rank 1's word
-- matches, so a sense tied for first is found for its English (civitas for
-- state, imperium for empire). Two entries still kept multus from leading a
-- search for "many":
--
--   multus      Rank 2 read "many (in the plural)", and the note kept it from
--               being a whole gloss. "much, many" is the usual pair (L&S: much,
--               great, many); the plural is plain from the paradigm.
--   quamplures  Rank 1 read plain "many", ahead of multus. L&S: very many
--               (ante-classical and post-Augustan, for complures). Rank 2 had
--               "very many, a great many", so it keeps "a great many".
--
-- Each update matches the old text, so a second run changes nothing.

UPDATE curated_definitions SET definition = 'many'
WHERE entry_key = 'multus' AND rank = 2 AND definition = 'many (in the plural)';

UPDATE curated_definitions SET definition = 'very many'
WHERE entry_key = 'quamplures' AND rank = 1 AND definition = 'many';

UPDATE curated_definitions SET definition = 'a great many'
WHERE entry_key = 'quamplures' AND rank = 2 AND definition = 'very many, a great many';
