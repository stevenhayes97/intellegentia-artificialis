/**
 * Saint (or feast) of the day and the feast-day banner on the home page.
 *
 * One source of truth: the General Roman Calendar (Missale Romanum, editio typica tertia, with the
 * universal additions made since: St Mary Magdalene raised to a feast, Martha, Mary and Lazarus,
 * Mary Mother of the Church, Gregory of Narek, John of Avila, Hildegard, Paul VI, Faustina, Our Lady
 * of Loreto, John XXIII, John Paul II). Latin titles follow the Missal's calendar, which names each
 * day in the genitive ("[the day] of St Agnes"). Movable days are computed from Easter.
 *
 * Choosing one celebration: the highest in the Table of Liturgical Days wins; ties keep the
 * calendar's order. Sundays and seasons do not hide a saint (the page shows whose day it is, not
 * which Mass is said), but an impeded solemnity moves the way the rubrics move it.
 * Calendar of the United States: Epiphany on the Sunday from 2 to 8 January, Ascension and Corpus
 * Christi on Sundays, and the US proper saints (USCCB). The US proper calendar is published in
 * English; its Latin titles here follow the Missal's pattern.
 *
 * A date with no celebration shows its liturgical day instead ("Fourth Sunday of Advent").
 */

export type Rank = "triduum" | "sunday" | "solemnity" | "commemoration" | "feast" | "memorial" | "optional" | "weekday";

/**
 * `saint` includes Our Lady and the angels; `lord` is a feast of the Lord; `day` is a holy day that is
 * neither; `season` is a Sunday or weekday of the season, shown when the calendar keeps no celebration.
 */
export type CelebrationKind = "saint" | "lord" | "day" | "season";

export type BannerId =
  | "christmas"
  | "epiphany"
  | "palm-sunday"
  | "holy-thursday"
  | "good-friday"
  | "easter"
  | "ascension"
  | "pentecost"
  | "corpus-christi"
  | "christ-the-king"
  | "annunciation"
  | "presentation"
  | "baptism"
  | "transfiguration"
  | "exaltation"
  | "trinity"
  | "sacred-heart"
  | "holy-family";

/** What can have its own picture at the top of the home page: the banner feasts, three feasts without a banner, and Advent. */
export type ArtId = BannerId | "assumption" | "all-saints" | "immaculate-conception" | "advent";

export type Celebration = {
  latin: string;
  english: string;
  rank: Rank;
  kind: CelebrationKind;
  banner?: BannerId;
  /** Set only on a feast with a picture but no banner; a banner feast's picture goes by its banner. */
  art?: ArtId;
};

/** Shown after the English title; empty where the title already says it ("Fourth Sunday of Advent"). */
export const RANK_LABELS: Record<Rank, string> = {
  triduum: "Paschal Triduum",
  sunday: "",
  solemnity: "Solemnity",
  commemoration: "Commemoration",
  feast: "Feast",
  memorial: "Memorial",
  optional: "Optional memorial",
  weekday: "",
};

export const KIND_HEADINGS: Record<CelebrationKind, string> = {
  saint: "Saint of the day",
  lord: "Feast of the day",
  day: "Holy day",
  season: "Liturgical day",
};

type Entry = Celebration & { precedence?: number };

const S = (latin: string, english: string, rank: Rank, extra: Partial<Entry> = {}): Entry => ({
  latin,
  english,
  rank,
  kind: "saint",
  ...extra,
});
const L = (latin: string, english: string, rank: Rank, extra: Partial<Entry> = {}): Entry => ({
  latin,
  english,
  rank,
  kind: "lord",
  ...extra,
});

