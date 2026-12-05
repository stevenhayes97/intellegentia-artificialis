//! Port of `irregular-verbs.ts`: hand-written tables for sum, eo, fero, volo, nolo, malo, fio
//! and their compounds. Every form carries its vowel marks, so these skip macron marking.

use super::latin::lemma_from_key;
use super::paradigm::{
    Form, Group, ImperativeTable, ParadigmTable, TableKind, form, imperative_table, person_rows,
};
use crate::js;

pub struct IrregularVerb {
    /// Principal parts as printed above the table, e.g. "ferō, ferre, tulī, lātum".
    pub principal: String,
    pub table: ParadigmTable,
}

type Forms = Vec<String>;

struct Block {
    group: &'static str,
    tenses: &'static [&'static str],
    columns: Vec<Option<Forms>>,
}

const INDICATIVE: [&str; 6] = ["Present", "Imperfect", "Future", "Perfect", "Pluperfect", "Future perfect"];
const SUBJUNCTIVE: [&str; 4] = ["Present", "Imperfect", "Perfect", "Pluperfect"];

/// Imperfect-indicative endings after the tense stem (volēb-, nōlēb-, mālēb-).
const ACTIVE_A: [&str; 6] = ["am", "ās", "at", "āmus", "ātis", "ant"];
const FACTUS: [&str; 6] = ["us", "us", "us", "ī", "ī", "ī"];

/// Perfect-system endings after the perfect stem (tul-, fu-, volu-).
const PERFECT: [&str; 6] = ["ī", "istī", "it", "imus", "istis", "ērunt"];
const PLUPERFECT: [&str; 6] = ["eram", "erās", "erat", "erāmus", "erātis", "erant"];
const FUTURE_PERFECT: [&str; 6] = ["erō", "eris", "erit", "erimus", "eritis", "erint"];
const PERFECT_SUBJUNCTIVE: [&str; 6] = ["erim", "erīs", "erit", "erīmus", "erītis", "erint"];
const PLUPERFECT_SUBJUNCTIVE: [&str; 6] = ["issem", "issēs", "isset", "issēmus", "issētis", "issent"];

const SUM_PRESENT: [&str; 6] = ["sum", "es", "est", "sumus", "estis", "sunt"];
const SUM_IMPERFECT: [&str; 6] = ["eram", "erās", "erat", "erāmus", "erātis", "erant"];
const SUM_FUTURE: [&str; 6] = ["erō", "eris", "erit", "erimus", "eritis", "erunt"];
const SUM_SUBJUNCTIVE: [&str; 6] = ["sim", "sīs", "sit", "sīmus", "sītis", "sint"];
const SUM_IMPERFECT_SUBJUNCTIVE: [&str; 6] = ["essem", "essēs", "esset", "essēmus", "essētis", "essent"];

fn append(stem: &str, suffixes: &[&str]) -> Forms {
    suffixes.iter().map(|suffix| format!("{stem}{suffix}")).collect()
}

fn owned(forms: &[&str]) -> Forms {
    forms.iter().map(|f| f.to_string()).collect()
}

/// "lātus sum, lātus es, …" built on a perfect participle stem ("lāt").
fn periphrastic(participle: &str, auxiliary: &[&str]) -> Forms {
    auxiliary.iter().enumerate().map(|(index, form)| format!("{participle}{} {form}", FACTUS[index])).collect()
}

fn build(blocks: Vec<Block>, forms: Vec<Form>, note: Option<&str>, imperative: Option<ImperativeTable>) -> ParadigmTable {
    let mut columns = vec!["Person".to_string()];
    let mut groups = Vec::new();
    let mut filled = Vec::new();
    for block in blocks {
        let mut span = 0;
        for (index, cells) in block.columns.into_iter().enumerate() {
            let Some(cells) = cells else { continue };
            columns.push(block.tenses.get(index).copied().unwrap_or("").to_string());
            filled.push(cells);
            span += 1;
        }
        if span > 0 {
            groups.push(Group { label: block.group.to_string(), span });
        }
    }
    ParadigmTable {
        kind: TableKind::Conjugation,
        columns,
        rows: person_rows(&filled),
        groups: Some(groups),
        imperative,
        forms: Some(forms),
        note: note.filter(|n| !n.is_empty()).map(str::to_string),
    }
}

