-- Classical spelling in curated example sentences: consonantal i, not j.
--
-- 476 curated Latin sentences followed the Lewis & Short convention of writing
-- consonantal i as j (jacet, januam, Juppiter, adjuvat); a few already used i
-- (ius, Iambus). AGENTS.md asks for classical spelling, so every j becomes i.
--
-- A j before i is a compound of iacio written adjicio / conjicio; classical
-- spelling there is a single i (adicio, conicio), so "ji" collapses to "i"
-- before the general j -> i swap.
--
-- Only the Latin column changes (English keeps Jupiter, Julia, etc.). Rows
-- without j are untouched, so re-running changes nothing.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0010-curated-sentences-i-for-j.sql [--db <path>]

UPDATE curated_sentences
SET latin = replace(replace(replace(replace(latin, 'ji', 'i'), 'Ji', 'I'), 'j', 'i'), 'J', 'I')
WHERE latin GLOB '*[jJ]*';
