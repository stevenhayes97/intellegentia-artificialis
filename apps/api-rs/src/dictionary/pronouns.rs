//! Port of `pronouns.ts`: written-out tables for pronouns, pronominal adjectives and the
//! declinable numerals, named by entry key and shipped without macron marking.

use std::sync::LazyLock;

use unicode_normalization::UnicodeNormalization;

use super::latin::fold_latin;
use super::paradigm::{CASES, GENDER_COLUMNS, ParadigmTable, row};
use crate::js;
use crate::regex_js;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PronounPart {
    Pronoun,
    Numeral,
}

impl PronounPart {
    pub fn label(self) -> &'static str {
        match self {
            PronounPart::Pronoun => "pronoun",
            PronounPart::Numeral => "numeral",
        }
    }
}

pub struct PronounParadigm {
    pub part_of_speech: PronounPart,
    pub table: ParadigmTable,
}

const NONE: &str = "-";

type Six = Vec<String>;

fn six(forms: [&str; 6]) -> Six {
    forms.iter().map(|f| f.to_string()).collect()
}

fn table(columns: &[&str], cells: &[Six], note: Option<&str>) -> ParadigmTable {
    let rows = CASES
        .iter()
        .enumerate()
        .map(|(index, label)| row(label, cells.iter().map(|c| c.get(index).cloned().unwrap_or_else(|| NONE.to_string())).collect()))
        .collect();
    ParadigmTable::declension(columns, rows, note.filter(|n| !n.is_empty()).map(str::to_string))
}

/// Three genders, singular and plural. Each argument lists Nominative … Vocative.
fn three_genders(columns: [Six; 6], note: &str) -> ParadigmTable {
    table(&GENDER_COLUMNS, &columns, Some(note))
}

const PERSONAL_NOTE: &str = "The genitive of the personal pronouns is not possessive: meī, tuī, nostrī, vestrī are objective (memor tuī, “mindful of you”); nostrum and vestrum are partitive (ūnus nostrum). The possessive adjectives are meus, tuus, noster, vester.";

fn ego_nos() -> ParadigmTable {
    table(
        &["Case", "Singular", "Plural"],
        &[six(["ego", "meī", "mihi", "mē", "mē", NONE]), six(["nōs", "nostrī, nostrum", "nōbīs", "nōs", "nōbīs", NONE])],
        Some(PERSONAL_NOTE),
    )
}

fn tu_vos() -> ParadigmTable {
    table(
        &["Case", "Singular", "Plural"],
        &[six(["tū", "tuī", "tibi", "tē", "tē", "tū"]), six(["vōs", "vestrī, vestrum", "vōbīs", "vōs", "vōbīs", "vōs"])],
        Some(PERSONAL_NOTE),
    )
}

fn sui() -> ParadigmTable {
    table(
        &["Case", "Singular and plural"],
        &[six([NONE, "suī", "sibi", "sē, sēsē", "sē, sēsē", NONE])],
        Some("The reflexive pronoun refers back to the subject and has no nominative; it is the same in the singular and plural and in every gender (sē amat, “he loves himself”; sē amant, “they love themselves”)."),
    )
}

fn is() -> ParadigmTable {
    three_genders(
        [
            six(["is", "eius", "eī", "eum", "eō", NONE]),
            six(["ea", "eius", "eī", "eam", "eā", NONE]),
            six(["id", "eius", "eī", "id", "eō", NONE]),
            six(["eī, iī", "eōrum", "eīs, iīs", "eōs", "eīs, iīs", NONE]),
            six(["eae", "eārum", "eīs, iīs", "eās", "eīs, iīs", NONE]),
            six(["ea", "eōrum", "eīs, iīs", "ea", "eīs, iīs", NONE]),
        ],
        "Is is the weak demonstrative and the third-person pronoun (“he, she, it; that”). Pronouns have no vocative.",
    )
}