/** Fixed dates, keyed "MM-DD", in the Missal's order within each day. */
export const FIXED_CALENDAR: Readonly<Record<string, readonly Entry[]>> = {
  // Ianuarius
  "01-01": [S("Sanctae Dei Genetricis Mariae", "Mary, the Holy Mother of God", "solemnity")],
  "01-02": [
    S(
      "Ss. Basilii Magni et Gregorii Nazianzeni, episcoporum et Ecclesiae doctorum",
      "Saints Basil the Great and Gregory Nazianzen, bishops and doctors of the Church",
      "memorial",
    ),
  ],
  "01-03": [L("Sanctissimi Nominis Iesu", "The Most Holy Name of Jesus", "optional")],
  "01-04": [S("S. Elisabeth Annae Seton, religiosae", "Saint Elizabeth Ann Seton, religious", "memorial")],
  "01-05": [S("S. Ioannis Nepomuceni Neumann, episcopi", "Saint John Neumann, bishop", "memorial")],
  "01-06": [S("S. Andreae Bessette, religiosi", "Saint André Bessette, religious", "optional")],
  "01-07": [S("S. Raimundi de Penyafort, presbyteri", "Saint Raymond of Penyafort, priest", "optional")],
  "01-13": [
    S("S. Hilarii, episcopi et Ecclesiae doctoris", "Saint Hilary, bishop and doctor of the Church", "optional"),
  ],
  "01-17": [S("S. Antonii, abbatis", "Saint Anthony, abbot", "memorial")],
  "01-20": [
    S("S. Fabiani, papae et martyris", "Saint Fabian, pope and martyr", "optional"),
    S("S. Sebastiani, martyris", "Saint Sebastian, martyr", "optional"),
  ],
  "01-21": [S("S. Agnetis, virginis et martyris", "Saint Agnes, virgin and martyr", "memorial")],
  // US: 22 January is the Day of Prayer for the Legal Protection of Unborn Children, so St Vincent moves to the 23rd.
  "01-23": [
    S("S. Vincentii, diaconi et martyris", "Saint Vincent, deacon and martyr", "optional"),
    S("S. Mariannae Cope, virginis", "Saint Marianne Cope, virgin", "optional"),
  ],
  "01-24": [
    S(
      "S. Francisci de Sales, episcopi et Ecclesiae doctoris",
      "Saint Francis de Sales, bishop and doctor of the Church",
      "memorial",
    ),
  ],
  "01-25": [S("In Conversione S. Pauli, apostoli", "The Conversion of Saint Paul, apostle", "feast")],
  "01-26": [S("Ss. Timothei et Titi, episcoporum", "Saints Timothy and Titus, bishops", "memorial")],
  "01-27": [S("S. Angelae Merici, virginis", "Saint Angela Merici, virgin", "optional")],
  "01-28": [
    S(
      "S. Thomae de Aquino, presbyteri et Ecclesiae doctoris",
      "Saint Thomas Aquinas, priest and doctor of the Church",
      "memorial",
    ),
  ],
  "01-31": [S("S. Ioannis Bosco, presbyteri", "Saint John Bosco, priest", "memorial")],
  // Februarius
  "02-02": [L("In Praesentatione Domini", "The Presentation of the Lord", "feast", { banner: "presentation" })],
  "02-03": [
    S("S. Blasii, episcopi et martyris", "Saint Blaise, bishop and martyr", "optional"),
    S("S. Ansgarii, episcopi", "Saint Ansgar, bishop", "optional"),
  ],
  "02-05": [S("S. Agathae, virginis et martyris", "Saint Agatha, virgin and martyr", "memorial")],
  "02-06": [S("Ss. Pauli Miki et sociorum, martyrum", "Saints Paul Miki and companions, martyrs", "memorial")],
  "02-08": [
    S("S. Hieronymi Emiliani", "Saint Jerome Emiliani", "optional"),
    S("S. Iosephinae Bakhita, virginis", "Saint Josephine Bakhita, virgin", "optional"),
  ],
  "02-10": [S("S. Scholasticae, virginis", "Saint Scholastica, virgin", "memorial")],
  "02-11": [S("Beatae Mariae Virginis de Lourdes", "Our Lady of Lourdes", "optional")],
  "02-14": [S("Ss. Cyrilli, monachi, et Methodii, episcopi", "Saints Cyril, monk, and Methodius, bishop", "memorial")],
  "02-17": [
    S(
      "Ss. Septem Fundatorum Ordinis Servorum Beatae Mariae Virginis",
      "The Seven Holy Founders of the Servite Order",
      "optional",
    ),
  ],
  "02-21": [
    S(
      "S. Petri Damiani, episcopi et Ecclesiae doctoris",
      "Saint Peter Damian, bishop and doctor of the Church",
      "optional",
    ),
  ],
  "02-22": [S("Cathedrae S. Petri, apostoli", "The Chair of Saint Peter, apostle", "feast")],
  "02-23": [S("S. Polycarpi, episcopi et martyris", "Saint Polycarp, bishop and martyr", "memorial")],
  "02-27": [
    S(
      "S. Gregorii Narecensis, abbatis et Ecclesiae doctoris",
      "Saint Gregory of Narek, abbot and doctor of the Church",
      "optional",
    ),
  ],
  // Martius
  "03-03": [S("S. Catharinae Drexel, virginis", "Saint Katharine Drexel, virgin", "optional")],
  "03-04": [S("S. Casimiri", "Saint Casimir", "optional")],
  "03-07": [S("Ss. Perpetuae et Felicitatis, martyrum", "Saints Perpetua and Felicity, martyrs", "memorial")],
  "03-08": [S("S. Ioannis a Deo, religiosi", "Saint John of God, religious", "optional")],
  "03-09": [S("S. Franciscae Romanae, religiosae", "Saint Frances of Rome, religious", "optional")],
  "03-17": [S("S. Patricii, episcopi", "Saint Patrick, bishop", "optional")],
  "03-18": [
    S(
      "S. Cyrilli Hierosolymitani, episcopi et Ecclesiae doctoris",
      "Saint Cyril of Jerusalem, bishop and doctor of the Church",
      "optional",
    ),
  ],
  "03-19": [
    S("S. Ioseph, sponsi Beatae Mariae Virginis", "Saint Joseph, spouse of the Blessed Virgin Mary", "solemnity"),
  ],
  "03-23": [S("S. Turibii de Mogrovejo, episcopi", "Saint Turibius of Mogrovejo, bishop", "optional")],
  "03-25": [L("In Annuntiatione Domini", "The Annunciation of the Lord", "solemnity", { banner: "annunciation" })],
  // Aprilis
  "04-02": [S("S. Francisci de Paola, eremitae", "Saint Francis of Paola, hermit", "optional")],
  "04-04": [
    S("S. Isidori, episcopi et Ecclesiae doctoris", "Saint Isidore, bishop and doctor of the Church", "optional"),
  ],
  "04-05": [S("S. Vincentii Ferrer, presbyteri", "Saint Vincent Ferrer, priest", "optional")],
  "04-07": [S("S. Ioannis Baptistae de la Salle, presbyteri", "Saint John Baptist de la Salle, priest", "memorial")],
  "04-11": [S("S. Stanislai, episcopi et martyris", "Saint Stanislaus, bishop and martyr", "memorial")],
  "04-13": [S("S. Martini I, papae et martyris", "Saint Martin I, pope and martyr", "optional")],
  "04-21": [
    S("S. Anselmi, episcopi et Ecclesiae doctoris", "Saint Anselm, bishop and doctor of the Church", "optional"),
  ],
  "04-23": [
    S("S. Georgii, martyris", "Saint George, martyr", "optional"),
    S("S. Adalberti, episcopi et martyris", "Saint Adalbert, bishop and martyr", "optional"),
  ],
  "04-24": [
    S(
      "S. Fidelis a Sigmaringen, presbyteri et martyris",
      "Saint Fidelis of Sigmaringen, priest and martyr",
      "optional",
    ),
  ],
  "04-25": [S("S. Marci, evangelistae", "Saint Mark, evangelist", "feast")],
  "04-28": [
    S("S. Petri Chanel, presbyteri et martyris", "Saint Peter Chanel, priest and martyr", "optional"),
    S("S. Ludovici Mariae Grignion de Montfort, presbyteri", "Saint Louis Grignion de Montfort, priest", "optional"),
  ],
  "04-29": [
    S(
      "S. Catharinae Senensis, virginis et Ecclesiae doctoris",
      "Saint Catherine of Siena, virgin and doctor of the Church",
      "memorial",
    ),
  ],
  "04-30": [S("S. Pii V, papae", "Saint Pius V, pope", "optional")],
  // Maius
  "05-01": [S("S. Ioseph opificis", "Saint Joseph the Worker", "optional")],
  "05-02": [
    S("S. Athanasii, episcopi et Ecclesiae doctoris", "Saint Athanasius, bishop and doctor of the Church", "memorial"),
  ],
  "05-03": [S("Ss. Philippi et Iacobi, apostolorum", "Saints Philip and James, apostles", "feast")],
  "05-10": [
    S("S. Damiani de Veuster, presbyteri", "Saint Damien de Veuster, priest", "optional"),
    S(
      "S. Ioannis de Avila, presbyteri et Ecclesiae doctoris",
      "Saint John of Avila, priest and doctor of the Church",
      "optional",
    ),
  ],
  "05-12": [
    S("Ss. Nerei et Achillei, martyrum", "Saints Nereus and Achilleus, martyrs", "optional"),
    S("S. Pancratii, martyris", "Saint Pancras, martyr", "optional"),
  ],
  "05-13": [S("Beatae Mariae Virginis de Fatima", "Our Lady of Fatima", "optional")],
  "05-14": [S("S. Matthiae, apostoli", "Saint Matthias, apostle", "feast")],
  "05-15": [S("S. Isidori agricolae", "Saint Isidore the Farmer", "optional")],
  "05-18": [S("S. Ioannis I, papae et martyris", "Saint John I, pope and martyr", "optional")],
  "05-20": [S("S. Bernardini Senensis, presbyteri", "Saint Bernardine of Siena, priest", "optional")],
  "05-21": [
    S(
      "Ss. Christophori Magallanes, presbyteri, et sociorum, martyrum",
      "Saints Christopher Magallanes, priest, and companions, martyrs",
      "optional",
    ),
  ],
  "05-22": [S("S. Ritae de Cascia, religiosae", "Saint Rita of Cascia, religious", "optional")],
  "05-25": [
    S(
      "S. Bedae Venerabilis, presbyteri et Ecclesiae doctoris",
      "Saint Bede the Venerable, priest and doctor of the Church",
      "optional",
    ),
    S("S. Gregorii VII, papae", "Saint Gregory VII, pope", "optional"),
    S("S. Mariae Magdalenae de' Pazzi, virginis", "Saint Mary Magdalene de' Pazzi, virgin", "optional"),
  ],
  "05-26": [S("S. Philippi Neri, presbyteri", "Saint Philip Neri, priest", "memorial")],
  "05-27": [S("S. Augustini Cantuariensis, episcopi", "Saint Augustine of Canterbury, bishop", "optional")],
  "05-29": [S("S. Pauli VI, papae", "Saint Paul VI, pope", "optional")],
  "05-31": [S("In Visitatione Beatae Mariae Virginis", "The Visitation of the Blessed Virgin Mary", "feast")],
  // Iunius
  "06-01": [S("S. Iustini, martyris", "Saint Justin, martyr", "memorial")],
  "06-02": [S("Ss. Marcellini et Petri, martyrum", "Saints Marcellinus and Peter, martyrs", "optional")],
  "06-03": [S("Ss. Caroli Lwanga et sociorum, martyrum", "Saints Charles Lwanga and companions, martyrs", "memorial")],
  "06-05": [S("S. Bonifatii, episcopi et martyris", "Saint Boniface, bishop and martyr", "memorial")],
  "06-06": [S("S. Norberti, episcopi", "Saint Norbert, bishop", "optional")],
  "06-09": [
    S("S. Ephraem, diaconi et Ecclesiae doctoris", "Saint Ephrem, deacon and doctor of the Church", "optional"),
  ],
  "06-11": [S("S. Barnabae, apostoli", "Saint Barnabas, apostle", "memorial")],
  "06-13": [
    S(
      "S. Antonii de Padova, presbyteri et Ecclesiae doctoris",
      "Saint Anthony of Padua, priest and doctor of the Church",
      "memorial",
    ),
  ],
  "06-19": [S("S. Romualdi, abbatis", "Saint Romuald, abbot", "optional")],
  "06-21": [S("S. Aloisii Gonzaga, religiosi", "Saint Aloysius Gonzaga, religious", "memorial")],
  "06-22": [
    S("S. Paulini Nolani, episcopi", "Saint Paulinus of Nola, bishop", "optional"),
    S(
      "Ss. Ioannis Fisher, episcopi, et Thomae More, martyrum",
      "Saints John Fisher, bishop, and Thomas More, martyrs",
      "optional",
    ),
  ],
  "06-24": [S("In Nativitate S. Ioannis Baptistae", "The Nativity of Saint John the Baptist", "solemnity")],
  "06-27": [
    S(
      "S. Cyrilli Alexandrini, episcopi et Ecclesiae doctoris",
      "Saint Cyril of Alexandria, bishop and doctor of the Church",
      "optional",
    ),
  ],
  "06-28": [S("S. Irenaei, episcopi et martyris", "Saint Irenaeus, bishop and martyr", "memorial")],
  "06-29": [S("Ss. Petri et Pauli, apostolorum", "Saints Peter and Paul, apostles", "solemnity")],
  "06-30": [S("Ss. Protomartyrum sanctae Romanae Ecclesiae", "The First Martyrs of the Holy Roman Church", "optional")],
  // Iulius
  "07-01": [S("S. Iuniperi Serra, presbyteri", "Saint Junípero Serra, priest", "optional")],
  "07-03": [S("S. Thomae, apostoli", "Saint Thomas, apostle", "feast")],
  "07-04": [S("S. Elisabeth Lusitaniae", "Saint Elizabeth of Portugal", "optional")],
  "07-05": [S("S. Antonii Mariae Zaccaria, presbyteri", "Saint Anthony Zaccaria, priest", "optional")],
  "07-06": [S("S. Mariae Goretti, virginis et martyris", "Saint Maria Goretti, virgin and martyr", "optional")],
  "07-09": [
    S(
      "Ss. Augustini Zhao Rong, presbyteri, et sociorum, martyrum",
      "Saints Augustine Zhao Rong, priest, and companions, martyrs",
      "optional",
    ),
  ],
  "07-11": [S("S. Benedicti, abbatis", "Saint Benedict, abbot", "memorial")],
  "07-13": [S("S. Henrici", "Saint Henry", "optional")],
  "07-14": [S("S. Catharinae Tekakwitha, virginis", "Saint Kateri Tekakwitha, virgin", "memorial")],
  "07-15": [
    S(
      "S. Bonaventurae, episcopi et Ecclesiae doctoris",
      "Saint Bonaventure, bishop and doctor of the Church",
      "memorial",
    ),
  ],
  "07-16": [S("Beatae Mariae Virginis de Monte Carmelo", "Our Lady of Mount Carmel", "optional")],
  "07-18": [S("S. Camilli de Lellis, presbyteri", "Saint Camillus de Lellis, priest", "optional")],
  "07-20": [S("S. Apollinaris, episcopi et martyris", "Saint Apollinaris, bishop and martyr", "optional")],
  "07-21": [
    S(
      "S. Laurentii de Brindisi, presbyteri et Ecclesiae doctoris",
      "Saint Lawrence of Brindisi, priest and doctor of the Church",
      "optional",
    ),
  ],
  "07-22": [S("S. Mariae Magdalenae", "Saint Mary Magdalene", "feast")],
  "07-23": [S("S. Birgittae, religiosae", "Saint Bridget, religious", "optional")],
  "07-24": [S("S. Sarbelii Makhluf, presbyteri", "Saint Sharbel Makhluf, priest", "optional")],
  "07-25": [S("S. Iacobi, apostoli", "Saint James, apostle", "feast")],
  "07-26": [
    S(
      "Ss. Ioachim et Annae, parentum Beatae Mariae Virginis",
      "Saints Joachim and Anne, parents of the Blessed Virgin Mary",
      "memorial",
    ),
  ],
  "07-29": [S("Ss. Marthae, Mariae et Lazari", "Saints Martha, Mary and Lazarus", "memorial")],
  "07-30": [
    S(
      "S. Petri Chrysologi, episcopi et Ecclesiae doctoris",
      "Saint Peter Chrysologus, bishop and doctor of the Church",
      "optional",
    ),
  ],
  "07-31": [S("S. Ignatii de Loyola, presbyteri", "Saint Ignatius of Loyola, priest", "memorial")],
  // Augustus
  "08-01": [
    S(
      "S. Alfonsi Mariae de' Liguori, episcopi et Ecclesiae doctoris",
      "Saint Alphonsus Liguori, bishop and doctor of the Church",
      "memorial",
    ),
  ],
  "08-02": [
    S("S. Eusebii Vercellensis, episcopi", "Saint Eusebius of Vercelli, bishop", "optional"),
    S("S. Petri Iuliani Eymard, presbyteri", "Saint Peter Julian Eymard, priest", "optional"),
  ],
  "08-04": [S("S. Ioannis Mariae Vianney, presbyteri", "Saint John Vianney, priest", "memorial")],
  "08-05": [S("In dedicatione basilicae S. Mariae", "The Dedication of the Basilica of Saint Mary Major", "optional")],
  "08-06": [L("In Transfiguratione Domini", "The Transfiguration of the Lord", "feast", { banner: "transfiguration" })],
  "08-07": [
    S("Ss. Xysti II, papae, et sociorum, martyrum", "Saints Sixtus II, pope, and companions, martyrs", "optional"),
    S("S. Caietani, presbyteri", "Saint Cajetan, priest", "optional"),
  ],
  "08-08": [S("S. Dominici, presbyteri", "Saint Dominic, priest", "memorial")],
  "08-09": [
    S(
      "S. Teresiae Benedictae a Cruce, virginis et martyris",
      "Saint Teresa Benedicta of the Cross, virgin and martyr",
      "optional",
    ),
  ],
  "08-10": [S("S. Laurentii, diaconi et martyris", "Saint Lawrence, deacon and martyr", "feast")],
  "08-11": [S("S. Clarae, virginis", "Saint Clare, virgin", "memorial")],
  "08-13": [
    S(
      "Ss. Pontiani, papae, et Hippolyti, presbyteri, martyrum",
      "Saints Pontian, pope, and Hippolytus, priest, martyrs",
      "optional",
    ),
  ],
  "08-14": [
    S("S. Maximiliani Mariae Kolbe, presbyteri et martyris", "Saint Maximilian Kolbe, priest and martyr", "memorial"),
  ],
  "08-15": [
    S("In Assumptione Beatae Mariae Virginis", "The Assumption of the Blessed Virgin Mary", "solemnity", {
      art: "assumption",
    }),
  ],
  "08-16": [S("S. Stephani Hungariae", "Saint Stephen of Hungary", "optional")],
  "08-18": [S("S. Ioannae Franciscae de Chantal, religiosae", "Saint Jane Frances de Chantal, religious", "optional")],
  "08-19": [S("S. Ioannis Eudes, presbyteri", "Saint John Eudes, priest", "optional")],
  "08-20": [
    S("S. Bernardi, abbatis et Ecclesiae doctoris", "Saint Bernard, abbot and doctor of the Church", "memorial"),
  ],
  "08-21": [S("S. Pii X, papae", "Saint Pius X, pope", "memorial")],
  "08-22": [S("Beatae Mariae Virginis Reginae", "The Queenship of the Blessed Virgin Mary", "memorial")],
  "08-23": [S("S. Rosae de Lima, virginis", "Saint Rose of Lima, virgin", "optional")],
  "08-24": [S("S. Bartholomaei, apostoli", "Saint Bartholomew, apostle", "feast")],
  "08-25": [
    S("S. Ludovici", "Saint Louis", "optional"),
    S("S. Iosephi de Calasanz, presbyteri", "Saint Joseph Calasanz, priest", "optional"),
  ],
  "08-27": [S("S. Monicae", "Saint Monica", "memorial")],
  "08-28": [
    S("S. Augustini, episcopi et Ecclesiae doctoris", "Saint Augustine, bishop and doctor of the Church", "memorial"),
  ],
  "08-29": [S("In Passione S. Ioannis Baptistae", "The Passion of Saint John the Baptist", "memorial")],
  // September
  "09-03": [
    S(
      "S. Gregorii Magni, papae et Ecclesiae doctoris",
      "Saint Gregory the Great, pope and doctor of the Church",
      "memorial",
    ),
  ],
  "09-08": [S("In Nativitate Beatae Mariae Virginis", "The Nativity of the Blessed Virgin Mary", "feast")],
  "09-09": [S("S. Petri Claver, presbyteri", "Saint Peter Claver, priest", "memorial")],
  "09-12": [S("Sanctissimi Nominis Mariae", "The Most Holy Name of Mary", "optional")],
  "09-13": [
    S(
      "S. Ioannis Chrysostomi, episcopi et Ecclesiae doctoris",
      "Saint John Chrysostom, bishop and doctor of the Church",
      "memorial",
    ),
  ],
  "09-14": [L("In Exaltatione Sanctae Crucis", "The Exaltation of the Holy Cross", "feast", { banner: "exaltation" })],
  "09-15": [S("Beatae Mariae Virginis Perdolentis", "Our Lady of Sorrows", "memorial")],
  "09-16": [
    S(
      "Ss. Cornelii, papae, et Cypriani, episcopi, martyrum",
      "Saints Cornelius, pope, and Cyprian, bishop, martyrs",
      "memorial",
    ),
  ],
  "09-17": [
    S(
      "S. Roberti Bellarmino, episcopi et Ecclesiae doctoris",
      "Saint Robert Bellarmine, bishop and doctor of the Church",
      "optional",
    ),
    S(
      "S. Hildegardis Bingensis, virginis et Ecclesiae doctoris",
      "Saint Hildegard of Bingen, virgin and doctor of the Church",
      "optional",
    ),
  ],
  "09-19": [S("S. Ianuarii, episcopi et martyris", "Saint Januarius, bishop and martyr", "optional")],
  "09-20": [
    S(
      "Ss. Andreae Kim Taegon, presbyteri, et Pauli Chong Hasang et sociorum, martyrum",
      "Saints Andrew Kim Taegon, priest, and Paul Chong Hasang and companions, martyrs",
      "memorial",
    ),
  ],
  "09-21": [S("S. Matthaei, apostoli et evangelistae", "Saint Matthew, apostle and evangelist", "feast")],
  "09-23": [S("S. Pii de Pietrelcina, presbyteri", "Saint Pius of Pietrelcina, priest", "memorial")],
  "09-26": [S("Ss. Cosmae et Damiani, martyrum", "Saints Cosmas and Damian, martyrs", "optional")],
  "09-27": [S("S. Vincentii de Paul, presbyteri", "Saint Vincent de Paul, priest", "memorial")],
  "09-28": [
    S("S. Venceslai, martyris", "Saint Wenceslaus, martyr", "optional"),
    S("Ss. Laurentii Ruiz et sociorum, martyrum", "Saints Lawrence Ruiz and companions, martyrs", "optional"),
  ],
  "09-29": [
    S(
      "Ss. Michaelis, Gabrielis et Raphaelis, archangelorum",
      "Saints Michael, Gabriel and Raphael, archangels",
      "feast",
    ),
  ],
  "09-30": [
    S("S. Hieronymi, presbyteri et Ecclesiae doctoris", "Saint Jerome, priest and doctor of the Church", "memorial"),
  ],
  // October
  "10-01": [
    S(
      "S. Teresiae a Iesu Infante, virginis et Ecclesiae doctoris",
      "Saint Thérèse of the Child Jesus, virgin and doctor of the Church",
      "memorial",
    ),
  ],
  "10-02": [S("Ss. Angelorum Custodum", "The Holy Guardian Angels", "memorial")],
  "10-04": [S("S. Francisci Assisiensis", "Saint Francis of Assisi", "memorial")],
  "10-05": [S("S. Faustinae Kowalska, virginis", "Saint Faustina Kowalska, virgin", "optional")],
  "10-06": [
    S("S. Brunonis, presbyteri", "Saint Bruno, priest", "optional"),
    S("S. Mariae Rosae Durocher, virginis", "Saint Marie-Rose Durocher, virgin", "optional"),
  ],
  "10-07": [S("Beatae Mariae Virginis a Rosario", "Our Lady of the Rosary", "memorial")],
  "10-09": [
    S("Ss. Dionysii, episcopi, et sociorum, martyrum", "Saints Denis, bishop, and companions, martyrs", "optional"),
    S("S. Ioannis Leonardi, presbyteri", "Saint John Leonardi, priest", "optional"),
  ],
  "10-11": [S("S. Ioannis XXIII, papae", "Saint John XXIII, pope", "optional")],
  "10-14": [S("S. Callisti I, papae et martyris", "Saint Callistus I, pope and martyr", "optional")],
  "10-15": [
    S(
      "S. Teresiae a Iesu, virginis et Ecclesiae doctoris",
      "Saint Teresa of Jesus, virgin and doctor of the Church",
      "memorial",
    ),
  ],
  "10-16": [
    S("S. Hedvigis, religiosae", "Saint Hedwig, religious", "optional"),
    S("S. Margaritae Mariae Alacoque, virginis", "Saint Margaret Mary Alacoque, virgin", "optional"),
  ],
  "10-17": [
    S("S. Ignatii Antiocheni, episcopi et martyris", "Saint Ignatius of Antioch, bishop and martyr", "memorial"),
  ],
  "10-18": [S("S. Lucae, evangelistae", "Saint Luke, evangelist", "feast")],
  "10-19": [
    S(
      "Ss. Ioannis de Brébeuf et Isaac Jogues, presbyterorum, et sociorum, martyrum",
      "Saints John de Brébeuf and Isaac Jogues, priests, and companions, martyrs",
      "memorial",
    ),
  ],
  "10-20": [S("S. Pauli a Cruce, presbyteri", "Saint Paul of the Cross, priest", "optional")],
  "10-22": [S("S. Ioannis Pauli II, papae", "Saint John Paul II, pope", "optional")],
  "10-23": [S("S. Ioannis de Capestrano, presbyteri", "Saint John of Capistrano, priest", "optional")],
  "10-24": [S("S. Antonii Mariae Claret, episcopi", "Saint Anthony Mary Claret, bishop", "optional")],
  "10-28": [S("Ss. Simonis et Iudae, apostolorum", "Saints Simon and Jude, apostles", "feast")],
  // November
  "11-01": [S("Omnium Sanctorum", "All Saints", "solemnity", { art: "all-saints" })],
  "11-02": [
    {
      latin: "In Commemoratione Omnium Fidelium Defunctorum",
      english: "The Commemoration of All the Faithful Departed (All Souls)",
      rank: "commemoration",
      kind: "day",
    },
  ],
  "11-03": [S("S. Martini de Porres, religiosi", "Saint Martin de Porres, religious", "optional")],
  "11-04": [S("S. Caroli Borromeo, episcopi", "Saint Charles Borromeo, bishop", "memorial")],
  "11-09": [L("In Dedicatione Basilicae Lateranensis", "The Dedication of the Lateran Basilica", "feast")],
  "11-10": [
    S("S. Leonis Magni, papae et Ecclesiae doctoris", "Saint Leo the Great, pope and doctor of the Church", "memorial"),
  ],
  "11-11": [S("S. Martini, episcopi Turonensis", "Saint Martin of Tours, bishop", "memorial")],
  "11-12": [S("S. Iosaphat, episcopi et martyris", "Saint Josaphat, bishop and martyr", "memorial")],
  "11-13": [S("S. Franciscae Xaveriae Cabrini, virginis", "Saint Frances Xavier Cabrini, virgin", "memorial")],
  "11-15": [
    S(
      "S. Alberti Magni, episcopi et Ecclesiae doctoris",
      "Saint Albert the Great, bishop and doctor of the Church",
      "optional",
    ),
  ],
  "11-16": [
    S("S. Margaritae Scotiae", "Saint Margaret of Scotland", "optional"),
    S("S. Gertrudis, virginis", "Saint Gertrude, virgin", "optional"),
  ],
  "11-17": [S("S. Elisabeth Hungariae, religiosae", "Saint Elizabeth of Hungary, religious", "memorial")],
  "11-18": [
    S(
      "In dedicatione basilicarum Ss. Petri et Pauli, apostolorum",
      "The Dedication of the Basilicas of Saints Peter and Paul, apostles",
      "optional",
    ),
    S("S. Rosae Philippinae Duchesne, virginis", "Saint Rose Philippine Duchesne, virgin", "optional"),
  ],
  "11-21": [S("In Praesentatione Beatae Mariae Virginis", "The Presentation of the Blessed Virgin Mary", "memorial")],
  "11-22": [S("S. Caeciliae, virginis et martyris", "Saint Cecilia, virgin and martyr", "memorial")],
  "11-23": [
    S("S. Clementis I, papae et martyris", "Saint Clement I, pope and martyr", "optional"),
    S("S. Columbani, abbatis", "Saint Columban, abbot", "optional"),
    S(
      "B. Michaelis Augustini Pro, presbyteri et martyris",
      "Blessed Miguel Agustín Pro, priest and martyr",
      "optional",
    ),
  ],
  "11-24": [
    S(
      "Ss. Andreae Dung-Lac, presbyteri, et sociorum, martyrum",
      "Saints Andrew Dung-Lac, priest, and companions, martyrs",
      "memorial",
    ),
  ],
  "11-25": [
    S(
      "S. Catharinae Alexandrinae, virginis et martyris",
      "Saint Catherine of Alexandria, virgin and martyr",
      "optional",
    ),
  ],
  "11-30": [S("S. Andreae, apostoli", "Saint Andrew, apostle", "feast")],
  // December
  "12-03": [S("S. Francisci Xavier, presbyteri", "Saint Francis Xavier, priest", "memorial")],
  "12-04": [
    S(
      "S. Ioannis Damasceni, presbyteri et Ecclesiae doctoris",
      "Saint John Damascene, priest and doctor of the Church",
      "optional",
    ),
  ],
  "12-06": [S("S. Nicolai, episcopi", "Saint Nicholas, bishop", "optional")],
  "12-07": [
    S("S. Ambrosii, episcopi et Ecclesiae doctoris", "Saint Ambrose, bishop and doctor of the Church", "memorial"),
  ],
  "12-08": [
    S(
      "In Conceptione Immaculata Beatae Mariae Virginis",
      "The Immaculate Conception of the Blessed Virgin Mary",
      "solemnity",
      { art: "immaculate-conception" },
    ),
  ],
  "12-09": [S("S. Ioannis Didaci Cuauhtlatoatzin", "Saint Juan Diego Cuauhtlatoatzin", "optional")],
  "12-10": [S("Beatae Mariae Virginis de Loreto", "Our Lady of Loreto", "optional")],
  "12-11": [S("S. Damasi I, papae", "Saint Damasus I, pope", "optional")],
  "12-12": [S("Beatae Mariae Virginis de Guadalupe", "Our Lady of Guadalupe", "feast")],
  "12-13": [S("S. Luciae, virginis et martyris", "Saint Lucy, virgin and martyr", "memorial")],
  "12-14": [
    S(
      "S. Ioannis a Cruce, presbyteri et Ecclesiae doctoris",
      "Saint John of the Cross, priest and doctor of the Church",
      "memorial",
    ),
  ],
  "12-21": [
    S(
      "S. Petri Canisii, presbyteri et Ecclesiae doctoris",
      "Saint Peter Canisius, priest and doctor of the Church",
      "optional",
    ),
  ],
  "12-23": [S("S. Ioannis de Kęty, presbyteri", "Saint John of Kanty, priest", "optional")],
  "12-25": [
    L("In Nativitate Domini", "The Nativity of the Lord (Christmas)", "solemnity", {
      precedence: 20,
      banner: "christmas",
    }),
  ],
  "12-26": [S("S. Stephani, protomartyris", "Saint Stephen, the first martyr", "feast")],
  "12-27": [S("S. Ioannis, apostoli et evangelistae", "Saint John, apostle and evangelist", "feast")],
  "12-28": [S("Ss. Innocentium, martyrum", "The Holy Innocents, martyrs", "feast")],
  "12-29": [S("S. Thomae Becket, episcopi et martyris", "Saint Thomas Becket, bishop and martyr", "optional")],
  "12-31": [S("S. Silvestri I, papae", "Saint Sylvester I, pope", "optional")],
};

