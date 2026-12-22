//! Port of `verb-government.ts`.

use std::sync::LazyLock;

use regex::Regex;
use serde::Serialize;

use super::latin::{Letterform, format_latin};
use crate::js;

/// Noun cases a verb can govern.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum GovernedCase {
    Nominative,
    Genitive,
    Dative,
    Accusative,
    Ablative,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum GovernmentUsage {
    Common,
    Rare,
    Poetic,
    AnteClassical,
    PostClassical,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct GovernmentPattern {
    /// One case, or alternatives the verb accepts in the same role (e.g. genitive or accusative).
    pub cases: Vec<GovernedCase>,
    /// What the noun in that case does, e.g. "the person obeyed".
    pub role: String,
    /// Frequency label from Lewis & Short; None for curated textbook patterns.
    pub usage: Option<GovernmentUsage>,
}

/// A run of an example sentence; `case` is set on the words the verb governs.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct GovernmentExampleSegment {
    pub text: String,
    pub case: Option<GovernedCase>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct GovernmentExample {
    /// Plain sentence, without case marks.
    pub latin: String,
    pub english: String,
    pub segments: Vec<GovernmentExampleSegment>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum GovernmentSource {
    /// Textbook constructions.
    Curated,
    /// Constructions L&S names in its sense headings.
    LewisShort,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct VerbGovernment {
    pub source: GovernmentSource,
    pub patterns: Vec<GovernmentPattern>,
    /// Model sentences in textbook order; empty for Lewis & Short fallbacks.
    pub examples: Vec<GovernmentExample>,
    pub note: Option<String>,
}

/// Cases, role, and an optional (marked Latin, English) example. The Latin marks each governed
/// word or phrase with its case: `Victor [dat:captivis] pepercit.` An example sits on the
/// pattern it was written for, but its marks may illustrate every pattern.
type CuratedPattern = (&'static [GovernedCase], &'static str, Option<(&'static str, &'static str)>);

/// Note for "special" dative verbs whose English equivalent takes a direct object.
fn dative_note(english: &str) -> String {
    format!("English “{english}” takes a direct object, but Latin puts the person or thing in the dative, not the accusative.")
}

const HELP_ACCUSATIVE_NOTE: &str =
    "Unlike subvenio, succurro, and auxilior, which take the dative, this verb takes an ordinary accusative object.";

/// Textbook case government (Wheelock / Cambridge / Ecce Romani range), keyed by Lewis & Short
/// entry key. Examples use L&S spelling (consonantal j); display converts to the chosen letterform.
fn curated(entry_key: &str) -> Option<(Vec<CuratedPattern>, Option<String>)> {
    use GovernedCase::*;
    Some(match entry_key {
        // Special verbs with the dative
        "credo" => (
            vec![
                (&[Dative], "the person trusted or believed", Some(("[dat:Tibi] credo.", "I believe you."))),
                (&[Accusative], "the thing believed (often a neuter pronoun)", Some(("[acc:Hoc] credo.", "I believe this."))),
            ],
            Some(format!("{} For “believe that…”, use an accusative and infinitive: Credo te verum dicere.", dative_note("believe"))),
        ),
        "ignosco" => (
            vec![
                (&[Dative], "the person or offence pardoned", Some(("Ignosce [dat:mihi].", "Forgive me."))),
            ],
            Some(dative_note("forgive")),
        ),
        "impero" => (
            vec![
                (&[Dative], "the person commanded", Some(("Imperator [dat:militibus] imperat.", "The general gives orders to the soldiers."))),
                (&[Accusative], "the thing demanded", Some(("[acc:Obsides] [dat:civitatibus] imperat.", "He demands hostages from the states."))),
            ],
            Some("The order itself usually follows as ut / ne with the subjunctive. Compare {jubeo}, which takes an accusative and infinitive.".to_string()),
        ),
        "noceo" => (
            vec![
                (&[Dative], "the person or thing harmed", Some(("Ignis [dat:silvae] nocet.", "The fire harms the forest."))),
            ],
            Some(format!("{} Compare laedo, which takes the accusative.", dative_note("harm"))),
        ),
        "nubo" => (
            vec![
                (&[Dative], "the husband", Some(("Julia [dat:Pompejo] nupsit.", "Julia married Pompey."))),
            ],
            Some("Said of a woman (literally “to veil oneself for” the groom). Of a man, Latin says uxorem ducere.".to_string()),
        ),
        "parco" => (
            vec![
                (&[Dative], "the person or thing spared", Some(("Victor [dat:captivis] pepercit.", "The victor spared the prisoners."))),
            ],
            Some(dative_note("spare")),
        ),
        "pareo" => (
            vec![
                (&[Dative], "the person or rule obeyed", Some(("Milites [dat:duci] parent.", "The soldiers obey the leader."))),
            ],
            Some(dative_note("obey")),
        ),
        "persuadeo" => (
            vec![
                (&[Dative], "the person persuaded", Some(("[dat:Amico] persuasi ut maneret.", "I persuaded my friend to stay."))),
                (&[Accusative], "the thing urged (a neuter pronoun)", Some(("[acc:Hoc] [dat:tibi] persuadeo.", "I convince you of this."))),
            ],
            Some(format!("{} “Persuade to do” takes ut / ne with the subjunctive; “convince that” takes an accusative and infinitive.", dative_note("persuade"))),
        ),
        "placeo" => (
            vec![
                (&[Dative], "the person pleased", Some(("Haec fabula [dat:mihi] placet.", "This story pleases me (I like this story)."))),
            ],
            Some("The thing liked is the subject and the person who likes it goes in the dative. Impersonal placet means “it seems good” or “it is decided.”".to_string()),
        ),
        "servio" => (
            vec![
                (&[Dative], "the person or thing served", Some(("Servus [dat:domino] servit.", "The slave serves his master."))),
            ],
            Some(dative_note("serve")),
        ),
        "studeo" => (
            vec![
                (&[Dative], "the thing pursued or studied", Some(("Puer [dat:litteris] studet.", "The boy is devoted to literature."))),
            ],
            Some("Literally “be eager for,” so the object of zeal is dative. An infinitive or neuter pronoun can also follow.".to_string()),
        ),
        "faveo" => (
            vec![
                (&[Dative], "the person or cause favored", Some(("Populus [dat:Caesari] favet.", "The people favor Caesar."))),
            ],
            Some(dative_note("favor")),
        ),
        "indulgeo" => (
            vec![
                (&[Dative], "the person indulged", Some(("Pater [dat:filio] indulget.", "The father is indulgent to his son."))),
            ],
            None,
        ),
        "invideo1" => (
            vec![
                (&[Dative], "the person envied", Some(("Nemo [dat:tibi] invidet.", "No one envies you."))),
            ],
            Some(dative_note("envy")),
        ),
        "irascor" => (
            vec![
                (&[Dative], "the person one is angry with", Some(("Noli [dat:mihi] irasci.", "Don’t be angry with me."))),
            ],
            None,
        ),
        "minor1" => (
            vec![
                (&[Dative], "the person threatened", Some(("[dat:Hostibus] [acc:mortem] minatur.", "He threatens the enemy with death."))),
                (&[Accusative], "the thing threatened", None),
            ],
            None,
        ),
        "suadeo" => (
            vec![
                (&[Dative], "the person advised", Some(("[dat:Tibi] [acc:pacem] suadeo.", "I advise you to make peace."))),
                (&[Accusative], "the course recommended", None),
            ],
            Some("The advice can also follow as ut / ne with the subjunctive.".to_string()),
        ),
        "subvenio" => (
            vec![
                (&[Dative], "the person helped", Some(("Socii [dat:nobis] subvenerunt.", "Our allies came to our aid."))),
            ],
            Some(dative_note("help")),
        ),
        "succurro" => (
            vec![
                (&[Dative], "the person helped", Some(("Medicus [dat:aegro] succurrit.", "The doctor helps the sick man."))),
            ],
            Some(dative_note("help")),
        ),
        "auxilior" => (
            vec![
                (&[Dative], "the person helped", Some(("Auxiliare [dat:mihi]!", "Help me!"))),
            ],
            Some(dative_note("help")),
        ),
        "confido" => (
            vec![
                (&[Dative], "the person trusted", Some(("[dat:Amicis] confido.", "I trust my friends."))),
                (&[Ablative], "the thing relied on", Some(("[abl:Virtute] militum confidit.", "He relies on the soldiers’ courage."))),
            ],
            None,
        ),
        "diffido" => (
            vec![
                (&[Dative], "the person or thing distrusted", Some(("[dat:Copiis suis] diffidebat.", "He distrusted his own forces."))),
            ],
            None,
        ),
        "obsequor" => (
            vec![
                (&[Dative], "the person complied with", Some(("[dat:Patri] obsequitur.", "He complies with his father."))),
            ],
            None,
        ),
        "obtempero" => (
            vec![
                (&[Dative], "the person or rule obeyed", Some(("[dat:Legibus] obtempero.", "I obey the laws."))),
            ],
            Some(dative_note("obey")),
        ),
        "licet" => (
            vec![
                (&[Dative], "the person allowed", Some(("[dat:Tibi] licet abire.", "You may leave."))),
            ],
            Some("Impersonal: literally “it is permitted to you,” followed by an infinitive.".to_string()),
        ),
        "oboedio" => (
            vec![
                (&[Dative], "the person or rule obeyed", Some(("Liberi [dat:parentibus] oboediunt.", "Children obey their parents."))),
            ],
            Some(dative_note("obey")),
        ),
        "obsisto" => (
            vec![
                (&[Dative], "the person or thing resisted", Some(("[dat:Hostibus] fortiter obstiterunt.", "They resisted the enemy bravely."))),
            ],
            Some(dative_note("resist")),
        ),
        "occurro" => (
            vec![
                (&[Dative], "the person met", Some(("[dat:Amico] in foro occurri.", "I ran into a friend in the forum."))),
            ],
            Some("Literally “run toward,” so the person met is dative.".to_string()),
        ),
        "appropinquo" => (
            vec![
                (&[Dative], "the place or person approached", Some(("Hostes [dat:urbi] appropinquant.", "The enemy are approaching the city."))),
            ],
            Some("Ad with the accusative is also found.".to_string()),
        ),

        // Compounds of sum and other compound verbs with the dative
        "obsum" => (
            vec![
                (&[Dative], "the person or thing harmed", Some(("Ira [dat:tibi] oberit.", "Anger will harm you."))),
            ],
            None,
        ),
        "prosum1" => (
            vec![
                (&[Dative], "the person or thing benefited", Some(("Exercitatio [dat:corpori] prodest.", "Exercise benefits the body."))),
            ],
            None,
        ),
        "adsum" => (
            vec![
                (&[Dative], "the person supported", Some(("[dat:Amicis] adsum.", "I stand by my friends."))),
            ],
            None,
        ),
        "desum" => (
            vec![
                (&[Dative], "the person or thing failed", Some(("Numquam [dat:amicis] deero.", "I will never fail my friends."))),
            ],
            None,
        ),
        "praesum" => (
            vec![
                (&[Dative], "what one is in charge of", Some(("Caesar [dat:exercitui] praeerat.", "Caesar was in command of the army."))),
            ],
            None,
        ),
        "obsto" => (
            vec![
                (&[Dative], "the person or thing blocked", Some(("Saxum [dat:viae] obstat.", "A rock blocks the road."))),
            ],
            None,
        ),
        "praeficio" => (
            vec![
                (&[Accusative], "the person put in charge", Some(("Caesar [acc:Labienum] [dat:castris] praefecit.", "Caesar put Labienus in charge of the camp."))),
                (&[Dative], "what they are put in charge of", None),
            ],
            None,
        ),

        // Accusative of the thing, dative of the recipient
        "do1" => (
            vec![
                (&[Accusative], "the thing given", Some(("[dat:Puellae] [acc:rosam] do.", "I give the girl a rose."))),
                (&[Dative], "the person it is given to (indirect object)", None),
            ],
            None,
        ),
        "mando1" => (
            vec![
                (&[Accusative], "the thing entrusted", Some(("[dat:Tibi] [acc:hoc negotium] mando.", "I entrust this task to you."))),
                (&[Dative], "the person it is entrusted to", None),
            ],
            None,
        ),
        "trado" => (
            vec![
                (&[Accusative], "the thing handed over", Some(("[acc:Epistulam] [dat:nuntio] tradidit.", "He handed the letter to the messenger."))),
                (&[Dative], "the person it is handed to", None),
            ],
            None,
        ),

        // Deponents and others with the ablative
        "utor" => (
            vec![
                (&[Ablative], "the thing used", Some(("[abl:Gladio] utitur.", "He uses a sword."))),
            ],
            Some("English “use” takes a direct object, but utor takes the ablative (literally “benefit oneself by”).".to_string()),
        ),
        "fruor" => (
            vec![
                (&[Ablative], "the thing enjoyed", Some(("[abl:Otio] fruimur.", "We enjoy leisure."))),
            ],
            Some("English “enjoy” takes a direct object, but fruor takes the ablative.".to_string()),
        ),
        "fungor" => (
            vec![
                (&[Ablative], "the duty performed", Some(("[abl:Officio] functus est.", "He performed his duty."))),
            ],
            None,
        ),
        "potior1" => (
            vec![
                (&[Ablative], "the thing taken possession of", Some(("Hostes [abl:castris] potiti sunt.", "The enemy took possession of the camp."))),
                (&[Genitive], "especially in rerum potiri", Some(("[gen:Rerum] potitus est.", "He gained supreme power."))),
            ],
            None,
        ),
        "vescor" => (
            vec![
                (&[Ablative], "the food eaten", Some(("[abl:Lacte et carne] vescuntur.", "They live on milk and meat."))),
            ],
            None,
        ),
        "careo" => (
            vec![
                (&[Ablative], "the thing lacked (separation)", Some(("Hic vir [abl:amicis] caret.", "This man has no friends."))),
            ],
            Some("No preposition: the ablative of separation alone.".to_string()),
        ),
        "egeo" => (
            vec![
                (&[Ablative], "the thing needed", Some(("[abl:Auxilio] egemus.", "We need help."))),
                (&[Genitive], "the thing needed (also common)", Some(("[gen:Consilii] eget.", "He needs advice."))),
            ],
            None,
        ),
        "libero" => (
            vec![
                (&[Accusative], "the person or thing freed", Some(("[acc:Patriam] [abl:metu] liberavit.", "He freed his country from fear."))),
                (&[Ablative], "what they are freed from (ab is also used)", None),
            ],
            None,
        ),
        "privo" => (
            vec![
                (&[Accusative], "the person deprived", Some(("Hostes [acc:nos] [abl:cibo] privaverunt.", "The enemy deprived us of food."))),
                (&[Ablative], "what they are deprived of", None),
            ],
            None,
        ),
        "impleo" => (
            vec![
                (&[Accusative], "the thing filled", Some(("[acc:Poculum] [abl:vino] implevit.", "He filled the cup with wine."))),
                (&[Ablative, Genitive], "what it is filled with", None),
            ],
            None,
        ),

        // Verbs of remembering, forgetting, and feeling with the genitive
        "memini" => (
            vec![
                (&[Genitive, Accusative], "the person or thing remembered", Some(("[gen:Vivorum] memini.", "I remember the living."))),
            ],
            Some("Perfect in form, present in meaning. Persons are usually genitive; things may be accusative.".to_string()),
        ),
        "obliviscor" => (
            vec![
                (&[Genitive, Accusative], "the person or thing forgotten", Some(("Noli [gen:mei] oblivisci.", "Don’t forget me."))),
            ],
            None,
        ),
        "reminiscor" => (
            vec![
                (&[Genitive, Accusative], "the thing recalled", Some(("[gen:Veteris amicitiae] reminiscor.", "I recall our old friendship."))),
            ],
            None,
        ),
        "misereor" => (
            vec![
                (&[Genitive], "the person pitied", Some(("Miserere [gen:mei].", "Have pity on me."))),
            ],
            None,
        ),
        "miseret" => (
            vec![
                (&[Accusative], "the person who feels pity", Some(("[acc:Me] miseret [gen:tui].", "I pity you."))),
                (&[Genitive], "the person pitied", None),
            ],
            Some("Impersonal: the person feeling is accusative and the cause of the feeling is genitive.".to_string()),
        ),
        "paeniteo" => (
            vec![
                (&[Accusative], "the person who regrets (impersonal paenitet)", Some(("[acc:Me] paenitet [gen:stultitiae meae].", "I regret my foolishness."))),
                (&[Genitive], "what is regretted", None),
            ],
            Some("Usually impersonal paenitet: the person feeling is accusative and the cause is genitive.".to_string()),
        ),
        "pudet" => (
            vec![
                (&[Accusative], "the person ashamed", Some(("[acc:Me] pudet [gen:ignaviae].", "I am ashamed of my cowardice."))),
                (&[Genitive], "what causes the shame", None),
            ],
            Some("Impersonal: the person feeling is accusative and the cause is genitive.".to_string()),
        ),
        "taedet" => (
            vec![
                (&[Accusative], "the person weary", Some(("[acc:Nos] taedet [gen:laboris].", "We are weary of the work."))),
                (&[Genitive], "what causes the weariness", None),
            ],
            Some("Impersonal: the person feeling is accusative and the cause is genitive.".to_string()),
        ),

        // Judicial verbs: accusative of the person, genitive of the charge
        "accuso" => (
            vec![
                (&[Accusative], "the person accused", Some(("[acc:Eum] [gen:proditionis] accusant.", "They accuse him of treason."))),
                (&[Genitive], "the charge", None),
            ],
            None,
        ),
        "damno" => (
            vec![
                (&[Accusative], "the person condemned", Some(("Judices [acc:eum] [gen:furti] damnaverunt.", "The judges convicted him of theft."))),
                (&[Genitive], "the charge", None),
                (&[Ablative], "the penalty (e.g. capite, to death)", None),
            ],
            None,
        ),
        "condemno" => (
            vec![
                (&[Accusative], "the person condemned", Some(("Judices [acc:eum] [gen:furti] condemnaverunt.", "The judges convicted him of theft."))),
                (&[Genitive], "the charge", None),
            ],
            None,
        ),

        // Double accusatives
        "doceo" => (
            vec![
                (&[Accusative], "the person taught", Some(("Magister [acc:pueros] [acc:litteras] docet.", "The teacher teaches the boys their letters."))),
                (&[Accusative], "the thing taught", None),
            ],
            Some("Takes two accusatives: one for the person and one for the subject taught.".to_string()),
        ),
        "rogo" => (
            vec![
                (&[Accusative], "the person asked", Some(("[acc:Te] [acc:sententiam] rogo.", "I ask you your opinion."))),
                (&[Accusative], "the thing asked for", None),
            ],
            Some("Can take two accusatives. “Ask someone to do” is rogo ut with the subjunctive.".to_string()),
        ),
        "celo" => (
            vec![
                (&[Accusative], "the person kept in the dark", Some(("[acc:Hoc] [acc:te] celavi.", "I kept this from you."))),
                (&[Accusative], "the thing concealed", None),
            ],
            None,
        ),
        "posco" => (
            vec![
                (&[Accusative], "the thing demanded", Some(("[acc:Pacem] a Romanis poscunt.", "They demand peace from the Romans."))),
            ],
            Some("The person asked is usually a / ab with the ablative; a second accusative is also found.".to_string()),
        ),
        "oro" => (
            vec![
                (&[Accusative], "the person begged", Some(("[acc:Te] oro ut venias.", "I beg you to come."))),
            ],
            Some("The request usually follows as ut / ne with the subjunctive.".to_string()),
        ),

        // Common accusative verbs that learners expect to take the dative
        "jubeo" => (
            vec![
                (&[Accusative], "the person ordered", Some(("Dux [acc:milites] pugnare jubet.", "The leader orders the soldiers to fight."))),
            ],
            Some("Takes an accusative and infinitive. Compare impero, which takes the dative and ut / ne.".to_string()),
        ),
        "juvo" => (
            vec![
                (&[Accusative], "the person helped", Some(("Amici [acc:me] juvant.", "My friends help me."))),
            ],
            Some(HELP_ACCUSATIVE_NOTE.to_string()),
        ),
        "adjuvo" => (
            vec![
                (&[Accusative], "the person helped", Some(("[acc:Fortes] fortuna adjuvat.", "Fortune helps the brave."))),
            ],
            Some(HELP_ACCUSATIVE_NOTE.to_string()),
        ),
        "video" => (
            vec![
                (&[Accusative], "the person or thing seen", Some(("[acc:Puellam] video.", "I see the girl."))),
                (&[Dative], "with passive videor: the person to whom it seems", Some(("[dat:Mihi] videtur.", "It seems to me (I think)."))),
            ],
            Some("Active video takes an ordinary accusative. Passive videor (“seem”) takes a dative of the person.".to_string()),
        ),
        "metuo" => (
            vec![
                (&[Accusative], "the person or thing feared", Some(("[acc:Hostes] metuimus.", "We fear the enemy."))),
                (&[Dative], "the person one fears for", Some(("[dat:Liberis] metuit.", "She fears for her children."))),
            ],
            Some("“Fear that…” is ne with the subjunctive; “fear that… not” is ut or ne non.".to_string()),
        ),
        "laedo" => (
            vec![
                (&[Accusative], "the person or thing hurt", Some(("Verba tua [acc:me] laeserunt.", "Your words hurt me."))),
            ],
            Some("Compare noceo, which takes the dative.".to_string()),
        ),

        // Linking verb
        "sum1" => (
            vec![
                (&[Nominative], "a predicate noun or adjective (same case as the subject)", Some(("Marcus est [nom:agricola].", "Marcus is a farmer."))),
                (&[Dative], "the possessor (dative of possession)", Some(("[dat:Mihi] est liber.", "I have a book."))),
            ],
            Some("Sum is a linking verb and takes no direct object.".to_string()),
        ),

        // Vocabulary-ladder verbs (generated from apps/api/src/dictionary/verb-government.ts; keep the two in step)
        "habeo" => (
            vec![
                (&[Accusative], "the thing had or held", Some(("Marcus [acc:canem] habet.", "Marcus has a dog."))),
            ],
            Some("Latin can also show possession with {sum} and the dative: Mihi est canis, “I have a dog.”".to_string()),
        ),
        "amo" => (
            vec![
                (&[Accusative], "the person or thing loved", Some(("Mater [acc:filiam] amat.", "The mother loves her daughter."))),
            ],
            None,
        ),
        "voco" => (
            vec![
                (&[Accusative], "the person called", Some(("Pater [acc:filium] vocat.", "The father calls his son."))),
                (&[Accusative], "a second accusative: what someone is called", Some(("Romani [acc:Romulum] [acc:patrem] vocabant.", "The Romans called Romulus father."))),
            ],
            Some("Called to a place: ad or in with the accusative, as in Te ad cenam voco, “I invite you to dinner.”".to_string()),
        ),
        "saluto" => (
            vec![
                (&[Accusative], "the person greeted", Some(("Puella [acc:avum] salutat.", "The girl greets her grandfather."))),
            ],
            None,
        ),
        "facio" => (
            vec![
                (&[Accusative], "the thing made or done", Some(("Faber [acc:mensam] facit.", "The craftsman makes a table."))),
                (&[Accusative], "a second accusative: what someone is made", Some(("Populus [acc:Ciceronem] [acc:consulem] fecit.", "The people made Cicero consul."))),
            ],
            Some("In the passive ({fio}) both nouns are nominative: Cicero consul factus est, “Cicero was made consul.”".to_string()),
        ),
        "porto" => (
            vec![
                (&[Accusative], "the thing carried", Some(("Servus [acc:aquam] portat.", "The slave carries water."))),
            ],
            Some("Where to: ad or in with the accusative: Aquam in villam portat.".to_string()),
        ),
        "specto" => (
            vec![
                (&[Accusative], "the thing watched", Some(("[acc:Ludos] spectamus.", "We watch the games."))),
            ],
            None,
        ),
        "paro1" => (
            vec![
                (&[Accusative], "the thing prepared", Some(("Mater [acc:cenam] parat.", "Mother is preparing dinner."))),
            ],
            Some("With an infinitive it means “get ready to”: Parant discedere, “They are getting ready to leave.”".to_string()),
        ),
        "carpo" => (
            vec![
                (&[Accusative], "the thing picked", Some(("Puella [acc:flores] carpit.", "The girl picks flowers."))),
            ],
            None,
        ),
        "pono" => (
            vec![
                (&[Accusative], "the thing put", Some(("[acc:Librum] in mensa pono.", "I put the book on the table."))),
            ],
            Some("The place where something is put is in with the ablative (in mensa), not the accusative: Latin thinks of the spot where the thing rests, not the movement toward it.".to_string()),
        ),
        "teneo" => (
            vec![
                (&[Accusative], "the thing held", Some(("Puer [acc:pilam] tenet.", "The boy is holding a ball."))),
            ],
            None,
        ),
        "terreo" => (
            vec![
                (&[Accusative], "the person frightened", Some(("Leo [acc:pastorem] terret.", "The lion frightens the shepherd."))),
            ],
            None,
        ),
        "timeo" => (
            vec![
                (&[Accusative], "the person or thing feared", Some(("[acc:Lupum] timeo.", "I am afraid of the wolf."))),
                (&[Dative], "the person one fears for", Some(("Mater [dat:filio] timet.", "The mother fears for her son."))),
            ],
            Some("“Fear that…” is ne with the subjunctive; “fear that… not” is ut or ne non.".to_string()),
        ),
        "bibo1" => (
            vec![
                (&[Accusative], "the drink", Some(("[acc:Aquam] bibimus.", "We drink water."))),
            ],
            None,
        ),
        "edo1" => (
            vec![
                (&[Accusative], "the food eaten", Some(("Pueri [acc:panem] edunt.", "The boys eat bread."))),
            ],
            Some("Some forms have short alternatives that look like sum: est for edit, “he eats.”".to_string()),
        ),
        "custodio" => (
            vec![
                (&[Accusative], "the person or thing guarded", Some(("Canis [acc:villam] custodit.", "The dog guards the farmhouse."))),
            ],
            None,
        ),
        "lego2" => (
            vec![
                (&[Accusative], "the thing read", Some(("[acc:Epistulam] lego.", "I am reading a letter."))),
            ],
            None,
        ),
        "scribo" => (
            vec![
                (&[Accusative], "the thing written", Some(("[acc:Epistulam] [dat:tibi] scribo.", "I am writing you a letter."))),
                (&[Dative], "the person written to (for letters, ad with the accusative is more usual)", None),
            ],
            None,
        ),
        "disco" => (
            vec![
                (&[Accusative], "the thing learned", Some(("Pueri [acc:litteras] discunt.", "The boys learn their letters."))),
            ],
            Some("The teacher is ab with the ablative: a magistro discere, “to learn from the teacher.” With an infinitive: “learn how to.”".to_string()),
        ),
        "audio" => (
            vec![
                (&[Accusative], "the person or thing heard", Some(("[acc:Vocem] tuam audio.", "I hear your voice."))),
            ],
            Some("The person you hear something from is ab, ex, or de with the ablative. “Hear that…” takes the accusative and infinitive.".to_string()),
        ),
        "respondeo" => (
            vec![
                (&[Dative], "the person answered", Some(("[dat:Magistro] respondeo.", "I answer the teacher."))),
            ],
            Some("English “answer” takes a direct object, but Latin puts the person or thing in the dative, not the accusative. A question or letter answered can be ad with the accusative.".to_string()),
        ),
        "dico2" => (
            vec![
                (&[Accusative], "the thing said", Some(("[acc:Verum] [dat:tibi] dico.", "I am telling you the truth."))),
                (&[Dative], "the person told", None),
            ],
            Some("“Say that…” takes the accusative and infinitive: Dicit se aegrum esse, “He says that he is ill.”".to_string()),
        ),
        "canto" => (
            vec![
                (&[Accusative], "the song sung", Some(("Poeta [acc:carmen] cantat.", "The poet sings a song."))),
            ],
            None,
        ),
        "narro" => (
            vec![
                (&[Accusative], "the story told", Some(("Avia [acc:fabulam] [dat:liberis] narrat.", "Grandmother tells the children a story."))),
                (&[Dative], "the person told", None),
            ],
            None,
        ),
        "scio" => (
            vec![
                (&[Accusative], "the thing known", Some(("[acc:Hoc] scio.", "I know this."))),
            ],
            Some("Most often followed by the accusative and infinitive: Scio te adesse, “I know that you are here.” To know a person, Latin uses novi (from {nosco}), not scio.".to_string()),
        ),
        "nescio" => (
            vec![
                (&[Accusative], "the thing not known", Some(("[acc:Nomen] ejus nescio.", "I do not know his name."))),
            ],
            Some("Nescio quis means “someone or other.”".to_string()),
        ),
        "emo" => (
            vec![
                (&[Accusative], "the thing bought", Some(("[acc:Panem] [abl:asse] emi.", "I bought bread for an as."))),
                (&[Ablative], "the price (ablative of price)", None),
            ],
            Some("The seller is ab with the ablative. A relative price is genitive: Quanti emisti? “How much did you pay?”".to_string()),
        ),
        "vendo" => (
            vec![
                (&[Accusative], "the thing sold", Some(("[acc:Equum] [dat:amico] [abl:magno] vendidit.", "He sold the horse to his friend at a high price."))),
                (&[Dative], "the buyer", None),
                (&[Ablative], "the price (ablative of price)", None),
            ],
            None,
        ),
        "quaero" => (
            vec![
                (&[Accusative], "the thing looked for", Some(("[acc:Canem] meum quaero.", "I am looking for my dog."))),
            ],
            Some("The person asked is ex, ab, or de with the ablative: Quaero ex te, “I ask you.”".to_string()),
        ),
        "numero1" => (
            vec![
                (&[Accusative], "the things counted", Some(("Pastor [acc:oves] numerat.", "The shepherd counts the sheep."))),
            ],
            None,
        ),
        "invenio" => (
            vec![
                (&[Accusative], "the thing found", Some(("[acc:Anulum] in via inveni.", "I found a ring in the street."))),
            ],
            None,
        ),
        "accipio" => (
            vec![
                (&[Accusative], "the thing received", Some(("[acc:Epistulam] a patre accepi.", "I received a letter from my father."))),
            ],
            Some("The giver is ab with the ablative.".to_string()),
        ),
        "volo1" => (
            vec![
                (&[Accusative], "the thing wanted", Some(("[acc:Pacem] volumus.", "We want peace."))),
            ],
            Some("Most often followed by an infinitive: Volo discere, “I want to learn.”".to_string()),
        ),
        "rideo" => (
            vec![
                (&[Accusative], "the person or thing laughed at", Some(("Omnes [acc:me] rident.", "Everyone laughs at me."))),
            ],
            Some("Often used without an object: Puella ridet, “The girl laughs.”".to_string()),
        ),
        "duco" => (
            vec![
                (&[Accusative], "the person or thing led", Some(("Pastor [acc:oves] ad flumen ducit.", "The shepherd leads the sheep to the river."))),
            ],
            Some("Uxorem ducere, “to marry” (said of a man), literally “to lead home a wife.” Compare {nubo}, said of a woman.".to_string()),
        ),
        "peto" => (
            vec![
                (&[Accusative], "the thing sought, or the place or person headed for or attacked", Some(("[acc:Pacem] a Romanis petunt.", "They seek peace from the Romans."))),
            ],
            Some("The person asked is ab with the ablative. With a town it means “head for”: Romam petit, “He makes for Rome.”".to_string()),
        ),
        "fero" => (
            vec![
                (&[Accusative], "the thing carried or brought", Some(("Servus [acc:cibum] [dat:domino] fert.", "The slave brings his master food."))),
                (&[Dative], "the person it is brought to", None),
            ],
            None,
        ),
        "moveo" => (
            vec![
                (&[Accusative], "the thing moved", Some(("Ventus [acc:folia] movet.", "The wind moves the leaves."))),
            ],
            None,
        ),
        "mitto" => (
            vec![
                (&[Accusative], "the person or thing sent", Some(("Rex [acc:nuntium] ad urbem mittit.", "The king sends a messenger to the city."))),
            ],
            Some("Where to: ad or in with the accusative.".to_string()),
        ),
        "relinquo" => (
            vec![
                (&[Accusative], "the person or thing left", Some(("[acc:Patriam] reliquit.", "He left his homeland."))),
            ],
            None,
        ),
        "servo" => (
            vec![
                (&[Accusative], "the person or thing saved or kept", Some(("Miles [acc:amicum] servavit.", "The soldier saved his friend."))),
            ],
            Some("What someone is saved from is ex or ab with the ablative.".to_string()),
        ),
        "mergo" => (
            vec![
                (&[Accusative], "the thing sunk or dipped", Some(("Tempestas [acc:navem] mersit.", "The storm sank the ship."))),
            ],
            None,
        ),
        "jacto" => (
            vec![
                (&[Accusative], "the thing thrown", Some(("Pueri [acc:lapides] in aquam jactant.", "The boys throw stones into the water."))),
            ],
            Some("{Se jactare}, “to boast,” is literally “to toss oneself about.”".to_string()),
        ),
        "capto" => (
            vec![
                (&[Accusative], "the thing one tries to catch", Some(("Feles [acc:murem] captat.", "The cat is trying to catch the mouse."))),
            ],
            None,
        ),
        "doleo" => (
            vec![
                (&[Accusative], "what one grieves over", Some(("[acc:Mortem] amici doleo.", "I grieve over my friend’s death."))),
            ],
            Some("The cause can also be ablative, or quod or the accusative and infinitive. Of pain, the part that hurts is the subject: Caput dolet, “My head aches.”".to_string()),
        ),
        "curo" => (
            vec![
                (&[Accusative], "the person or thing cared for", Some(("Medicus [acc:aegrum] curat.", "The doctor takes care of the sick man."))),
            ],
            Some("With a gerundive it means “have something done”: Pontem faciendum curavit, “He had a bridge built.”".to_string()),
        ),
        "sano" => (
            vec![
                (&[Accusative], "the person or thing healed", Some(("Medicus [acc:puerum] sanavit.", "The doctor healed the boy."))),
            ],
            None,
        ),
        "lavo" => (
            vec![
                (&[Accusative], "the person or thing washed", Some(("Mater [acc:infantem] lavat.", "The mother washes the baby."))),
            ],
            Some("Passive lavor (and lavo alone) can mean “bathe.”".to_string()),
        ),
        "ludo" => (
            vec![
                (&[Ablative], "the game played", Some(("Pueri [abl:pila] ludunt.", "The boys are playing ball."))),
            ],
            Some("The game is ablative, literally “play with a ball.” English “play” takes a direct object here, but Latin does not.".to_string()),
        ),
        "invito" => (
            vec![
                (&[Accusative], "the person invited", Some(("[acc:Amicos] ad cenam invito.", "I invite my friends to dinner."))),
            ],
            Some("What they are invited to: ad or in with the accusative.".to_string()),
        ),
        "celebro" => (
            vec![
                (&[Accusative], "the occasion celebrated", Some(("[acc:Diem natalem] celebramus.", "We celebrate the birthday."))),
            ],
            None,
        ),
        "gaudeo" => (
            vec![
                (&[Ablative], "the cause of joy (ablative of cause)", Some(("[abl:Victoria] gaudent.", "They rejoice in the victory."))),
            ],
            Some("Also with quod or the accusative and infinitive: Gaudeo te venisse, “I am glad you have come.” Semi-deponent: perfect gavisus sum.".to_string()),
        ),
        "colo1" => (
            vec![
                (&[Accusative], "the land tilled or the god worshipped", Some(("Agricola [acc:agros] colit.", "The farmer tills the fields."))),
            ],
            Some("Also “worship” or “honor”: deos colere, “to worship the gods.”".to_string()),
        ),
        "sacrifico" => (
            vec![
                (&[Dative], "the god sacrificed to", Some(("Romani [dat:Jovi] [acc:taurum] sacrificant.", "The Romans sacrifice a bull to Jupiter."))),
                (&[Accusative, Ablative], "the victim offered", None),
            ],
            None,
        ),
        "adoro" => (
            vec![
                (&[Accusative], "the god worshipped or the person begged", Some(("[acc:Deos] adorant.", "They worship the gods."))),
            ],
            None,
        ),
        "placo" => (
            vec![
                (&[Accusative], "the person or god appeased", Some(("[acc:Deos] sacrificiis placant.", "They appease the gods with sacrifices."))),
            ],
            None,
        ),
        "capio1" => (
            vec![
                (&[Accusative], "the thing taken", Some(("Milites [acc:urbem] ceperunt.", "The soldiers took the city."))),
            ],
            None,
        ),
        "fugio" => (
            vec![
                (&[Accusative], "the person or thing fled from", Some(("[acc:Periculum] fugit.", "He flees from danger."))),
            ],
            Some("Unlike English “flee from,” fugio can take a direct object. Without one, where from is ab, ex, or de with the ablative.".to_string()),
        ),
        "vulnero" => (
            vec![
                (&[Accusative], "the person wounded", Some(("Sagitta [acc:militem] vulneravit.", "An arrow wounded the soldier."))),
            ],
            None,
        ),
        "vinco" => (
            vec![
                (&[Accusative], "the enemy defeated", Some(("Caesar [acc:Gallos] vicit.", "Caesar defeated the Gauls."))),
            ],
            None,
        ),
        "oppugno1" => (
            vec![
                (&[Accusative], "the place attacked", Some(("Hostes [acc:castra] oppugnant.", "The enemy are attacking the camp."))),
            ],
            None,
        ),
        "defendo" => (
            vec![
                (&[Accusative], "the person or place defended", Some(("Milites [acc:urbem] ab hostibus defendunt.", "The soldiers defend the city from the enemy."))),
            ],
            Some("What it is defended against: ab with the ablative, or contra with the accusative.".to_string()),
        ),
        "interficio" => (
            vec![
                (&[Accusative], "the person killed", Some(("Latrones [acc:mercatorem] interfecerunt.", "The robbers killed the merchant."))),
            ],
            None,
        ),
        "munio1" => (
            vec![
                (&[Accusative], "the place fortified", Some(("Milites [acc:castra] muniunt.", "The soldiers fortify the camp."))),
            ],
            None,
        ),
        "occupo" => (
            vec![
                (&[Accusative], "the place seized", Some(("Hostes [acc:collem] occupaverunt.", "The enemy seized the hill."))),
            ],
            None,
        ),
        "constituo" => (
            vec![
                (&[Accusative], "the thing set up or fixed", Some(("[acc:Diem] constituimus.", "We fixed a day."))),
            ],
            Some("With an infinitive it means “decide to”: Constituit discedere, “He decided to leave.”".to_string()),
        ),
        "cognosco" => (
            vec![
                (&[Accusative], "the thing or person learned about", Some(("[acc:Veritatem] cognovit.", "He learned the truth."))),
            ],
            Some("The perfect cognovi means “I know” (literally “I have learned”).".to_string()),
        ),
        "aedifico" => (
            vec![
                (&[Accusative], "the thing built", Some(("[acc:Domum novam] aedificant.", "They are building a new house."))),
            ],
            None,
        ),
        "fabrico" => (
            vec![
                (&[Accusative], "the thing made", Some(("Faber [acc:gladium] fabricat.", "The smith makes a sword."))),
            ],
            None,
        ),
        "pingo" => (
            vec![
                (&[Accusative], "the thing painted", Some(("Pictor [acc:murum] pingit.", "The painter paints the wall."))),
            ],
            None,
        ),
        "exstinguo" => (
            vec![
                (&[Accusative], "the fire or light put out", Some(("Servi [acc:ignem] exstinguunt.", "The slaves put out the fire."))),
            ],
            None,
        ),
        "consumo" => (
            vec![
                (&[Accusative], "the thing used up", Some(("Ignis [acc:villam] consumpsit.", "The fire destroyed the farmhouse."))),
            ],
            None,
        ),
        "plaudo" => (
            vec![
                (&[Dative], "the person applauded", Some(("Populus [dat:histrioni] plaudit.", "The people applaud the actor."))),
            ],
            Some("English “applaud” takes a direct object, but Latin puts the person or thing in the dative, not the accusative.".to_string()),
        ),
        "eligo" => (
            vec![
                (&[Accusative], "the person or thing chosen", Some(("Milites [acc:ducem] eligunt.", "The soldiers choose a leader."))),
            ],
            None,
        ),
        "judico" => (
            vec![
                (&[Accusative], "the person or matter judged", Some(("Senatus [acc:Antonium] [acc:hostem] judicavit.", "The Senate declared Antony a public enemy."))),
                (&[Accusative], "a second accusative: what someone is declared to be", None),
            ],
            Some("“Judge that…” takes the accusative and infinitive.".to_string()),
        ),
        "absolvo" => (
            vec![
                (&[Accusative], "the person acquitted", Some(("Judices [acc:eum] [gen:proditionis] absolverunt.", "The judges acquitted him of treason."))),
                (&[Genitive], "the charge", None),
            ],
            Some("The opposite of {damno} and {condemno}, with the same cases.".to_string()),
        ),
        "sero1" => (
            vec![
                (&[Accusative], "the seed sown", Some(("Agricola [acc:frumentum] serit.", "The farmer sows grain."))),
            ],
            None,
        ),
        "meto2" => (
            vec![
                (&[Accusative], "the crop reaped", Some(("Agricolae [acc:frumentum] metunt.", "The farmers reap the grain."))),
            ],
            None,
        ),
        "colligo1" => (
            vec![
                (&[Accusative], "the things gathered", Some(("Pueri [acc:ligna] colligunt.", "The boys gather firewood."))),
            ],
            None,
        ),
        "premo" => (
            vec![
                (&[Accusative], "the person or thing pressed", Some(("Hostes [acc:nostros] premebant.", "The enemy were pressing our men hard."))),
            ],
            None,
        ),
        "effugio" => (
            vec![
                (&[Accusative], "the person or thing escaped", Some(("[acc:Mortem] effugit.", "He escaped death."))),
            ],
            None,
        ),
        "decipio" => (
            vec![
                (&[Accusative], "the person deceived", Some(("Vulpes [acc:corvum] decepit.", "The fox tricked the crow."))),
            ],
            None,
        ),
        "condo" => (
            vec![
                (&[Accusative], "the city founded or the thing stored away", Some(("Romulus [acc:Romam] condidit.", "Romulus founded Rome."))),
            ],
            None,
        ),
        "deleo" => (
            vec![
                (&[Accusative], "the thing destroyed", Some(("Romani [acc:Carthaginem] deleverunt.", "The Romans destroyed Carthage."))),
            ],
            None,
        ),
        "subigo" => (
            vec![
                (&[Accusative], "the people conquered", Some(("Romani [acc:gentes] subegerunt.", "The Romans conquered the peoples."))),
            ],
            None,
        ),
        "expello" => (
            vec![
                (&[Accusative], "the person driven out", Some(("[acc:Regem] [abl:patria] expulerunt.", "They drove the king from his homeland."))),
                (&[Ablative], "the place driven from (ex or ab is also used)", None),
            ],
            None,
        ),
        "polliceor" => (
            vec![
                (&[Accusative], "the thing promised", Some(("[acc:Auxilium] [dat:sociis] pollicetur.", "He promises help to the allies."))),
                (&[Dative], "the person promised", None),
            ],
            Some("A promise to do something is usually the accusative and future infinitive: Pollicetur se venturum esse, “He promises that he will come.”".to_string()),
        ),
        "cogito" => (
            vec![
                (&[Accusative], "the thing thought about or planned", Some(("[acc:Fugam] cogitat.", "He is thinking of flight."))),
            ],
            Some("“Think about” is often de with the ablative: De patria cogito.".to_string()),
        ),
        "intellego" => (
            vec![
                (&[Accusative], "the thing understood", Some(("[acc:Verba] tua intellego.", "I understand your words."))),
            ],
            Some("“Understand that…” takes the accusative and infinitive.".to_string()),
        ),
        "puto" => (
            vec![
                (&[Accusative], "the person or thing judged", Some(("[acc:Te] [acc:sapientem] puto.", "I consider you wise."))),
                (&[Accusative], "a second accusative: what they are judged to be", None),
            ],
            Some("“Think that…” takes the accusative and infinitive: Puto te errare, “I think you are wrong.”".to_string()),
        ),
        "arbitror" => (
            vec![
                (&[Accusative], "the person or thing judged", Some(("[acc:Eum] [acc:virum bonum] arbitror.", "I consider him a good man."))),
                (&[Accusative], "a second accusative: what they are judged to be", None),
            ],
            Some("“Think that…” takes the accusative and infinitive.".to_string()),
        ),
        "existimo" => (
            vec![
                (&[Accusative], "the person or thing judged", Some(("[acc:Eum] [acc:hominem honestum] existimo.", "I consider him an honorable man."))),
                (&[Accusative], "a second accusative: what they are judged to be", None),
            ],
            Some("“Think that…” takes the accusative and infinitive.".to_string()),
        ),
        "manumitto" => (
            vec![
                (&[Accusative], "the slave freed", Some(("Dominus [acc:servum] manumisit.", "The master freed the slave."))),
            ],
            None,
        ),
        "lugeo" => (
            vec![
                (&[Accusative], "the person or thing mourned", Some(("[acc:Mortem] patris lugebat.", "He was mourning his father’s death."))),
            ],
            None,
        ),
        "debeo" => (
            vec![
                (&[Accusative], "the thing owed", Some(("[acc:Pecuniam] [dat:tibi] debeo.", "I owe you money."))),
                (&[Dative], "the person owed", None),
            ],
            Some("With an infinitive it means “ought”: Debes laborare, “You ought to work.”".to_string()),
        ),
        "ulciscor" => (
            vec![
                (&[Accusative], "the wrong avenged, or the person punished", Some(("[acc:Mortem] patris ulciscitur.", "He avenges his father’s death."))),
            ],
            Some("The accusative can be the person or wrong avenged (ulcisci patrem, “avenge one’s father”) or the person punished (ulcisci hostes, “take vengeance on the enemy”); context decides.".to_string()),
        ),
        "solvo" => (
            vec![
                (&[Accusative], "the thing loosened, untied, or paid", Some(("Nauta [acc:funem] solvit.", "The sailor unties the rope."))),
                (&[Dative], "the person paid", Some(("[acc:Pecuniam] [dat:creditori] solvit.", "He paid the money to his creditor."))),
            ],
            Some("Navem solvere, or solvere alone, means “set sail.” What someone is freed from is ablative: cura solvere, “to free from care.”".to_string()),
        ),
        "onero" => (
            vec![
                (&[Accusative], "the person or thing loaded", Some(("Mercator [acc:asinum] [abl:saccis] onerat.", "The merchant loads the donkey with sacks."))),
                (&[Ablative], "what it is loaded with", None),
            ],
            None,
        ),
        "exonero" => (
            vec![
                (&[Accusative], "the thing unloaded or relieved", Some(("Nautae [acc:navem] exonerant.", "The sailors unload the ship."))),
            ],
            None,
        ),
        "mutuor" => (
            vec![
                (&[Accusative], "the thing borrowed", Some(("[acc:Pecuniam] ab amico mutuatus est.", "He borrowed money from a friend."))),
            ],
            Some("The lender is ab with the ablative.".to_string()),
        ),
        "occido1" => (
            vec![
                (&[Accusative], "the person killed", Some(("Latro [acc:viatorem] occidit.", "The robber killed the traveller."))),
            ],
            None,
        ),
        "tremo" => (
            vec![
                (&[Accusative], "what one trembles at", Some(("[acc:Iram] regis tremunt.", "They tremble at the king’s anger."))),
            ],
            Some("Often used without an object: Tremit, “He trembles.”".to_string()),
        ),
        "effundo" => (
            vec![
                (&[Accusative], "the thing poured out", Some(("[acc:Vinum] in terram effudit.", "He poured the wine out on the ground."))),
            ],
            None,
        ),
        "obruo" => (
            vec![
                (&[Accusative], "the person or thing buried or overwhelmed", Some(("Nix [acc:viam] obruit.", "Snow buried the road."))),
            ],
            None,
        ),
        "fleo" => (
            vec![
                (&[Accusative], "the person or thing wept for", Some(("[acc:Amicum mortuum] flet.", "She weeps for her dead friend."))),
            ],
            Some("Often used without an object: Infans flet, “The baby is crying.”".to_string()),
        ),
        "gemo" => (
            vec![
                (&[Accusative], "what one laments", Some(("[acc:Casum] amici gemit.", "He laments his friend’s misfortune."))),
            ],
            Some("Often used without an object: “groan.”".to_string()),
        ),
        "cupio" => (
            vec![
                (&[Accusative], "the thing desired", Some(("[acc:Gloriam] cupit.", "He desires glory."))),
            ],
            Some("Most often followed by an infinitive: Cupio discere, “I want to learn.”".to_string()),
        ),
        "odi" => (
            vec![
                (&[Accusative], "the person or thing hated", Some(("[acc:Bellum] odi.", "I hate war."))),
            ],
            Some("Perfect in form, present in meaning: odi, “I hate.” Compare {memini}.".to_string()),
        ),
        "laboro" => (
            vec![
                (&[Ablative], "in the sense “suffer from”: the illness or trouble", Some(("[abl:Morbo] laborat.", "He is suffering from an illness."))),
            ],
            Some("Usually takes no direct object: Laboro, “I work.” In the sense “suffer from,” ex with the ablative is also used.".to_string()),
        ),
        "valeo" => (
            vec![
                (&[Ablative], "what one is strong in", Some(("Galli [abl:equitatu] valent.", "The Gauls are strong in cavalry."))),
            ],
            Some("Otherwise takes no direct object. Vale, “goodbye,” is literally “be well.”".to_string()),
        ),
        "ambulo" => (
            vec![],
            Some("Usually takes no direct object. Where to: ad or in with the accusative (Ad forum ambulo); where: in with the ablative (In horto ambulat).".to_string()),
        ),
        "sedeo" => (
            vec![],
            Some("Takes no direct object. Where: in with the ablative (In sella sedet, “He sits on a chair”).".to_string()),
        ),
        "dormio" => (
            vec![],
            Some("Takes no direct object.".to_string()),
        ),
        "habito" => (
            vec![],
            Some("Takes no direct object. Where: in with the ablative (In urbe habito), or the locative for towns (Romae habito, “I live in Rome”).".to_string()),
        ),
        "sto" => (
            vec![],
            Some("Takes no direct object. Where: in with the ablative (In ponte stat, “He stands on the bridge”).".to_string()),
        ),
        "curro" => (
            vec![],
            Some("Takes no direct object. Where to: ad or in with the accusative (Ad portam currit, “He runs to the gate”).".to_string()),
        ),
        "jaceo" => (
            vec![],
            Some("Takes no direct object. Where: in with the ablative ({In lecto jacet}, “He lies in bed”).".to_string()),
        ),
        "clamo" => (
            vec![],
            Some("Takes no direct object. What is shouted can follow as a quotation or as the accusative and infinitive.".to_string()),
        ),
        "navigo" => (
            vec![],
            Some("Usually takes no direct object, but can take the sea sailed over in the accusative (aequor navigare). Where to: ad or in with the accusative; for towns and small islands, the accusative alone, without a preposition (Athenas navigat, “He sails to Athens”).".to_string()),
        ),
        "nato" => (
            vec![],
            Some("Takes no direct object.".to_string()),
        ),
        "luceo" => (
            vec![],
            Some("Takes no direct object.".to_string()),
        ),
        "fluo" => (
            vec![],
            Some("Takes no direct object.".to_string()),
        ),
        "eo1" => (
            vec![],
            Some("Takes no direct object. Where to: ad or in with the accusative (In forum eo); for towns and small islands, the accusative alone, without a preposition (Romam eo, “I go to Rome”). Where from: ab, ex, or de with the ablative.".to_string()),
        ),
        "venio" => (
            vec![],
            Some("Takes no direct object. Where to: ad or in with the accusative (Ad villam venit); for towns and small islands, the accusative alone, without a preposition (Romam venit, “He comes to Rome”).".to_string()),
        ),
        "redeo" => (
            vec![],
            Some("Takes no direct object. Where to: ad or in with the accusative; home is domum, with no preposition (Domum redeo, “I go back home”).".to_string()),
        ),
        "discedo" => (
            vec![],
            Some("Takes no direct object. Where from: ab, ex, or de with the ablative (Ex urbe discessit); for towns, the ablative alone (Roma discessit, “He left Rome”).".to_string()),
        ),
        "maneo" => (
            vec![],
            Some("Takes no direct object. Where: in with the ablative, or domi, “at home” (Domi maneo, “I stay at home”).".to_string()),
        ),
        "cado" => (
            vec![],
            Some("Takes no direct object.".to_string()),
        ),
        "surgo" => (
            vec![],
            Some("Takes no direct object.".to_string()),
        ),
        "salto" => (
            vec![],
            Some("Usually takes no direct object, but can take the role or story danced in the accusative (Cyclopa saltare, “to dance the Cyclops”).".to_string()),
        ),
        "ceno" => (
            vec![],
            Some("Takes no direct object. At someone’s house: apud with the accusative (Apud amicum cenat, “He dines at his friend’s house”).".to_string()),
        ),
        "ardeo" => (
            vec![],
            Some("Usually takes no direct object. The cause of the feeling is ablative: Amore ardet, “He is burning with love.” Poets can put the person loved in the accusative: Corydon ardebat Alexin, “Corydon burned for Alexis.”".to_string()),
        ),
        "pugno" => (
            vec![],
            Some("Takes no direct object. The enemy is cum with the ablative (Cum Gallis pugnant, “They fight with the Gauls”), or contra or adversus with the accusative.".to_string()),
        ),
        "cresco" => (
            vec![],
            Some("Takes no direct object.".to_string()),
        ),
        "regno" => (
            vec![],
            Some("Takes no direct object. Where: in with the ablative. To rule a people, use {rego} with the accusative or impero with the dative.".to_string()),
        ),
        "disputo" => (
            vec![],
            Some("Takes no direct object. The topic is usually de with the ablative (De philosophia disputant, “They debate about philosophy”).".to_string()),
        ),
        "orior" => (
            vec![],
            Some("Takes no direct object. Sol oritur, “the sun rises.” Origin: ab or ex with the ablative.".to_string()),
        ),
        "suspiro" => (
            vec![],
            Some("Usually takes no direct object. Poets can put the person or thing sighed for in the accusative.".to_string()),
        ),
        _ => return None,
    })
}

/// Notes are English; only `{Latin}` spans follow the letterform (so “subjunctive” keeps its j).
fn format_marked_latin(note: &str, letterform: Letterform) -> String {
    static LATIN_SPAN: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\{([^}]*)\}").unwrap());
    LATIN_SPAN.replace_all(note, |caps: &regex::Captures| format_latin(&caps[1], letterform)).into_owned()
}

fn mark_case(mark: &str) -> Option<GovernedCase> {
    match mark {
        "nom" => Some(GovernedCase::Nominative),
        "gen" => Some(GovernedCase::Genitive),
        "dat" => Some(GovernedCase::Dative),
        "acc" => Some(GovernedCase::Accusative),
        "abl" => Some(GovernedCase::Ablative),
        _ => None,
    }
}

static CASE_MARK: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\[(nom|gen|dat|acc|abl):([^\]]+)\]").unwrap());

/// Split `Victor [dat:captivis] pepercit.` into plain and case-marked runs.
pub fn parse_marked_example(marked: &str, letterform: Letterform) -> Vec<GovernmentExampleSegment> {
    let mut segments = Vec::new();
    let mut last = 0;
    for caps in CASE_MARK.captures_iter(marked) {
        let whole = caps.get(0).unwrap();
        if whole.start() > last {
            segments.push(GovernmentExampleSegment { text: format_latin(&marked[last..whole.start()], letterform), case: None });
        }
        segments.push(GovernmentExampleSegment { text: format_latin(&caps[2], letterform), case: mark_case(&caps[1]) });
        last = whole.end();
    }
    if last < marked.len() {
        segments.push(GovernmentExampleSegment { text: format_latin(&marked[last..], letterform), case: None });
    }
    segments
}

pub fn curated_verb_government(entry_key: &str, letterform: Letterform) -> Option<VerbGovernment> {
    let (patterns, note) = curated(entry_key)?;
    Some(VerbGovernment {
        source: GovernmentSource::Curated,
        patterns: patterns
            .iter()
            .map(|(cases, role, _)| GovernmentPattern { cases: cases.to_vec(), role: role.to_string(), usage: None })
            .collect(),
        examples: patterns
            .iter()
            .filter_map(|(_, _, example)| {
                let (latin, english) = (*example)?;
                if latin.is_empty() || english.is_empty() {
                    return None;
                }
                let segments = parse_marked_example(latin, letterform);
                let latin = segments.iter().map(|segment| segment.text.as_str()).collect();
                Some(GovernmentExample { latin, english: english.to_string(), segments })
            })
            .collect(),
        note: note.filter(|n| !n.is_empty()).map(|n| format_marked_latin(&n, letterform)),
    })
}

fn case_abbreviation(abbreviation: &str) -> Option<GovernedCase> {
    match abbreviation {
        "gen" => Some(GovernedCase::Genitive),
        "dat" => Some(GovernedCase::Dative),
        "acc" => Some(GovernedCase::Accusative),
        "abl" => Some(GovernedCase::Ablative),
        _ => None,
    }
}

// `(?-u:\b)` is JavaScript's ASCII word boundary.

/// A Lewis & Short sense heading that names a construction: `With dat.: …`, `Absol. or with dat.`,
/// `Constr. with abl.`, `c. gen.`. Captures the case and the text up to the first colon.
static CONSTRUCTION_HEADING: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i)^\s*(?:constr\.\s*)?(?:absol\.,?\s*(?:or|and)\s*)?(?:with|c\.)\s+(gen|dat|acc|abl)(?-u:\b)\.?([^:]{0,80})")
        .unwrap()
});