fn idem() -> ParadigmTable {
    three_genders(
        [
            six(["īdem", "eiusdem", "eīdem", "eundem", "eōdem", NONE]),
            six(["eadem", "eiusdem", "eīdem", "eandem", "eādem", NONE]),
            six(["idem", "eiusdem", "eīdem", "idem", "eōdem", NONE]),
            six(["eīdem, īdem", "eōrundem", "eīsdem, īsdem", "eōsdem", "eīsdem, īsdem", NONE]),
            six(["eaedem", "eārundem", "eīsdem, īsdem", "eāsdem", "eīsdem, īsdem", NONE]),
            six(["eadem", "eōrundem", "eīsdem, īsdem", "eadem", "eīsdem, īsdem", NONE]),
        ],
        "Idem is is + the suffix -dem; m before d becomes n (eundem, eōrundem). Pronouns have no vocative.",
    )
}

fn hic() -> ParadigmTable {
    three_genders(
        [
            six(["hic", "huius", "huic", "hunc", "hōc", NONE]),
            six(["haec", "huius", "huic", "hanc", "hāc", NONE]),
            six(["hoc", "huius", "huic", "hoc", "hōc", NONE]),
            six(["hī", "hōrum", "hīs", "hōs", "hīs", NONE]),
            six(["hae", "hārum", "hīs", "hās", "hīs", NONE]),
            six(["haec", "hōrum", "hīs", "haec", "hīs", NONE]),
        ],
        "Hic points to what is near the speaker (“this”). Pronouns have no vocative.",
    )
}

fn with_stem(stem: &str, suffixes: [&str; 6]) -> Six {
    suffixes.iter().map(|s| if *s == NONE { NONE.to_string() } else { format!("{stem}{s}") }).collect()
}

/// ille, iste: -ius in the genitive and -ī in the dative of every gender.
fn ille_like(stem: &str, neuter_nominative: &str, note: &str) -> ParadigmTable {
    three_genders(
        [
            with_stem(stem, ["e", "īus", "ī", "um", "ō", NONE]),
            with_stem(stem, ["a", "īus", "ī", "am", "ā", NONE]),
            vec![
                neuter_nominative.to_string(),
                format!("{stem}īus"),
                format!("{stem}ī"),
                neuter_nominative.to_string(),
                format!("{stem}ō"),
                NONE.to_string(),
            ],
            with_stem(stem, ["ī", "ōrum", "īs", "ōs", "īs", NONE]),
            with_stem(stem, ["ae", "ārum", "īs", "ās", "īs", NONE]),
            with_stem(stem, ["a", "ōrum", "īs", "a", "īs", NONE]),
        ],
        note,
    )
}

fn ipse() -> ParadigmTable {
    ille_like("ips", "ipsum", "Ipse intensifies a noun or pronoun (“himself, itself”). It declines like ille except that the neuter nominative and accusative is ipsum. Pronouns have no vocative.")
}

fn ille() -> ParadigmTable {
    ille_like("ill", "illud", "Ille points to what is distant (“that”). The genitive in -īus and the dative in -ī are the same in every gender. Pronouns have no vocative.")
}

fn iste() -> ParadigmTable {
    ille_like("ist", "istud", "Iste points to what is near the person addressed, often with contempt (“that of yours”). Pronouns have no vocative.")
}

const RELATIVE: [[&str; 6]; 6] = [
    ["quī", "cuius", "cui", "quem", "quō", NONE],
    ["quae", "cuius", "cui", "quam", "quā", NONE],
    ["quod", "cuius", "cui", "quod", "quō", NONE],
    ["quī", "quōrum", "quibus", "quōs", "quibus", NONE],
    ["quae", "quārum", "quibus", "quās", "quibus", NONE],
    ["quae", "quōrum", "quibus", "quae", "quibus", NONE],
];