export type FeastBanner = {
  id: BannerId;
  /** Liturgical color of the day, used for the banner's tint. */
  color: "white" | "red";
  phrases: readonly { latin: string; english: string }[];
};

/** Latin from the day's liturgy (antiphons, hymns, sequences) and the Vulgate. */
export const FEAST_BANNERS: Readonly<Record<BannerId, FeastBanner>> = {
  christmas: {
    id: "christmas",
    color: "white",
    phrases: [
      { latin: "Hodie Christus natus est.", english: "Today Christ is born." },
      {
        latin: "Puer natus est nobis, et filius datus est nobis.",
        english: "A child is born to us, and a son is given to us.",
      },
      {
        latin: "Gloria in excelsis Deo, et in terra pax hominibus bonae voluntatis.",
        english: "Glory to God in the highest, and on earth peace to people of good will.",
      },
      {
        latin: "Verbum caro factum est, et habitavit in nobis.",
        english: "The Word was made flesh, and dwelt among us.",
      },
      {
        latin: "Christus natus est nobis: venite, adoremus.",
        english: "Christ is born for us: come, let us adore him.",
      },
    ],
  },
  epiphany: {
    id: "epiphany",
    color: "white",
    phrases: [
      {
        latin: "Vidimus stellam eius in Oriente, et venimus cum muneribus adorare Dominum.",
        english: "We have seen his star in the East, and have come with gifts to adore the Lord.",
      },
      { latin: "Ecce advenit dominator Dominus.", english: "Behold, the Lord and ruler has come." },
      {
        latin: "Reges Tharsis et insulae munera offerent.",
        english: "The kings of Tarshish and the islands shall offer gifts.",
      },
      {
        latin: "Surge, illuminare, Ierusalem, quia venit lumen tuum.",
        english: "Arise, shine, Jerusalem, for your light has come.",
      },
    ],
  },
  "palm-sunday": {
    id: "palm-sunday",
    color: "red",
    phrases: [
      { latin: "Hosanna filio David.", english: "Hosanna to the Son of David." },
      { latin: "Benedictus qui venit in nomine Domini.", english: "Blessed is he who comes in the name of the Lord." },
      {
        latin: "Gloria, laus et honor tibi sit, Rex Christe Redemptor.",
        english: "Glory, praise and honor be to you, Christ, King and Redeemer.",
      },
      { latin: "Ecce Rex tuus venit tibi mansuetus.", english: "Behold, your King comes to you, meek." },
      {
        latin: "Pueri Hebraeorum, portantes ramos olivarum, obviaverunt Domino.",
        english: "The children of the Hebrews, carrying olive branches, went out to meet the Lord.",
      },
    ],
  },
  "holy-thursday": {
    id: "holy-thursday",
    color: "white",
    phrases: [
      { latin: "Ubi caritas et amor, Deus ibi est.", english: "Where charity and love are, God is there." },
      {
        latin: "Mandatum novum do vobis, ut diligatis invicem.",
        english: "A new commandment I give you, that you love one another.",
      },
      {
        latin: "Hoc est enim corpus meum, quod pro vobis tradetur.",
        english: "For this is my body, which will be given up for you.",
      },
      {
        latin: "Nos autem gloriari oportet in cruce Domini nostri Iesu Christi.",
        english: "But we must glory in the cross of our Lord Jesus Christ.",
      },
    ],
  },
  "good-friday": {
    id: "good-friday",
    color: "red",
    phrases: [
      {
        latin: "Ecce lignum crucis, in quo salus mundi pependit. Venite, adoremus.",
        english: "Behold the wood of the cross, on which hung the salvation of the world. Come, let us adore.",
      },
      {
        latin: "Christus factus est pro nobis oboediens usque ad mortem, mortem autem crucis.",
        english: "For our sake Christ became obedient unto death, even death on a cross.",
      },
      {
        latin: "Adoramus te, Christe, et benedicimus tibi, quia per sanctam crucem tuam redemisti mundum.",
        english: "We adore you, O Christ, and we bless you, because by your holy cross you have redeemed the world.",
      },
      { latin: "Popule meus, quid feci tibi?", english: "My people, what have I done to you?" },
      {
        latin: "Crux fidelis, inter omnes arbor una nobilis.",
        english: "Faithful cross, the one noble tree among all.",
      },
    ],
  },
  easter: {
    id: "easter",
    color: "white",
    phrases: [
      { latin: "Surrexit Dominus vere, alleluia.", english: "The Lord is truly risen, alleluia." },
      {
        latin: "Haec dies quam fecit Dominus: exsultemus et laetemur in ea.",
        english: "This is the day the Lord has made: let us rejoice and be glad in it.",
      },
      {
        latin: "Resurrexi, et adhuc tecum sum, alleluia.",
        english: "I have risen, and I am with you still, alleluia.",
      },
      { latin: "Pascha nostrum immolatus est Christus.", english: "Christ, our Passover, has been sacrificed." },
      { latin: "Surrexit Christus, spes mea.", english: "Christ, my hope, has risen." },
      { latin: "Mors et vita duello conflixere mirando.", english: "Death and life have fought in a wondrous duel." },
    ],
  },
  ascension: {
    id: "ascension",
    color: "white",
    phrases: [
      {
        latin: "Viri Galilaei, quid admiramini aspicientes in caelum?",
        english: "Men of Galilee, why do you stand in wonder, looking up to heaven?",
      },
      {
        latin: "Ascendit Deus in iubilatione, et Dominus in voce tubae.",
        english: "God has gone up with shouts of joy, and the Lord with the sound of the trumpet.",
      },
      {
        latin: "Ecce ego vobiscum sum omnibus diebus usque ad consummationem saeculi.",
        english: "Behold, I am with you always, to the end of the age.",
      },
      { latin: "Euntes, docete omnes gentes.", english: "Go, teach all nations." },
    ],
  },
  pentecost: {
    id: "pentecost",
    color: "red",
    phrases: [
      { latin: "Veni, Sancte Spiritus.", english: "Come, Holy Spirit." },
      { latin: "Veni, Creator Spiritus.", english: "Come, Creator Spirit." },
      {
        latin: "Spiritus Domini replevit orbem terrarum, alleluia.",
        english: "The Spirit of the Lord has filled the whole world, alleluia.",
      },
      {
        latin: "Emitte Spiritum tuum, et creabuntur, et renovabis faciem terrae.",
        english: "Send forth your Spirit, and they shall be created, and you shall renew the face of the earth.",
      },
      { latin: "Repleti sunt omnes Spiritu Sancto.", english: "They were all filled with the Holy Spirit." },
    ],
  },
  "corpus-christi": {
    id: "corpus-christi",
    color: "white",
    phrases: [
      {
        latin: "Ego sum panis vivus, qui de caelo descendi.",
        english: "I am the living bread that came down from heaven.",
      },
      {
        latin: "O sacrum convivium, in quo Christus sumitur.",
        english: "O sacred banquet, in which Christ is received.",
      },
      {
        latin: "Ecce panis angelorum, factus cibus viatorum.",
        english: "Behold the bread of angels, made the food of pilgrims.",
      },
      {
        latin: "Tantum ergo Sacramentum veneremur cernui.",
        english: "So great a Sacrament, therefore, let us venerate with bowed heads.",
      },
      {
        latin: "Pange, lingua, gloriosi Corporis mysterium.",
        english: "Sing, my tongue, the mystery of the glorious Body.",
      },
    ],
  },
  "christ-the-king": {
    id: "christ-the-king",
    color: "white",
    phrases: [
      {
        latin: "Christus vincit, Christus regnat, Christus imperat.",
        english: "Christ conquers, Christ reigns, Christ commands.",
      },
      {
        latin: "Dignus est Agnus, qui occisus est, accipere virtutem et divinitatem.",
        english: "Worthy is the Lamb who was slain to receive power and divinity.",
      },
      { latin: "Regnum meum non est de hoc mundo.", english: "My kingdom is not of this world." },
      { latin: "Rex regum et Dominus dominantium.", english: "King of kings and Lord of lords." },
      { latin: "Tu Rex gloriae, Christe.", english: "You, O Christ, are the King of glory." },
    ],
  },
  annunciation: {
    id: "annunciation",
    color: "white",
    phrases: [
      { latin: "Ave, gratia plena, Dominus tecum.", english: "Hail, full of grace, the Lord is with you." },
      {
        latin: "Ecce ancilla Domini: fiat mihi secundum verbum tuum.",
        english: "Behold the handmaid of the Lord: be it done to me according to your word.",
      },
      {
        latin: "Spiritus Sanctus superveniet in te, et virtus Altissimi obumbrabit tibi.",
        english: "The Holy Spirit will come upon you, and the power of the Most High will overshadow you.",
      },
      {
        latin: "Ecce virgo concipiet, et pariet filium, et vocabitur nomen eius Emmanuel.",
        english: "Behold, a virgin shall conceive and bear a son, and his name shall be called Emmanuel.",
      },
      { latin: "Et Verbum caro factum est.", english: "And the Word was made flesh." },
    ],
  },
  presentation: {
    id: "presentation",
    color: "white",
    phrases: [
      {
        latin: "Nunc dimittis servum tuum, Domine, secundum verbum tuum in pace.",
        english: "Now, Lord, you let your servant go in peace, according to your word.",
      },
      { latin: "Quia viderunt oculi mei salutare tuum.", english: "For my eyes have seen your salvation." },
      {
        latin: "Lumen ad revelationem gentium, et gloriam plebis tuae Israel.",
        english: "A light of revelation to the nations, and the glory of your people Israel.",
      },
      {
        latin: "Suscepimus, Deus, misericordiam tuam in medio templi tui.",
        english: "We have received your mercy, O God, in the midst of your temple.",
      },
    ],
  },
  baptism: {
    id: "baptism",
    color: "white",
    phrases: [
      {
        latin: "Tu es Filius meus dilectus, in te complacui.",
        english: "You are my beloved Son; in you I am well pleased.",
      },
      {
        latin: "Ecce Agnus Dei, ecce qui tollit peccatum mundi.",
        english: "Behold the Lamb of God, behold him who takes away the sin of the world.",
      },
      { latin: "Aperti sunt caeli.", english: "The heavens were opened." },
      {
        latin: "Ego baptizavi vos aqua, ille vero baptizabit vos Spiritu Sancto.",
        english: "I have baptized you with water, but he will baptize you with the Holy Spirit.",
      },
    ],
  },
  transfiguration: {
    id: "transfiguration",
    color: "white",
    phrases: [
      {
        latin: "Hic est Filius meus dilectus, in quo mihi bene complacui: ipsum audite.",
        english: "This is my beloved Son, in whom I am well pleased: listen to him.",
      },
      { latin: "Domine, bonum est nos hic esse.", english: "Lord, it is good for us to be here." },
      { latin: "Et resplenduit facies eius sicut sol.", english: "And his face shone like the sun." },
      {
        latin: "Vestimenta autem eius facta sunt alba sicut nix.",
        english: "And his garments became white as snow.",
      },
    ],
  },
  exaltation: {
    id: "exaltation",
    color: "red",
    phrases: [
      { latin: "O Crux, ave, spes unica.", english: "Hail, O Cross, our only hope." },
      {
        latin: "Vexilla Regis prodeunt, fulget crucis mysterium.",
        english: "The banners of the King go forth; the mystery of the cross shines out.",
      },
      {
        latin: "Et ego, si exaltatus fuero a terra, omnia traham ad meipsum.",
        english: "And I, if I be lifted up from the earth, will draw all things to myself.",
      },
      {
        latin: "Nos autem gloriari oportet in cruce Domini nostri Iesu Christi.",
        english: "But we must glory in the cross of our Lord Jesus Christ.",
      },
    ],
  },
  trinity: {
    id: "trinity",
    color: "white",
    phrases: [
      {
        latin: "Benedicta sit sancta Trinitas atque indivisa Unitas.",
        english: "Blessed be the Holy Trinity and the undivided Unity.",
      },
      {
        latin: "Gloria Patri, et Filio, et Spiritui Sancto.",
        english: "Glory be to the Father, and to the Son, and to the Holy Spirit.",
      },
      { latin: "Sanctus, Sanctus, Sanctus Dominus Deus Sabaoth.", english: "Holy, Holy, Holy Lord God of hosts." },
      {
        latin: "In nomine Patris, et Filii, et Spiritus Sancti.",
        english: "In the name of the Father, and of the Son, and of the Holy Spirit.",
      },
    ],
  },
  "sacred-heart": {
    id: "sacred-heart",
    color: "white",
    phrases: [
      { latin: "Cor Iesu sacratissimum, miserere nobis.", english: "Most Sacred Heart of Jesus, have mercy on us." },
      {
        latin: "Discite a me, quia mitis sum, et humilis corde.",
        english: "Learn from me, for I am meek and humble of heart.",
      },
      {
        latin: "Venite ad me omnes qui laboratis et onerati estis, et ego reficiam vos.",
        english: "Come to me, all you who labor and are burdened, and I will give you rest.",
      },
      {
        latin: "Unus militum lancea latus eius aperuit.",
        english: "One of the soldiers opened his side with a lance.",
      },
    ],
  },
  "holy-family": {
    id: "holy-family",
    color: "white",
    phrases: [
      {
        latin: "Et descendit cum eis, et venit Nazareth, et erat subditus illis.",
        english: "And he went down with them and came to Nazareth, and was subject to them.",
      },
      {
        latin: "Et Iesus proficiebat sapientia, et aetate, et gratia apud Deum et homines.",
        english: "And Jesus advanced in wisdom, and age, and grace with God and men.",
      },
      {
        latin: "Surge, et accipe puerum et matrem eius.",
        english: "Arise, and take the child and his mother.",
      },
      { latin: "Iesus, Maria, Ioseph.", english: "Jesus, Mary, Joseph." },
    ],
  },
};