fn active(indicative: Vec<Option<Forms>>, subjunctive: Vec<Option<Forms>>) -> Vec<Block> {
    vec![
        Block { group: "Indicative active", tenses: &INDICATIVE, columns: indicative },
        Block { group: "Subjunctive active", tenses: &SUBJUNCTIVE, columns: subjunctive },
    ]
}

struct PerfectSystem {
    perfect: Forms,
    pluperfect: Forms,
    future_perfect: Forms,
    perfect_subjunctive: Forms,
    pluperfect_subjunctive: Forms,
}

fn perfect_system(stem: &str) -> PerfectSystem {
    PerfectSystem {
        perfect: append(stem, &PERFECT),
        pluperfect: append(stem, &PLUPERFECT),
        future_perfect: append(stem, &FUTURE_PERFECT),
        perfect_subjunctive: append(stem, &PERFECT_SUBJUNCTIVE),
        pluperfect_subjunctive: append(stem, &PLUPERFECT_SUBJUNCTIVE),
    }
}

// ---------------------------------------------------------------------------
// sum, possum and the compounds of sum

struct SumSpec<'a> {
    /// Before the forms that start with s (sum, sim).
    before_s: &'a str,
    /// Before the forms that start with e (es, eram, essem, esse): prōd-, pot-.
    before_e: &'a str,
    /// Perfect stem: fu-, āfu-, potu-.
    perfect: &'a str,
    imperative: bool,
    /// Present participle, nominative and genitive, when the verb has one (absēns, absentis).
    present_participle: Option<String>,
    future_participle: bool,
    /// possum: pot- + esse- loses a letter (posse, possem) instead of giving potesse.
    assimilates_ess: bool,
    note: Option<&'a str>,
}

fn sum_table(spec: &SumSpec) -> ParadigmTable {
    let s = |form: &str| format!("{}{form}", spec.before_s);
    let e = |form: &str| format!("{}{form}", spec.before_e);
    let present: Forms = SUM_PRESENT.iter().map(|form| if form.starts_with('s') { s(form) } else { e(form) }).collect();
    let ess = |form: &str| if spec.assimilates_ess { s(&js::slice_from(form, 2)) } else { e(form) };
    let subjunctive: Forms = SUM_SUBJUNCTIVE.iter().map(|f| s(f)).collect();
    let perfect = perfect_system(spec.perfect);

    let mut forms = vec![form("Present infinitive", ess("esse")), form("Perfect infinitive", format!("{}isse", spec.perfect))];
    if spec.future_participle {
        let value = if spec.before_s.is_empty() { "futūrus esse, fore".to_string() } else { format!("{}tūrus esse", spec.perfect) };
        forms.push(form("Future infinitive", value));
    }
    if let Some(participle) = &spec.present_participle {
        forms.push(form("Present participle", participle.clone()));
    }
    if spec.future_participle {
        let value =
            if spec.before_s.is_empty() { "futūrus, -a, -um".to_string() } else { format!("{}tūrus, -a, -um", spec.perfect) };
        forms.push(form("Future participle", value));
    }

    build(
        active(
            vec![
                Some(present),
                Some(SUM_IMPERFECT.iter().map(|f| e(f)).collect()),
                Some(SUM_FUTURE.iter().map(|f| e(f)).collect()),
                Some(perfect.perfect),
                Some(perfect.pluperfect),
                Some(perfect.future_perfect),
            ],
            vec![
                Some(subjunctive),
                Some(SUM_IMPERFECT_SUBJUNCTIVE.iter().map(|f| ess(f)).collect()),
                Some(perfect.perfect_subjunctive),
                Some(perfect.pluperfect_subjunctive),
            ],
        ),
        forms,
        spec.note,
        spec.imperative.then(|| imperative_table(e("es"), e("este"))),
    )
}

