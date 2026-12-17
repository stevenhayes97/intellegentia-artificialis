-- Common learner glosses that the curated definitions of vocabulary-ladder words
-- were missing, in the way 0053 added "rooster" to gallus.
--
-- A scan of the ladder's nouns and verbs against their curated glosses, checked
-- with English search, found words whose headline gloss left out the everyday
-- English a learner types or expects: "house" never reached domus, "servant"
-- missed servus, "donkey" missed asinus, "monkey" found only cercopithecus,
-- "work" missed laboro, "put" missed pono, "live" missed habito, and so on.
--
-- Each update adds the missing word to the existing gloss and keeps the old one.
-- The common English goes first where it is the learner's word for the same
-- sense (donkey, house, work, put, live, throw); otherwise the old gloss stays
-- first and the new word follows it. Each added word is a sense Lewis & Short
-- gives (domus "A house, home"; servus "A slave, servant"; habito "to dwell,
-- abide, reside, live"; jacto "To throw, cast, hurl"; occido "To fall down, fall",
-- marked rare, so "set" stays first) or, for laboro "work" and disputo "argue,
-- debate", Gaffiot's "travailler" and "discuter ... en pesant le pour et le contre".
-- familia keeps "household" first: L&S warns that familia is not the family of
-- wife and children, and gives "a family, the members of a household" as rare.
-- Three sample sentences follow the new headline word.
--
-- Trade-off: English search ranks a one-word headline gloss above a longer one,
-- so a few old words now find their Latin word a little lower (remain: maneo,
-- carry: fero, weep: fleo), still within the first ten.
--
-- Idempotent: each update matches only the old text.
--
-- Apply: node apps/api/db-fixes/apply-sql.mjs apps/api/db-fixes/0054-common-ladder-glosses.sql [--db <path>]

UPDATE curated_definitions SET definition = 'donkey, ass'
WHERE entry_key = 'asinus' AND rank = 1 AND definition = 'ass';

UPDATE curated_definitions SET definition = 'house, home'
WHERE entry_key = 'domus' AND rank = 1 AND definition = 'home';

UPDATE curated_definitions SET definition = 'slave, servant'
WHERE entry_key = 'servus2' AND rank = 1 AND definition = 'slave';

UPDATE curated_definitions SET definition = 'household, family'
WHERE entry_key = 'familia' AND rank = 1 AND definition = 'household';

UPDATE curated_definitions SET definition = 'stag, deer'
WHERE entry_key = 'cervus' AND rank = 1 AND definition = 'stag';

UPDATE curated_definitions SET definition = 'ape, monkey'
WHERE entry_key = 'simia' AND rank = 1 AND definition = 'ape';

UPDATE curated_definitions SET definition = 'road, street'
WHERE entry_key = 'via' AND rank = 1 AND definition = 'road';

UPDATE curated_definitions SET definition = 'pupil, student'
WHERE entry_key = 'discipulus' AND rank = 1 AND definition = 'pupil';

UPDATE curated_definitions SET definition = 'pupil, student'
WHERE entry_key = 'discipula' AND rank = 1 AND definition = 'pupil';

UPDATE curated_definitions SET definition = 'forest, wood'
WHERE entry_key = 'silva' AND rank = 1 AND definition = 'forest';

UPDATE curated_definitions SET definition = 'harbour, port'
WHERE entry_key = 'portus' AND rank = 1 AND definition = 'harbour';

UPDATE curated_definitions SET definition = 'mistress, lady'
WHERE entry_key = 'domina' AND rank = 1 AND definition = 'mistress';

UPDATE curated_definitions SET definition = 'belly, stomach'
WHERE entry_key = 'venter' AND rank = 1 AND definition = 'belly';

UPDATE curated_definitions SET definition = 'disease, illness'
WHERE entry_key = 'morbus' AND rank = 1 AND definition = 'disease';

UPDATE curated_definitions SET definition = 'wedding, marriage'
WHERE entry_key = 'nuptiae' AND rank = 1 AND definition = 'wedding';

UPDATE curated_definitions SET definition = 'tomb, grave'
WHERE entry_key = 'sepulcrum' AND rank = 1 AND definition = 'tomb';

UPDATE curated_definitions SET definition = 'fight, battle'
WHERE entry_key = 'pugna' AND rank = 1 AND definition = 'battle';

UPDATE curated_definitions SET definition = 'guard, guardian'
WHERE entry_key = 'custos' AND rank = 1 AND definition = 'guardian';

UPDATE curated_definitions SET definition = 'estate, farm'
WHERE entry_key = 'fundus' AND rank = 2 AND definition = 'estate';

UPDATE curated_definitions SET definition = 'motion, movement'
WHERE entry_key = 'motus2' AND rank = 1 AND definition = 'motion';