#[derive(Default)]
struct CompoundOptions<'a> {
    /// Put in front of every form (ali-).
    prefix: &'a str,
    /// Put after every form (-que, -libet).
    suffix: &'a str,
    masculine_nominative: Option<&'a str>,
    neuter_nominative: Option<&'a str>,
    feminine_nominative: Option<&'a str>,
    neuter_plural_nominative: Option<&'a str>,
}

fn relative_compound(options: CompoundOptions, note: &str) -> ParadigmTable {
    let join = |column: &[&str; 6]| -> Six {
        column
            .iter()
            .map(|f| if *f == NONE { NONE.to_string() } else { format!("{}{f}{}", options.prefix, options.suffix) })
            .collect()
    };
    let [m_sg, f_sg, n_sg, m_pl, f_pl, n_pl] = RELATIVE.each_ref().map(join);
    let (mut m_sg, mut f_sg, mut n_sg, mut n_pl) = (m_sg, f_sg, n_sg, n_pl);
    if let Some(value) = options.masculine_nominative.filter(|v| !v.is_empty()) {
        m_sg[0] = value.to_string();
    }
    if let Some(value) = options.feminine_nominative.filter(|v| !v.is_empty()) {
        f_sg[0] = value.to_string();
    }
    if let Some(value) = options.neuter_nominative.filter(|v| !v.is_empty()) {
        n_sg[0] = value.to_string();
        n_sg[3] = value.to_string();
    }
    if let Some(value) = options.neuter_plural_nominative.filter(|v| !v.is_empty()) {
        n_pl[0] = value.to_string();
        n_pl[3] = value.to_string();
    }
    three_genders([m_sg, f_sg, n_sg, m_pl, f_pl, n_pl], note)
}

fn qui() -> ParadigmTable {
    relative_compound(CompoundOptions::default(), "The relative pronoun agrees with its antecedent in gender and number and takes its case from its own clause. Pronouns have no vocative.")
}

fn quis() -> ParadigmTable {
    relative_compound(
        CompoundOptions {
            masculine_nominative: Some("quis"),
            feminine_nominative: Some("quis, quae"),
            neuter_nominative: Some("quid"),
            ..Default::default()
        },
        "The interrogative pronoun (“who? what?”): quis for a man or a woman, quid for a thing; in the plural it is the same as the relative. As an adjective (“which?”) it is quī, quae, quod.",
    )
}

fn aliquis() -> ParadigmTable {
    relative_compound(
        CompoundOptions {
            prefix: "ali",
            masculine_nominative: Some("aliquis"),
            feminine_nominative: Some("aliqua"),
            neuter_nominative: Some("aliquid"),
            neuter_plural_nominative: Some("aliqua"),
            ..Default::default()
        },
        "The indefinite pronoun (“someone, something”): ali- + the forms of quis, with qua for the feminine and neuter plural. As an adjective (“some”) the nominative is aliquī, aliqua, aliquod.",
    )
}

fn aliqui() -> ParadigmTable {
    relative_compound(
        CompoundOptions {
            prefix: "ali",
            masculine_nominative: Some("aliquī"),
            feminine_nominative: Some("aliqua"),
            neuter_nominative: Some("aliquod"),
            neuter_plural_nominative: Some("aliqua"),
            ..Default::default()
        },
        "The adjective “some”: ali- + the forms of quī, with aliqua in the feminine singular and neuter plural.",
    )
}

fn quisque() -> ParadigmTable {
    relative_compound(
        CompoundOptions {
            suffix: "que",
            masculine_nominative: Some("quisque"),
            neuter_nominative: Some("quodque, quidque"),
            ..Default::default()
        },
        "Quisque, “each, every”: the relative forms + -que. The neuter nominative and accusative is quodque as an adjective and quidque as a pronoun.",
    )
}