/// `acc. and inf.`, `abl. gerund`: a clause or verbal noun, not a plain noun object.
/// `abl. alone`: place-from or origin without a preposition, not an object.
static NOT_A_NOUN_OBJECT: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i)^\s*(?:(?:and|or|with|et)\s+(?:inf|gerund|sup|obj|a\s+clause|ut|ne|quod|rel)|alone(?-u:\b))").unwrap()
});

/// An author citation with a book or line number: `Cic. Fam. 14, 7`, `id. Bacch. 3`, `Sil. 3`.
static CITATION: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?-u:\b)(?:id|[A-Z][a-z]{1,8})\.(?:\s*[A-Z][A-Za-z]{0,8}\.)*\s*[0-9]").unwrap());

/// A construction attested only once is a curiosity (lugeo + gen., Sil.), not how the verb is used.
const MIN_CITATIONS: usize = 2;

fn citation_count(text: &str) -> usize {
    CITATION.find_iter(text).count()
}

/// `With dat., to be anxious about or for a person`: the sense this construction carries.
fn sense_from_qualifier(rest: &str) -> String {
    static SENSE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?i)^\s*(?:\([^)]*\))?\s*,\s*(to\s[^:;(]+)").unwrap());
    static LAST_WORD: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\s+\S*$").unwrap());
    let sense = SENSE.captures(rest).map(|caps| js::trim(&caps[1]).to_string()).unwrap_or_default();
    if sense.is_empty() {
        return String::new();
    }
    if js::len(&sense) <= 60 {
        return format!("in the sense “{sense}”");
    }
    let cut = js::slice_to(&sense, 60);
    let cut = match LAST_WORD.find(&cut) {
        Some(found) => format!("{}{}", &cut[..found.start()], &cut[found.end()..]),
        None => cut,
    };
    format!("in the sense “{cut}…”")
}