/// Compounds written prefix + sum: (prefix, before e, perfect, present participle).
fn sum_compound_spec(key: &str) -> Option<(&'static str, &'static str, &'static str, Option<[&'static str; 2]>)> {
    Some(match key {
        "absum" => ("ab", "ab", "āfu", Some(["absēns", "absentis"])),
        "adsum" => ("ad", "ad", "adfu", None),
        "desum" => ("dē", "dē", "dēfu", None),
        "insum" => ("in", "in", "infu", None),
        "intersum" => ("inter", "inter", "interfu", None),
        "obsum" => ("ob", "ob", "obfu", None),
        "praesum" => ("prae", "prae", "praefu", Some(["praesēns", "praesentis"])),
        "prosum1" => ("prō", "prōd", "prōfu", None),
        "subsum" => ("sub", "sub", "subfu", None),
        "supersum" => ("super", "super", "superfu", None),
        _ => return None,
    })
}

fn sum_compound(key: &str) -> Option<IrregularVerb> {
    let (prefix, before_e, perfect, participle) = sum_compound_spec(key)?;
    let lemma = format!("{prefix}sum");
    let principal = format!("{lemma}, {before_e}esse, {perfect}ī, {perfect}tūrus");
    Some(IrregularVerb {
        principal,
        table: sum_table(&SumSpec {
            before_s: prefix,
            before_e,
            perfect,
            imperative: true,
            present_participle: participle.map(|p| p.join(", ")),
            future_participle: true,
            assimilates_ess: false,
            note: None,
        }),
    })
}

fn possum() -> IrregularVerb {
    IrregularVerb {
        principal: "possum, posse, potuī".to_string(),
        table: sum_table(&SumSpec {
            before_s: "pos",
            before_e: "pot",
            perfect: "potu",
            imperative: false,
            present_participle: Some("potēns, potentis".to_string()),
            future_participle: false,
            assimilates_ess: true,
            note: Some("Possum is potis + sum: pot- before a vowel, pos- before s (possum, possunt, posse, possem)."),
        }),
    }
}

fn sum() -> IrregularVerb {
    IrregularVerb {
        principal: "sum, esse, fuī, futūrus".to_string(),
        table: sum_table(&SumSpec {
            before_s: "",
            before_e: "",
            perfect: "fu",
            imperative: true,
            present_participle: None,
            future_participle: true,
            assimilates_ess: false,
            note: None,
        }),
    }
}

// ---------------------------------------------------------------------------
// eo and its compounds

const EO_NOTE: &str = "Eo is intransitive, so its passive is impersonal: itur, “one goes”. Compounds that take a direct object (adeo, transeo, praetereo) also have a full passive.";
const EO_DEFECTIVE_NOTE: &str = "Queo and nequeo conjugate like eo but are defective: no imperative, no gerund, no supine, and the passive is rare (quītur, “it can be done”). They are used with an infinitive (nōn queō dīcere, “I cannot say”).";