fn suffixed_qui(suffix: &str, masculine_nominative: &str, neuter: &str, note: &str) -> ParadigmTable {
    relative_compound(
        CompoundOptions {
            suffix,
            masculine_nominative: Some(masculine_nominative),
            neuter_nominative: Some(neuter),
            ..Default::default()
        },
        note,
    )
}

fn quidam() -> ParadigmTable {
    three_genders(
        [
            six(["quīdam", "cuiusdam", "cuidam", "quendam", "quōdam", NONE]),
            six(["quaedam", "cuiusdam", "cuidam", "quandam", "quādam", NONE]),
            six(["quoddam, quiddam", "cuiusdam", "cuidam", "quoddam, quiddam", "quōdam", NONE]),
            six(["quīdam", "quōrundam", "quibusdam", "quōsdam", "quibusdam", NONE]),
            six(["quaedam", "quārundam", "quibusdam", "quāsdam", "quibusdam", NONE]),
            six(["quaedam", "quōrundam", "quibusdam", "quaedam", "quibusdam", NONE]),
        ],
        "Quidam, “a certain”: the relative forms + -dam, with m before d becoming n (quendam, quōrundam). The neuter is quoddam as an adjective and quiddam as a pronoun.",
    )
}

fn nemo() -> ParadigmTable {
    table(
        &["Case", "Singular"],
        &[six(["nēmō", "nullīus", "nēminī", "nēminem", "nullō", NONE])],
        Some("Nemo has no plural. Its genitive and ablative are borrowed from nullus (nullīus, nullō; also nēminis, nēmine in early Latin and later)."),
    )
}

/// -īus in the genitive and -ī in the dative of every gender: alius, uter.
fn pronominal_adjective(masculine: Six, feminine: Six, neuter: Six, stem: &str, note: &str) -> ParadigmTable {
    three_genders(
        [
            masculine,
            feminine,
            neuter,
            with_stem(stem, ["ī", "ōrum", "īs", "ōs", "īs", NONE]),
            with_stem(stem, ["ae", "ārum", "īs", "ās", "īs", NONE]),
            with_stem(stem, ["a", "ōrum", "īs", "a", "īs", NONE]),
        ],
        note,
    )
}

fn alius() -> ParadigmTable {
    pronominal_adjective(
        six(["alius", "alīus", "aliī", "alium", "aliō", NONE]),
        six(["alia", "alīus", "aliī", "aliam", "aliā", NONE]),
        six(["aliud", "alīus", "aliī", "aliud", "aliō", NONE]),
        "ali",
        "Alius, “another, other”: the neuter nominative and accusative is aliud, and the genitive is alīus (alterīus is used instead for “of the other”). Pronouns have no vocative.",
    )
}

fn uter() -> ParadigmTable {
    pronominal_adjective(
        six(["uter", "utrīus", "utrī", "utrum", "utrō", NONE]),
        six(["utra", "utrīus", "utrī", "utram", "utrā", NONE]),
        six(["utrum", "utrīus", "utrī", "utrum", "utrō", NONE]),
        "utr",
        "Uter, “which of two?”, takes -īus in the genitive and -ī in the dative of every gender, like ūnus and alter.",
    )
}

fn uterque() -> ParadigmTable {
    pronominal_adjective(
        six(["uterque", "utrīusque", "utrīque", "utrumque", "utrōque", NONE]),
        six(["utraque", "utrīusque", "utrīque", "utramque", "utrāque", NONE]),
        six(["utrumque", "utrīusque", "utrīque", "utrumque", "utrōque", NONE]),
        "utr",
        "Uterque, “each of two, both”: uter + -que, with -īusque in the genitive. In the plural (utrīque, “both sides”) it is used of two groups.",
    )
}

const NUMERAL_NOTE: &str = "Only the numbers ūnus, duo, trēs and the hundreds (ducentī … nōngentī) are declined; quattuor to centum do not change.";