fn usage_from_qualifier(rest: &str) -> Option<GovernmentUsage> {
    static PARENTHETICAL: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^\s*\(([^)]*)").unwrap());
    static RARE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?-u:\b)rare").unwrap());
    static COMMON: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"freq|usual|common").unwrap());
    static POST: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"post-?class|post-?aug|(?-u:\b)late(?-u:\b)|eccl").unwrap());
    static ANTE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"ante-?class|anteclass").unwrap());
    static CLASSICAL: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?-u:\b)class\.").unwrap());
    let parenthetical = PARENTHETICAL.captures(rest).map(|caps| caps[1].to_lowercase()).unwrap_or_default();
    if parenthetical.is_empty() {
        return None;
    }
    if RARE.is_match(&parenthetical) {
        return Some(GovernmentUsage::Rare);
    }
    // Before the period labels: "(so most freq. in prose and poetry)" is a frequency, not "poetic".
    if COMMON.is_match(&parenthetical) {
        return Some(GovernmentUsage::Common);
    }
    if POST.is_match(&parenthetical) {
        return Some(GovernmentUsage::PostClassical);
    }
    if ANTE.is_match(&parenthetical) {
        return Some(GovernmentUsage::AnteClassical);
    }
    if parenthetical.contains("poet") {
        return Some(GovernmentUsage::Poetic);
    }
    if CLASSICAL.is_match(&parenthetical) {
        return Some(GovernmentUsage::Common);
    }
    None
}