fn eo_table(prefix: &str) -> ParadigmTable {
    let p = |form: &str| format!("{prefix}{form}");
    let stem = |suffixes: &[&str]| -> Forms { suffixes.iter().map(|s| p(s)).collect() };
    // queo and nequeo ("be able") conjugate like eo but lack the imperative, gerund and supine.
    let defective = prefix == "qu" || prefix == "nequ";
    let forms = if defective {
        vec![
            form("Present infinitive", p("īre")),
            form("Perfect infinitive", p("īsse")),
            form("Present participle", format!("{}, {}", p("iēns"), p("euntis"))),
        ]
    } else {
        vec![
            form("Present infinitive", p("īre")),
            form("Perfect infinitive", p("īsse")),
            form("Future infinitive", format!("{} esse", p("itūrus"))),
            form("Present participle", format!("{}, {}", p("iēns"), p("euntis"))),
            form("Future participle", format!("{}, -a, -um", p("itūrus"))),
            form("Gerund", p("eundī")),
            form("Supine", p("itum")),
        ]
    };
    build(
        active(
            vec![
                Some(stem(&["eō", "īs", "it", "īmus", "ītis", "eunt"])),
                Some(stem(&["ībam", "ībās", "ībat", "ībāmus", "ībātis", "ībant"])),
                Some(stem(&["ībō", "ībis", "ībit", "ībimus", "ībitis", "ībunt"])),
                // iī, īstī: the perfect contracts everywhere an s follows the i.
                Some(stem(&["iī", "īstī", "iit", "iimus", "īstis", "iērunt"])),
                Some(stem(&["ieram", "ierās", "ierat", "ierāmus", "ierātis", "ierant"])),
                Some(stem(&["ierō", "ieris", "ierit", "ierimus", "ieritis", "ierint"])),
            ],
            vec![
                Some(stem(&["eam", "eās", "eat", "eāmus", "eātis", "eant"])),
                Some(stem(&["īrem", "īrēs", "īret", "īrēmus", "īrētis", "īrent"])),
                Some(stem(&["ierim", "ierīs", "ierit", "ierīmus", "ierītis", "ierint"])),
                Some(stem(&["īssem", "īssēs", "īsset", "īssēmus", "īssētis", "īssent"])),
            ],
        ),
        forms,
        Some(if defective { EO_DEFECTIVE_NOTE } else { EO_NOTE }),
        (!defective).then(|| imperative_table(p("ī"), p("īte"))),
    )
}

/// Entry keys of eo and the compounds that conjugate like it, with the prefix before -eo.
fn eo_prefix(key: &str) -> Option<&'static str> {
    Some(match key {
        "eo1" => "",
        "abeo" => "ab",
        "adeo1" => "ad",
        "anteeo" => "ante",
        "circueo" => "circu",
        "circumeo" => "circum",
        "coeo" => "co",
        "contraeo" => "contra",
        "deeo" => "dē",
        "depereo" => "deper",
        "dispereo" => "disper",
        "exeo" => "ex",
        "ineo" => "in",
        "intereo" => "inter",
        "introeo" => "intro",
        "obeo" => "ob",
        "pereo" => "per",
        "perexeo" => "perex",
        "pertranseo" => "pertrans",
        "posteo" => "post",
        "praeeo" => "prae",
        "praetereo" => "praeter",
        "prodeo" => "prōd",
        "queo" => "qu",
        "nequeo" => "nequ",
        "retroeo" => "retro",
        "reveneo" => "reven",
        "subintroeo" => "subintro",
        "superexeo" => "superex",
        "supertranseo" => "supertrans",
        "transabeo" => "transab",
        "vaeneo" => "vaen",
        "compereo" => "comper",
        "redeo" => "red",
        "subeo" => "sub",
        "transeo" => "trans",
        "veneo" => "ven",
        _ => return None,
    })
}

fn eo_verb(key: &str) -> Option<IrregularVerb> {
    let prefix = eo_prefix(key)?;
    Some(IrregularVerb {
        principal: format!("{prefix}eō, {prefix}īre, {prefix}iī, {prefix}itum"),
        table: eo_table(prefix),
    })
}

// ---------------------------------------------------------------------------
// fero and its compounds

/// Prefix before fer-, perfect stem, and the stem of the supine (-lāt-) of each compound.
fn fero_compound(key: &str) -> Option<(&'static str, &'static str, &'static str)> {
    Some(match key {
        "fero" => ("", "tul", "lāt"),
        "affero" => ("af", "attul", "allāt"),
        "antefero" => ("ante", "antetul", "antelāt"),
        "aufero" => ("au", "abstul", "ablāt"),
        "circumfero" => ("circum", "circumtul", "circumlāt"),
        "confero" => ("con", "contul", "collāt"),
        "defero" => ("dē", "dētul", "dēlāt"),
        "differo" => ("dif", "distul", "dīlāt"),
        "effero1" => ("ef", "extul", "ēlāt"),
        "infero" => ("in", "intul", "illāt"),
        "introfero" => ("intro", "introtul", "introlāt"),
        "offero" => ("of", "obtul", "oblāt"),
        "perfero" => ("per", "pertul", "perlāt"),
        "praefero" => ("prae", "praetul", "praelāt"),
        "profero" => ("prō", "prōtul", "prōlāt"),
        "refero" => ("re", "rettul", "relāt"),
        "suffero" => ("suf", "sustul", "sublāt"),
        "transfero" => ("trans", "transtul", "trānslāt"),
        _ => return None,
    })
}