fn duo() -> ParadigmTable {
    table(
        &["Case", "Masculine", "Feminine", "Neuter"],
        &[
            six(["duo", "duōrum", "duōbus", "duōs, duo", "duōbus", "duo"]),
            six(["duae", "duārum", "duābus", "duās", "duābus", "duae"]),
            six(["duo", "duōrum", "duōbus", "duo", "duōbus", "duo"]),
        ],
        Some(&format!("Duo has only a plural. {NUMERAL_NOTE}")),
    )
}

fn tres() -> ParadigmTable {
    table(
        &["Case", "Masc. and fem.", "Neuter"],
        &[
            six(["trēs", "trium", "tribus", "trēs", "tribus", "trēs"]),
            six(["tria", "trium", "tribus", "tria", "tribus", "tria"]),
        ],
        Some(&format!("Trēs has one form for the masculine and the feminine and one for the neuter. {NUMERAL_NOTE}")),
    )
}

fn ambo() -> ParadigmTable {
    table(
        &["Case", "Masculine", "Feminine", "Neuter"],
        &[
            six(["ambō", "ambōrum", "ambōbus", "ambōs, ambō", "ambōbus", "ambō"]),
            six(["ambae", "ambārum", "ambābus", "ambās", "ambābus", "ambae"]),
            six(["ambō", "ambōrum", "ambōbus", "ambō", "ambōbus", "ambō"]),
        ],
        Some("Ambō, “both”, declines like duo."),
    )
}

fn mille() -> ParadigmTable {
    table(
        &["Case", "Singular", "Plural"],
        &[
            six(["mille", "mille", "mille", "mille", "mille", "mille"]),
            six(["mīlia", "mīlium", "mīlibus", "mīlia", "mīlibus", "mīlia"]),
        ],
        Some("In the singular mille is an indeclinable adjective (mille hominēs, “a thousand men”). In the plural mīlia is a neuter noun followed by a genitive (duo mīlia hominum, “two thousand men”)."),
    )
}

/// Plural-only adjectives in -ī, -ae, -a: the distributive numerals (bīnī, ae, a) and the like.
fn plural_only_adjective(headword: &str, key: &str, genitive: Option<&str>, has_header_ending: bool) -> Option<ParadigmTable> {
    let folded_key = fold_latin(key);
    let lemma = folded_key.trim_end_matches(|c: char| c.is_ascii_digit());
    let word = headword.replace('-', "");
    let word = js::trim(&word);
    if fold_latin(word) != lemma || !lemma.ends_with('i') || js::len(lemma) < 4 {
        return None;
    }
    if !has_header_ending && fold_latin(genitive.unwrap_or("")).chars().filter(|c| !js::is_space(*c)).collect::<String>() != "ae,a" {
        return None;
    }
    let unmarked: String = word.nfd().filter(|&c| c != '\u{0306}').nfc().collect();
    let stem = js::slice_to(&unmarked, -1);
    let forms = |suffixes: [&str; 6]| -> Six { suffixes.iter().map(|s| format!("{stem}{s}")).collect() };
    let note = if lemma.ends_with("genti") || lemma.ends_with("centi") {
        "The hundreds (ducentī … nōngentī) are plural adjectives declined like bonus: ducentī mīlitēs, “two hundred soldiers”."
    } else if lemma.ends_with("ni") {
        "Used only in the plural, to say “so many each” (bīnī, “two each, two at a time”); with nouns that are plural in form they also count (bīna castra, “two camps”)."
    } else {
        "Used only in the plural and declined like bonus."
    };
    Some(table(
        &["Case", "M. pl.", "F. pl.", "N. pl."],
        &[
            forms(["ī", "ōrum", "īs", "ōs", "īs", "ī"]),
            forms(["ae", "ārum", "īs", "ās", "īs", "ae"]),
            forms(["a", "ōrum", "īs", "a", "īs", "a"]),
        ],
        Some(note),
    ))
}