const DAY_MS = 86_400_000;

/** Days from 1970-01-01 (UTC) to a civil date; the same count as `chicagoDayIndex`. */
export function dayIndexOf(year: number, month: number, day: number): number {
  return Math.floor(Date.UTC(year, month - 1, day) / DAY_MS);
}

function civilDate(index: number): { year: number; month: number; day: number } {
  const date = new Date(index * DAY_MS);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

/** 0 = Sunday. */
function weekday(index: number): number {
  return new Date(index * DAY_MS).getUTCDay();
}

/** Easter Sunday in the Gregorian calendar (anonymous Gregorian algorithm). */
export function easterSunday(year: number): number {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return dayIndexOf(year, month, day);
}

/**
 * US: Epiphany on the Sunday from 2 to 8 January; the Baptism of the Lord on the Sunday after, or on
 * the Monday after when Epiphany falls on 7 or 8 January.
 */
function christmasCycle(year: number): { epiphany: number; baptism: number } {
  const jan2 = dayIndexOf(year, 1, 2);
  const epiphany = jan2 + ((7 - weekday(jan2)) % 7);
  const baptism = epiphany >= dayIndexOf(year, 1, 7) ? epiphany + 1 : epiphany + 7;
  return { epiphany, baptism };
}

const WEEKDAYS_LATIN = ["Dominica", "Feria II", "Feria III", "Feria IV", "Feria V", "Feria VI", "Sabbatum"];
const WEEKDAYS_ENGLISH = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const ORDINALS = [
  "",
  "First",
  "Second",
  "Third",
  "Fourth",
  "Fifth",
  "Sixth",
  "Seventh",
  "Eighth",
  "Ninth",
  "Tenth",
  "Eleventh",
  "Twelfth",
  "Thirteenth",
  "Fourteenth",
  "Fifteenth",
  "Sixteenth",
  "Seventeenth",
  "Eighteenth",
  "Nineteenth",
];
const TENS = ["", "", "Twenty", "Thirty"];

function ordinal(n: number): string {
  if (n < 20) return ORDINALS[n];
  const tens = TENS[Math.floor(n / 10)];
  const ones = n % 10;
  return ones ? `${tens}-${ORDINALS[ones].toLowerCase()}` : `${tens.slice(0, -1)}ieth`;
}

function roman(n: number): string {
  const table: [number, string][] = [
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let out = "";
  for (const [value, letters] of table) {
    while (n >= value) {
      out += letters;
      n -= value;
    }
  }
  return out;
}

/** The First Sunday of Advent: the Sunday from 27 November to 3 December. */
function adventSunday(year: number): number {
  const nov27 = dayIndexOf(year, 11, 27);
  return nov27 + ((7 - weekday(nov27)) % 7);
}

/**
 * The picture a day shares with its season when it has none of its own: Advent up to 24 December, and
 * the octaves of Christmas (25 December to 1 January) and Easter (Easter Sunday to the Sunday after).
 */
export function seasonArt(index: number): ArtId | null {
  const { year, month, day } = civilDate(index);
  if ((month === 12 && day >= 25) || (month === 1 && day === 1)) return "christmas";
  if (index >= adventSunday(year)) return "advent";
  const easter = easterSunday(year);
  return index >= easter && index <= easter + 7 ? "easter" : null;
}

/**
 * The Sunday or weekday of the liturgical season, in the Missal's terms: the fallback for a date
 * the calendar keeps no celebration on. Days that always have one (Palm Sunday, the Triduum,
 * Easter, Pentecost, Christmas) are not named here.
 */
export function seasonalDay(index: number): Celebration {
  const { year, month, day } = civilDate(index);
  const easter = easterSunday(year);
  const advent = adventSunday(year);
  const { epiphany, baptism } = christmasCycle(year);
  const wd = weekday(index);
  const dayLatin = WEEKDAYS_LATIN[wd];
  const dayEnglish = WEEKDAYS_ENGLISH[wd];
  const season = (latin: string, english: string): Celebration => ({
    latin,
    english,
    rank: wd === 0 ? "sunday" : "weekday",
    kind: "season",
  });
  /** "Dominica III Adventus" / "Third Sunday of Advent", or "Feria II hebdomadae III Adventus" / "Monday of the Third Week of Advent". */
  const ofWeek = (week: number, latinSeason: string, englishSunday: string, englishWeek: string) =>
    wd === 0
      ? season(`Dominica ${roman(week)} ${latinSeason}`, `${ordinal(week)} Sunday ${englishSunday}`)
      : season(
          `${dayLatin} hebdomadae ${roman(week)} ${latinSeason}`,
          `${dayEnglish} of the ${ordinal(week)} Week ${englishWeek}`,
        );

  // Christmas time: the octave, then the weekdays before and after Epiphany.
  if (month === 12 && day >= 25) {
    return season(
      `Dies ${roman(day - 24)} infra octavam Nativitatis Domini`,
      `${ordinal(day - 24)} Day within the Octave of the Nativity of the Lord`,
    );
  }
  if (index < epiphany) return season("Feria temporis Nativitatis", `Christmas Weekday (${dayEnglish})`);
  if (index < baptism) return season(`${dayLatin} post Epiphaniam`, `${dayEnglish} after Epiphany`);

  // Advent: from 17 December the weekdays are named by the date.
  if (index >= advent) {
    if (wd !== 0 && month === 12 && day >= 17) {
      return season(`Die ${day} decembris`, `Advent Weekday, December ${day}`);
    }
    return ofWeek(Math.floor((index - advent) / 7) + 1, "Adventus", "of Advent", "of Advent");
  }

  // Lent and Holy Week.
  const ashWednesday = easter - 46;
  if (index === ashWednesday) return season("Feria IV Cinerum", "Ash Wednesday");
  if (index > ashWednesday && index < easter - 42) {
    return season(`${dayLatin} post Cineres`, `${dayEnglish} after Ash Wednesday`);
  }
  if (index >= easter - 42 && index < easter - 7) {
    return ofWeek(Math.floor((index - (easter - 42)) / 7) + 1, "Quadragesimae", "of Lent", "of Lent");
  }
  if (index >= easter - 7 && index < easter) {
    return season(`${dayLatin} Hebdomadae Sanctae`, `${dayEnglish} of Holy Week`);
  }

  // Easter time.
  if (index > easter && index < easter + 7) {
    return season(`${dayLatin} infra octavam Paschae`, `${dayEnglish} within the Octave of Easter`);
  }
  if (index === easter + 7) {
    return season("Dominica II Paschae seu de divina Misericordia", "Second Sunday of Easter (Divine Mercy Sunday)");
  }
  if (index > easter + 7 && index < easter + 49) {
    return ofWeek(Math.floor((index - easter) / 7) + 1, "Paschae", "of Easter", "of Easter");
  }

  // Ordinary Time before Lent counts from the Baptism of the Lord; after Pentecost it counts back
  // from Christ the King, the 34th Sunday.
  if (index < ashWednesday) {
    const sundayBeforeBaptism = baptism - weekday(baptism);
    return ofWeek(
      Math.floor((index - sundayBeforeBaptism) / 7) + 1,
      "per annum",
      "in Ordinary Time",
      "in Ordinary Time",
    );
  }
  const sunday = index - wd;
  const christTheKing = advent - 7;
  return ofWeek(34 - (christTheKing - sunday) / 7, "per annum", "in Ordinary Time", "in Ordinary Time");
}

/** Precedence in the Table of Liturgical Days: lower wins. */
function precedence(entry: Entry): number {
  if (entry.precedence !== undefined) return entry.precedence;
  switch (entry.rank) {
    case "triduum":
      return 10;
    case "sunday":
      return 20;
    case "solemnity":
      return entry.kind === "lord" ? 30 : 31;
    case "commemoration":
      return 32;
    case "feast":
      return entry.kind === "lord" ? 50 : 70;
    case "memorial":
      return 100;
    case "optional":
      return 120;
    case "weekday":
      return 200;
  }
}

type YearPlan = Map<number, Entry[]>;

const plans = new Map<number, YearPlan>();

function buildYear(year: number): YearPlan {
  const easter = easterSunday(year);
  const plan: YearPlan = new Map();
  const add = (index: number, entry: Entry) => {
    const list = plan.get(index);
    if (list) list.push(entry);
    else plan.set(index, [entry]);
  };

  const advent = adventSunday(year);
  const holyWeek = { from: easter - 7, to: easter - 1 };
  const octave = { from: easter, to: easter + 7 };

  // Movable Lord solemnities that displace a fixed solemnity to the day before (as in 2022, when
  // the Sacred Heart fell on 24 June and the Nativity of St John the Baptist moved to 23 June).
  const movableSolemnities = new Set([easter + 42, easter + 49, easter + 56, easter + 63, easter + 68]);

  /** Days no solemnity may be kept on: Sundays of Advent, Lent and Easter, Ash Wednesday, Holy Week, the Easter octave. */
  const impeded = (index: number): boolean => {
    if (index === easter - 46) return true;
    if (index >= holyWeek.from && index <= octave.to) return true;
    if (weekday(index) !== 0) return false;
    const inAdvent = index >= advent && index < dayIndexOf(year, 12, 25);
    const inLent = index > easter - 46 && index < easter;
    const inEaster = index > easter && index <= easter + 49;
    return inAdvent || inLent || inEaster;
  };

  for (const [key, entries] of Object.entries(FIXED_CALENDAR)) {
    const [month, day] = key.split("-").map(Number);
    const date = dayIndexOf(year, month, day);
    for (const entry of entries) {
      let target = date;
      if (entry.rank === "solemnity" && entry.precedence === undefined) {
        if (key === "03-19" && date >= holyWeek.from && date <= holyWeek.to) {
          // St Joseph in Holy Week is kept on the Saturday before Palm Sunday.
          target = holyWeek.from - 1;
        } else if (movableSolemnities.has(date) && !impeded(date - 1)) {
          target = date - 1;
        } else {
          while (impeded(target) || movableSolemnities.has(target)) target += 1;
        }
      }
      add(target, entry);
    }
  }

  // Holy Family: the Sunday within the octave of Christmas, or 30 December when there is none.
  const dec26 = dayIndexOf(year, 12, 26);
  const holyFamilySunday = dec26 + ((7 - weekday(dec26)) % 7);
  const holyFamily = holyFamilySunday <= dayIndexOf(year, 12, 31) ? holyFamilySunday : dayIndexOf(year, 12, 30);
  const { epiphany, baptism } = christmasCycle(year);

  const day = (latin: string, english: string, rank: Rank, extra: Partial<Entry> = {}): Entry => ({
    latin,
    english,
    rank,
    kind: "day",
    ...extra,
  });

  add(
    epiphany,
    L("In Epiphania Domini", "The Epiphany of the Lord", "solemnity", { precedence: 20, banner: "epiphany" }),
  );
  add(baptism, L("In Baptismate Domini", "The Baptism of the Lord", "feast", { banner: "baptism" }));
  add(
    easter - 7,
    day("Dominica in Palmis de Passione Domini", "Palm Sunday of the Passion of the Lord", "sunday", {
      banner: "palm-sunday",
    }),
  );
  add(
    easter - 3,
    day("Feria V in Cena Domini", "Holy Thursday, the Lord's Supper", "triduum", { banner: "holy-thursday" }),
  );
  add(
    easter - 2,
    day("Feria VI in Passione Domini", "Good Friday of the Passion of the Lord", "triduum", { banner: "good-friday" }),
  );
  add(easter - 1, day("Sabbatum Sanctum", "Holy Saturday", "triduum"));
  add(
    easter,
    L("Dominica Paschae in Resurrectione Domini", "Easter Sunday of the Resurrection of the Lord", "solemnity", {
      precedence: 10,
      banner: "easter",
    }),
  );
  add(
    easter + 42,
    L("In Ascensione Domini", "The Ascension of the Lord", "solemnity", { precedence: 20, banner: "ascension" }),
  );
  add(easter + 49, L("Dominica Pentecostes", "Pentecost Sunday", "solemnity", { precedence: 20, banner: "pentecost" }));
  add(
    easter + 50,
    S("Beatae Mariae Virginis, Ecclesiae Matris", "The Blessed Virgin Mary, Mother of the Church", "memorial"),
  );
  add(easter + 56, L("Sanctissimae Trinitatis", "The Most Holy Trinity", "solemnity", { banner: "trinity" }));
  add(
    easter + 63,
    L("Sanctissimi Corporis et Sanguinis Christi", "The Most Holy Body and Blood of Christ", "solemnity", {
      banner: "corpus-christi",
    }),
  );
  add(
    easter + 68,
    L("Sacratissimi Cordis Iesu", "The Most Sacred Heart of Jesus", "solemnity", { banner: "sacred-heart" }),
  );
  add(
    easter + 69,
    S("Immaculati Cordis Beatae Mariae Virginis", "The Immaculate Heart of the Blessed Virgin Mary", "memorial"),
  );
  add(
    advent - 7,
    L("Domini nostri Iesu Christi universorum Regis", "Our Lord Jesus Christ, King of the Universe", "solemnity", {
      banner: "christ-the-king",
    }),
  );
  add(
    holyFamily,
    L("S. Familiae Iesu, Mariae et Ioseph", "The Holy Family of Jesus, Mary and Joseph", "feast", {
      banner: "holy-family",
    }),
  );

  return plan;
}

function planFor(year: number): YearPlan {
  let plan = plans.get(year);
  if (!plan) {
    plan = buildYear(year);
    plans.set(year, plan);
  }
  return plan;
}

/**
 * The highest-ranking celebration on a civil date (day index as from `chicagoDayIndex`); on a date
 * the calendar keeps no saint or feast, the Sunday or weekday of the season.
 */
export function celebrationOn(index: number): Celebration {
  const entries = planFor(civilDate(index).year).get(index);
  if (!entries?.length) return seasonalDay(index);
  let best = entries[0];
  for (const entry of entries) if (precedence(entry) < precedence(best)) best = entry;
  const { latin, english, rank, kind, banner, art } = best;
  return { latin, english, rank, kind, ...(banner && { banner }), ...(art && { art }) };
}

/** The scrolling banner for the great feasts of the Lord, or null on any other day. */
export function feastBannerOn(index: number): FeastBanner | null {
  const banner = celebrationOn(index)?.banner;
  return banner ? FEAST_BANNERS[banner] : null;
}
