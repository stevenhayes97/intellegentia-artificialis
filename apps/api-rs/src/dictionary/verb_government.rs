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
            Some("The thing liked is the subject and the person who likes it goes in the dative. Impersonal placet means “it is decided.”".to_string()),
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
                (&[Dative], "the person or cause favoured", Some(("Populus [dat:Caesari] favet.", "The people favour Caesar."))),
            ],
            Some(dative_note("favour")),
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
        note: Some("From the constructions Lewis & Short lists for this verb; see the entry below for examples.".to_string()),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const CITES: &str = "Cic. Off. 1, 4, 11: alteri, id. Att. 12, 47, 1";

    // Checks curated case government: pareo takes the dative with a marked example, impero's note follows the letterform, minor1 has its example, and amo has no curated entry.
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
        assert!(curated_verb_government("amo", Letterform::I).is_none());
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