fn fero_verb(key: &str) -> Option<IrregularVerb> {
    let (prefix, perfect, supine) = fero_compound(key)?;
    let f = |suffixes: &[&str]| -> Forms { suffixes.iter().map(|s| format!("{prefix}{s}")).collect() };
    let perfect_forms = perfect_system(perfect);

    let table = build(
        vec![
            Block {
                group: "Indicative active",
                tenses: &INDICATIVE,
                columns: vec![
                    Some(f(&["ferō", "fers", "fert", "ferimus", "fertis", "ferunt"])),
                    Some(f(&["ferēbam", "ferēbās", "ferēbat", "ferēbāmus", "ferēbātis", "ferēbant"])),
                    Some(f(&["feram", "ferēs", "feret", "ferēmus", "ferētis", "ferent"])),
                    Some(perfect_forms.perfect),
                    Some(perfect_forms.pluperfect),
                    Some(perfect_forms.future_perfect),
                ],
            },
            Block {
                group: "Indicative passive",
                tenses: &INDICATIVE,
                columns: vec![
                    Some(f(&["feror", "ferris", "fertur", "ferimur", "feriminī", "feruntur"])),
                    Some(f(&["ferēbar", "ferēbāris", "ferēbātur", "ferēbāmur", "ferēbāminī", "ferēbantur"])),
                    Some(f(&["ferar", "ferēris", "ferētur", "ferēmur", "ferēminī", "ferentur"])),
                    Some(periphrastic(supine, &SUM_PRESENT)),
                    Some(periphrastic(supine, &SUM_IMPERFECT)),
                    Some(periphrastic(supine, &SUM_FUTURE)),
                ],
            },
            Block {
                group: "Subjunctive active",
                tenses: &SUBJUNCTIVE,
                columns: vec![
                    Some(f(&["feram", "ferās", "ferat", "ferāmus", "ferātis", "ferant"])),
                    Some(f(&["ferrem", "ferrēs", "ferret", "ferrēmus", "ferrētis", "ferrent"])),
                    Some(perfect_forms.perfect_subjunctive),
                    Some(perfect_forms.pluperfect_subjunctive),
                ],
            },
            Block {
                group: "Subjunctive passive",
                tenses: &SUBJUNCTIVE,
                columns: vec![
                    Some(f(&["ferar", "ferāris", "ferātur", "ferāmur", "ferāminī", "ferantur"])),
                    Some(f(&["ferrer", "ferrēris", "ferrētur", "ferrēmur", "ferrēminī", "ferrentur"])),
                    Some(periphrastic(supine, &SUM_SUBJUNCTIVE)),
                    Some(periphrastic(supine, &SUM_IMPERFECT_SUBJUNCTIVE)),
                ],
            },
        ],
        vec![
            form("Present infinitive", format!("{prefix}ferre")),
            form("Present passive infinitive", format!("{prefix}ferrī")),
            form("Perfect infinitive", format!("{perfect}isse")),
            form("Perfect passive infinitive", format!("{supine}us esse")),
            form("Future infinitive", format!("{supine}ūrus esse")),
            form("Present participle", format!("{prefix}ferēns, {prefix}ferentis")),
            form("Perfect passive participle", format!("{supine}us, -a, -um")),
            form("Future participle", format!("{supine}ūrus, -a, -um")),
            form("Gerund", format!("{prefix}ferendī")),
            form("Gerundive", format!("{prefix}ferendus, -a, -um")),
        ],
        None,
        Some(imperative_table(format!("{prefix}fer"), format!("{prefix}ferte"))),
    );
    Some(IrregularVerb { principal: format!("{prefix}ferō, {prefix}ferre, {perfect}ī, {supine}um"), table })
}

// ---------------------------------------------------------------------------
// volo, nolo, malo

