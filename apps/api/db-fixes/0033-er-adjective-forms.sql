-- -er adjectives declined the wrong way, found by checking every adjective's
-- feminine against the fragment Lewis & Short prints after the headword
-- (the same errors 0032 fixed for niger, piger and celeber).
--
-- First and second declension: with no header in main_notes, the table guesses
-- whether the e stays from the word alone. -iger is taken for a compound (armiger,
-- keeps it), and only a short list keeps it otherwise, so impiger gave impigera
-- (Lewis & Short: gra, grum) and bigener gave bigenra (ĕra, ĕrum). Putting the
-- headword and its fragment at the start of main_notes ("impĭger, gra, grum")
-- lets the adjective header decide, as it already does for pulcher and miser.
--
-- Third declension: "ūcris, ūcre" against vŏlŭcer was expanded to volucucris, and
-- likewise peracer and subacer. Spelled out in full, as for celeber.
--
-- Each statement only touches a row that still has the error, so re-running
-- changes nothing.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0033-er-adjective-forms.sql [--db <path>]

UPDATE entries
SET main_notes = title_orthography || ', ' || title_genitive
  || CASE WHEN coalesce(main_notes, '') = '' THEN '' ELSE ' ' || main_notes END
WHERE entry_key IN (
  'Afer', 'bigener', 'creper', 'gibber1', 'impiger', 'improsper', 'obniger', 'perasper',
  'perniger', 'perprosper', 'praedexter', 'praeliber', 'praetener', 'semilacer',
  'semiliber', 'sesquialter', 'subasper', 'subniger', 'vafer'
)
  AND declension = 1
  AND title_orthography IS NOT NULL
  AND title_genitive IS NOT NULL
  AND coalesce(main_notes, '') NOT LIKE title_orthography || ', %';

UPDATE entries SET title_genitive = 'vŏlŭcris, vŏlŭcre'
WHERE entry_key = 'volucer' AND title_genitive = 'ūcris, ūcre';

UPDATE entries SET title_genitive = 'pĕrācris, pĕrācre'
WHERE entry_key = 'peracer' AND title_genitive = 'ācris, ācre';

UPDATE entries SET title_genitive = 'subăcris, subăcre'
WHERE entry_key = 'subacer' AND title_genitive = 'acris, acre';