fn by_key(key: &str) -> Option<(PronounPart, ParadigmTable)> {
    use PronounPart::*;
    Some(match key {
        "ego" | "nos" => (Pronoun, ego_nos()),
        "tu" | "vos" => (Pronoun, tu_vos()),
        "sui" | "se1" => (Pronoun, sui()),
        "is" => (Pronoun, is()),
        "idem" => (Pronoun, idem()),
        "hic1" => (Pronoun, hic()),
        "ille" => (Pronoun, ille()),
        "iste" => (Pronoun, iste()),
        "ipse" => (Pronoun, ipse()),
        "qui1" => (Pronoun, qui()),
        "quis1" => (Pronoun, quis()),
        "aliquis" => (Pronoun, aliquis()),
        "aliqui" => (Pronoun, aliqui()),
        "quidam" => (Pronoun, quidam()),
        "quisque" => (Pronoun, quisque()),
        "quilibet" => (Pronoun, suffixed_qui("libet", "quilibet", "quodlibet, quidlibet", "Quilibet, “any you please”: the relative forms + -libet. The neuter is quodlibet as an adjective and quidlibet as a pronoun.")),
        "quivis" => (Pronoun, suffixed_qui("vīs", "quīvīs", "quodvīs, quidvīs", "Quivis, “any you wish”: the relative forms + -vīs. The neuter is quodvīs as an adjective and quidvīs as a pronoun.")),
        "quicumque" => (Pronoun, suffixed_qui("cumque", "quīcumque", "quodcumque", "Quicumque, “whoever”: the relative forms + -cumque (also written -cunque).")),
        "quinam" => (Pronoun, suffixed_qui("nam", "quīnam", "quodnam", "Quinam, “which, pray?”: the relative forms + -nam, an emphatic interrogative adjective.")),
        "quisnam" => (Pronoun, suffixed_qui("nam", "quisnam", "quidnam", "Quisnam, “who, pray?”: the relative forms + -nam, an emphatic interrogative pronoun.")),
        "quispiam" => (Pronoun, suffixed_qui("piam", "quispiam", "quodpiam, quidpiam", "Quispiam, “someone”: the relative forms + -piam. The neuter is quodpiam as an adjective and quidpiam as a pronoun.")),
        "nemo" => (Pronoun, nemo()),
        "alius2" => (Pronoun, alius()),
        "uter3" => (Pronoun, uter()),
        "uterque" => (Pronoun, uterque()),
        "duo" => (Numeral, duo()),
        "tres" => (Numeral, tres()),
        "ambo" => (Numeral, ambo()),
        "mille" => (Numeral, mille()),
        _ => return None,
    })
}

static PLURAL_HEADER: LazyLock<fancy_regex::Regex> =
    LazyLock::new(|| regex_js::compile(r"^\s*([^\s,(]+)\s*,\s*ae\s*,\s*a(?=[\s,.;(]|$)"));

/// Paradigm of a pronoun, pronominal adjective or declinable numeral, or None for any other entry.
pub fn pronoun_paradigm(
    key: &str,
    orthography: Option<&str>,
    genitive: Option<&str>,
    main_notes: Option<&str>,
) -> Option<PronounParadigm> {
    if let Some((part_of_speech, table)) = by_key(key) {
        return Some(PronounParadigm { part_of_speech, table });
    }

    // "bīni, ae, a (in sing. only …)" with no title fields, or a headword with genitive "ae, a".
    let header = regex_js::exec(&PLURAL_HEADER, main_notes.unwrap_or(""));
    let ortho = orthography.map(js::trim).unwrap_or("");
    let headword = if !ortho.is_empty() { ortho.to_string() } else { header.as_ref().map(|h| h.group(1).to_string()).unwrap_or_default() };
    if headword.is_empty() {
        return None;
    }
    let built = plural_only_adjective(&headword, key, genitive, header.is_some())?;
    Some(PronounParadigm { part_of_speech: PronounPart::Numeral, table: built })
}