struct ModalSpec {
    principal: &'static str,
    present: Forms,
    imperfect: Forms,
    future: Forms,
    perfect_stem: &'static str,
    subjunctive: Forms,
    imperfect_subjunctive: Forms,
    forms: Vec<Form>,
    /// Present imperative singular and plural; volo and malo have none.
    imperative: Option<[&'static str; 2]>,
    note: &'static str,
}

fn modal_verb(spec: ModalSpec) -> IrregularVerb {
    let perfect = perfect_system(spec.perfect_stem);
    IrregularVerb {
        principal: spec.principal.to_string(),
        table: build(
            active(
                vec![
                    Some(spec.present),
                    Some(spec.imperfect),
                    Some(spec.future),
                    Some(perfect.perfect),
                    Some(perfect.pluperfect),
                    Some(perfect.future_perfect),
                ],
                vec![
                    Some(spec.subjunctive),
                    Some(spec.imperfect_subjunctive),
                    Some(perfect.perfect_subjunctive),
                    Some(perfect.pluperfect_subjunctive),
                ],
            ),
            spec.forms,
            Some(spec.note),
            spec.imperative.map(|[singular, plural]| imperative_table(singular, plural)),
        ),
    }
}

fn volo() -> IrregularVerb {
    modal_verb(ModalSpec {
        principal: "volō, velle, voluī",
        present: owned(&["volō", "vīs", "vult", "volumus", "vultis", "volunt"]),
        imperfect: append("volēb", &ACTIVE_A),
        future: owned(&["volam", "volēs", "volet", "volēmus", "volētis", "volent"]),
        perfect_stem: "volu",
        subjunctive: owned(&["velim", "velīs", "velit", "velīmus", "velītis", "velint"]),
        imperfect_subjunctive: owned(&["vellem", "vellēs", "vellet", "vellēmus", "vellētis", "vellent"]),
        forms: vec![
            form("Present infinitive", "velle"),
            form("Perfect infinitive", "voluisse"),
            form("Present participle", "volēns, volentis"),
        ],
        imperative: None,
        note: "Volo has no imperative and no passive. Its present is irregular (vīs, vult, vultis); velim and vellem take the place of the regular subjunctive.",
    })
}

fn nolo() -> IrregularVerb {
    modal_verb(ModalSpec {
        principal: "nōlō, nolle, nōluī",
        present: owned(&["nōlō", "nōn vīs", "nōn vult", "nōlumus", "nōn vultis", "nōlunt"]),
        imperfect: append("nōlēb", &ACTIVE_A),
        future: owned(&["nōlam", "nōlēs", "nōlet", "nōlēmus", "nōlētis", "nōlent"]),
        perfect_stem: "nōlu",
        subjunctive: owned(&["nōlim", "nōlīs", "nōlit", "nōlīmus", "nōlītis", "nōlint"]),
        imperfect_subjunctive: owned(&["nollem", "nollēs", "nollet", "nollēmus", "nollētis", "nollent"]),
        forms: vec![
            form("Present infinitive", "nolle"),
            form("Perfect infinitive", "nōluisse"),
            form("Present participle", "nōlēns, nōlentis"),
        ],
        imperative: Some(["nōlī", "nōlīte"]),
        note: "Nolo is ne + volo. The imperative nōlī + infinitive forbids (nōlī timēre, “do not be afraid”); nōn vīs, nōn vult, nōn vultis are written as two words.",
    })
}

fn malo() -> IrregularVerb {
    modal_verb(ModalSpec {
        principal: "mālō, malle, māluī",
        present: owned(&["mālō", "māvīs", "māvult", "mālumus", "māvultis", "mālunt"]),
        imperfect: append("mālēb", &ACTIVE_A),
        future: owned(&["mālam", "mālēs", "mālet", "mālēmus", "mālētis", "mālent"]),
        perfect_stem: "mālu",
        subjunctive: owned(&["mālim", "mālīs", "mālit", "mālīmus", "mālītis", "mālint"]),
        imperfect_subjunctive: owned(&["mallem", "mallēs", "mallet", "mallēmus", "mallētis", "mallent"]),
        forms: vec![form("Present infinitive", "malle"), form("Perfect infinitive", "māluisse")],
        imperative: None,
        note: "Malo is magis + volo, “prefer”. It has no imperative, no passive, and no present participle.",
    })
}

// ---------------------------------------------------------------------------
// fio and the verbs in -fio

const FIO_NOTE: &str = "Fio is the passive of facio (and of the -ficio and -facio compounds). Its present system is active in form; the perfect system is factus + sum.";

fn fio_table(participle: &str, base: &str) -> ParadigmTable {
    let forms = |suffixes: &[&str]| -> Forms { suffixes.iter().map(|s| format!("{base}{s}")).collect() };
    build(
        active(
            vec![
                Some(forms(&["fīō", "fīs", "fit", "fīmus", "fītis", "fīunt"])),
                Some(forms(&["fīēbam", "fīēbās", "fīēbat", "fīēbāmus", "fīēbātis", "fīēbant"])),
                Some(forms(&["fīam", "fīēs", "fīet", "fīēmus", "fīētis", "fīent"])),
                Some(periphrastic(participle, &SUM_PRESENT)),
                Some(periphrastic(participle, &SUM_IMPERFECT)),
                Some(periphrastic(participle, &SUM_FUTURE)),
            ],
            vec![
                Some(forms(&["fīam", "fīās", "fīat", "fīāmus", "fīātis", "fīant"])),
                Some(forms(&["fierem", "fierēs", "fieret", "fierēmus", "fierētis", "fierent"])),
                Some(periphrastic(participle, &SUM_SUBJUNCTIVE)),
                Some(periphrastic(participle, &SUM_IMPERFECT_SUBJUNCTIVE)),
            ],
        ),
        vec![
            form("Present infinitive", format!("{base}fierī")),
            form("Perfect infinitive", format!("{participle}us esse")),
            form("Future infinitive", format!("{participle}um īrī")),
            form("Perfect passive participle", format!("{participle}us, -a, -um")),
        ],
        Some(FIO_NOTE),
        Some(imperative_table(format!("{base}fī"), format!("{base}fīte"))),
    )
}

/// -fio verbs whose perfect participle is -fectus (the passives of -ficio verbs).
const FIO_FECTUS: &[&str] = &["confio", "defio", "effio", "interfio"];

fn fio_verb(lemma: &str) -> Option<IrregularVerb> {
    if lemma == "fio" {
        return Some(IrregularVerb { principal: "fīō, fierī, factus sum".to_string(), table: fio_table("fact", "") });
    }
    if !lemma.ends_with("fio") {
        return None;
    }
    let base = js::slice_to(lemma, -3);
    if FIO_FECTUS.contains(&lemma) {
        // confio, confectus: the participle of conficio, with the stem vowel of -ficio.
        return Some(IrregularVerb {
            principal: format!("{base}fīō, {base}fierī, {base}fectus sum"),
            table: fio_table(&format!("{base}fect"), &base),
        });
    }
    if !lemma.ends_with("efio") {
        return None;
    }
    Some(IrregularVerb {
        principal: format!("{base}fīō, {base}fierī, {base}factus sum"),
        table: fio_table(&format!("{base}fact"), &base),
    })
}

/// Irregular verbs are named by entry key (`eo1` is "go", `volo1` is "wish"). Verbs in -fio need
/// the dictionary's own verb label, since several -fio entries are bare cross-references.
pub fn irregular_verb(key: &str, is_verb: bool) -> Option<IrregularVerb> {
    let lemma = lemma_from_key(key);
    match key {
        "sum1" => return Some(sum()),
        "possum" => return Some(possum()),
        "volo1" => return Some(volo()),
        "nolo" => return Some(nolo()),
        "malo" => return Some(malo()),
        "fio" => return fio_verb(&lemma),
        _ => {}
    }
    if let Some(compound) = sum_compound(key).or_else(|| eo_verb(key)).or_else(|| fero_verb(key)) {
        return Some(compound);
    }
    if is_verb && (lemma.ends_with("efio") || FIO_FECTUS.contains(&lemma.as_str())) {
        return fio_verb(&lemma);
    }
    None
}