UPDATE curated_definitions SET definition = 'hen, chicken'
WHERE entry_key = 'gallina1' AND rank = 1 AND definition = 'hen';

UPDATE curated_definitions SET definition = 'banquet, feast'
WHERE entry_key = 'convivium' AND rank = 1 AND definition = 'banquet';

UPDATE curated_definitions SET definition = 'villa, country house'
WHERE entry_key = 'villa' AND rank = 1 AND definition = 'villa';

UPDATE curated_definitions SET definition = 'wagon, cart'
WHERE entry_key = 'plaustrum' AND rank = 1 AND definition = 'wagon';

UPDATE curated_definitions SET definition = 'work, labour'
WHERE entry_key = 'laboro' AND rank = 1 AND definition = 'labour';

UPDATE curated_definitions SET definition = 'put, place'
WHERE entry_key = 'pono' AND rank = 1 AND definition = 'place';

UPDATE curated_definitions SET definition = 'remain, stay'
WHERE entry_key = 'maneo' AND rank = 1 AND definition = 'remain';

UPDATE curated_definitions SET definition = 'carry, bring'
WHERE entry_key = 'fero' AND rank = 1 AND definition = 'carry';

UPDATE curated_definitions SET definition = 'save, keep'
WHERE entry_key = 'servo' AND rank = 1 AND definition = 'save';

UPDATE curated_definitions SET definition = 'dip, plunge, sink'
WHERE entry_key = 'mergo' AND rank = 1 AND definition = 'dip';

UPDATE curated_definitions SET definition = 'take, seize, capture'
WHERE entry_key = 'capio1' AND rank = 1 AND definition = 'take';

UPDATE curated_definitions SET definition = 'conquer, defeat, win'
WHERE entry_key = 'vinco' AND rank = 1 AND definition = 'conquer';

UPDATE curated_definitions SET definition = 'must, ought'
WHERE entry_key = 'debeo' AND rank = 2 AND definition = 'must';

UPDATE curated_definitions SET definition = 'weep, cry'
WHERE entry_key = 'fleo' AND rank = 1 AND definition = 'weep';

UPDATE curated_definitions SET definition = 'desire, want, wish for'
WHERE entry_key = 'cupio' AND rank = 1 AND definition = 'desire';

UPDATE curated_definitions SET definition = 'live, dwell'
WHERE entry_key = 'habito' AND rank = 1 AND definition = 'dwell';

UPDATE curated_definitions SET definition = 'answer, reply'
WHERE entry_key = 'respondeo' AND rank = 1 AND definition = 'answer';

UPDATE curated_definitions SET definition = 'order, command'
WHERE entry_key = 'jubeo' AND rank = 1 AND definition = 'order';

UPDATE curated_definitions SET definition = 'depart, leave, go away'
WHERE entry_key = 'discedo' AND rank = 1 AND definition = 'depart';

UPDATE curated_definitions SET definition = 'say, tell'
WHERE entry_key = 'dico2' AND rank = 1 AND definition = 'say';

UPDATE curated_definitions SET definition = 'hear, listen to'
WHERE entry_key = 'audio' AND rank = 1 AND definition = 'hear';

UPDATE curated_definitions SET definition = 'discuss, argue, debate'
WHERE entry_key = 'disputo' AND rank = 1 AND definition = 'discuss';

UPDATE curated_definitions SET definition = 'ache, hurt, be in pain'
WHERE entry_key = 'doleo' AND rank = 2 AND definition = 'ache';

UPDATE curated_definitions SET definition = 'throw, toss'
WHERE entry_key = 'jacto' AND rank = 1 AND definition = 'toss';

UPDATE curated_definitions SET definition = 'expel, drive out'
WHERE entry_key = 'expello' AND rank = 1 AND definition = 'expel';

UPDATE curated_definitions SET definition = 'extinguish, put out'
WHERE entry_key = 'exstinguo' AND rank = 1 AND definition = 'extinguish';

UPDATE curated_definitions SET definition = 'seek, look for'
WHERE entry_key = 'quaero' AND rank = 1 AND definition = 'seek';

UPDATE curated_definitions SET definition = 'set, fall'
WHERE entry_key = 'occido2' AND rank = 1 AND definition = 'set';

UPDATE curated_sentences
SET english = 'The donkey eats grass'
WHERE entry_key = 'asinus' AND english = 'The ass eats grass';

UPDATE curated_sentences
SET english = 'I work in the vineyard'
WHERE entry_key = 'laboro' AND english = 'I labour in the vineyard';

UPDATE curated_sentences
SET english = 'I live near the sea'
WHERE entry_key = 'habito' AND english = 'I dwell near the sea';