fn role_from_qualifier(rest: &str) -> String {
    static OF: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r"(?i)^\s*(?:\([^)]*\)\s*)?of\s+(?:the\s+)?(pers(?:on)?|thing|place)s?(?-u:\b)").unwrap()
    });
    let Some(caps) = OF.captures(rest) else {
        return String::new();
    };
    let lower = caps[1].to_lowercase();
    let noun = if lower.starts_with("pers") { "person".to_string() } else { lower };
    format!("of the {noun}")
}

fn usage_rank(usage: Option<GovernmentUsage>) -> u8 {
    match usage {
        Some(GovernmentUsage::Common) => 0,
        None => 1,
        Some(GovernmentUsage::AnteClassical) => 2,
        Some(GovernmentUsage::PostClassical) => 3,
        Some(GovernmentUsage::Poetic) => 4,
        Some(GovernmentUsage::Rare) => 5,
    }
}

/// Cases Lewis & Short names for this verb's constructions, most frequent first.
/// Returns None when no sense heading names a case.
pub fn lewis_short_verb_government<'a>(sense_texts: impl IntoIterator<Item = Option<&'a str>>) -> Option<VerbGovernment> {
    struct Found {
        case: GovernedCase,
        usage: Option<GovernmentUsage>,
        roles: Vec<String>,
    }
    // In first-seen order, which is also the tie-break when sorting by usage.
    let mut found: Vec<Found> = Vec::new();
    for text in sense_texts {
        let text = text.unwrap_or("");
        let Some(caps) = CONSTRUCTION_HEADING.captures(text) else {
            continue;
        };
        let Some(governed) = case_abbreviation(&caps[1].to_lowercase()) else {
            continue;
        };
        let rest = caps.get(2).map_or("", |m| m.as_str());
        if NOT_A_NOUN_OBJECT.is_match(rest) {
            continue;
        }
        if citation_count(text) < MIN_CITATIONS {
            continue;
        }
        let usage = usage_from_qualifier(rest);
        let role = [role_from_qualifier(rest), sense_from_qualifier(rest)]
            .into_iter()
            .filter(|part| !part.is_empty())
            .collect::<Vec<_>>()
            .join(", ");
        let Some(previous) = found.iter_mut().find(|item| item.case == governed) else {
            found.push(Found { case: governed, usage, roles: if role.is_empty() { vec![] } else { vec![role] } });
            continue;
        };
        if usage_rank(usage) < usage_rank(previous.usage) {
            previous.usage = usage;
        }
        if !role.is_empty() && !previous.roles.contains(&role) {
            previous.roles.push(role);
        }
    }
    if found.is_empty() {
        return None;
    }

    // Stable sort, so equal usage keeps first-seen order.
    found.sort_by_key(|item| usage_rank(item.usage));
    let patterns = found
        .into_iter()
        .map(|item| GovernmentPattern { cases: vec![item.case], role: item.roles.join("; "), usage: item.usage })
        .collect();
    Some(VerbGovernment {
        source: GovernmentSource::LewisShort,
        patterns,
        examples: Vec::new(),
        note: Some(
            "Read automatically from the constructions Lewis & Short names for this verb. Each one may belong to only one meaning of the verb, so check the entry below for its examples and sense."
                .to_string(),
        ),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const CITES: &str = "Cic. Off. 1, 4, 11: alteri, id. Att. 12, 47, 1";

    // Checks curated case government: pareo takes the dative with a marked example, impero's note follows the letterform, minor1 has its example, sto is intransitive (no pattern, a note), and succenseo has no curated entry.
    // These notes teach which case a verb takes, and the port must give the same data as the TypeScript version.
    #[test]
    fn curated_examples_and_notes() {
        let pareo = curated_verb_government("pareo", Letterform::I).unwrap();
        assert_eq!(pareo.patterns[0].cases, vec![GovernedCase::Dative]);
        assert_eq!(pareo.examples[0].latin, "Milites duci parent.");
        assert_eq!(pareo.examples[0].segments[1].case, Some(GovernedCase::Dative));
        let impero = curated_verb_government("impero", Letterform::I).unwrap();
        assert!(impero.note.unwrap().contains("Compare iubeo,"));
        let impero = curated_verb_government("impero", Letterform::J).unwrap();
        assert!(impero.note.unwrap().contains("Compare jubeo, ") && impero.examples.len() == 2);
        assert_eq!(curated_verb_government("minor1", Letterform::I).unwrap().examples.len(), 1);
        let sto = curated_verb_government("sto", Letterform::I).unwrap();
        assert!(sto.patterns.is_empty() && sto.examples.is_empty());
        assert!(sto.note.unwrap().starts_with("Takes no direct object."));
        assert!(curated_verb_government("succenseo", Letterform::I).is_none());
    }

    // Checks that Lewis & Short construction headings are read into cases with frequency labels, most frequent first.
    // Showing the rare construction first would mislead learners.
    #[test]
    fn cases_and_frequency_labels_most_frequent_first() {
        let a = format!("With acc. (rare; mostly with neutr. pronn.): {CITES}");
        let b = format!("With dat. (so most freq. in prose and poetry): {CITES}");
        let government = lewis_short_verb_government([Some(a.as_str()), Some(b.as_str())]).unwrap();
        let got: Vec<_> = government.patterns.iter().map(|p| (p.cases[0], p.usage)).collect();
        assert_eq!(
            got,
            vec![
                (GovernedCase::Dative, Some(GovernmentUsage::Common)),
                (GovernedCase::Accusative, Some(GovernmentUsage::Rare))
            ]
        );
    }

    // Checks that the person role and the sense given in a heading are kept.
    // These explain when a verb takes each case.
    #[test]
    fn person_role_and_sense() {
        let a = format!("With dat. of pers.: {CITES}");
        let b = format!("With abl., to stand out with, be full of: {CITES}");
        let government = lewis_short_verb_government([Some(a.as_str()), Some(b.as_str())]).unwrap();
        assert_eq!(government.patterns[0].role, "of the person");
        assert_eq!(government.patterns[1].role, "in the sense “to stand out with, be full of”");
    }

    // Checks that single citations, infinitive clauses, bare place ablatives and headings with no case are skipped.
    // These are not real government patterns and would add wrong advice.
    #[test]
    fn skips_single_citations_clauses_and_place_ablatives() {
        assert!(lewis_short_verb_government([Some("With gen.: lugere formae,Sil. 3, 424.")]).is_none());
        let inf = format!("With acc. and inf.: {CITES}");
        assert!(lewis_short_verb_government([Some(inf.as_str())]).is_none());
        let alone = format!("With abl. alone: Thebis, {CITES}");
        assert!(lewis_short_verb_government([Some(alone.as_str())]).is_none());
        let harm = format!("To do harm: {CITES}");
        assert!(lewis_short_verb_government([Some(harm.as_str()), None]).is_none());
    }
}
