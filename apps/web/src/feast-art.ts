/**
 * The picture that replaces St. Peter's at the top of the home page on a great feast, in the octaves
 * of Christmas and Easter, in Advent, and on a day of Roman history (the Ides of March).
 *
 * One source of truth: `liturgical-calendar.ts` says which feast or season a day is, `roman-days.ts`
 * which Roman day, and this file says what to show for it. A feast with no picture here keeps St. Peter's. The files are in `assets/feasts/`,
 * 1800px wide, and their sources and licenses are in `apps/web/images/SOURCES.md`.
 */
import { type ArtId, celebrationOn, seasonArt } from "./liturgical-calendar.ts";
import { type RomanDayId, romanDayOn } from "./roman-days.ts";

export type FeastArt = {
  /** File name in `assets/feasts/`. */
  file: string;
  width: number;
  height: number;
  title: string;
  artist: string;
  /** What the credit calls the work ("Painting: ..."). */
  medium: "Painting" | "Relief" | "Icon" | "Miniature" | "Stained glass";
  alt: string;
  /** Who to credit in the link: the museum, or the photographer of a work photographed elsewhere. */
  credit: string;
  source: string;
  /** CSS object-position: wide screens crop the height, narrow ones the width, so this keeps the main figures in view. */
  position: string;
  /** Shown instead on screens matching WIDE_SCREEN, for a picture whose figures stand too far apart for a phone. */
  wide?: Omit<FeastArt, "wide">;
};

/**
 * The media query for `wide` pictures. The banner is at most 32rem tall, so from 40rem up it is
 * always wider than it is tall.
 */
export const WIDE_SCREEN = "(min-width: 40rem)";

const met = (id: number) => ({
  credit: "The Metropolitan Museum of Art",
  source: `https://www.metmuseum.org/art/collection/search/${id}`,
});
const nga = (id: number) => ({
  credit: "National Gallery of Art, Washington",
  source: `https://www.nga.gov/artworks/${id}`,
});
const cleveland = (accession: string) => ({
  credit: "The Cleveland Museum of Art",
  source: `https://clevelandart.org/art/${accession}`,
});
/** A photograph on Wikimedia Commons that its own photographer released as CC0. */
const commons = (photographer: string, file: string) => ({
  credit: `photograph by ${photographer}`,
  source: `https://commons.wikimedia.org/wiki/File:${file}`,
});

export const FEAST_ART: Readonly<Partial<Record<ArtId | RomanDayId, FeastArt>>> = {
  advent: {
    file: "john-baptist-granacci.jpg",
    width: 1800,
    height: 615,
    title: "Saint John the Baptist Bearing Witness",
    artist: "workshop of Francesco Granacci",
    medium: "Painting",
    alt: "Saint John the Baptist, in a pink cloak, stands on a rock in a wooded wilderness and stretches out his arm as he speaks to the people gathered around him.",
    ...met(436568),
    position: "48% 45%",
  },
  christmas: {
    file: "adoration-shepherds-catena.jpg",
    width: 1800,
    height: 1100,
    title: "The Adoration of the Shepherds",
    artist: "Vincenzo Catena",
    medium: "Painting",
    alt: "Mary kneels in prayer and Joseph sits beside the Christ child, who lies in a wicker manger, as a shepherd kneels before him and a boy stands by with a dog.",
    ...met(435859),
    position: "6% 80%",
  },
  "holy-family": {
    file: "holy-family-giorgione.jpg",
    width: 1800,
    height: 1460,
    title: "The Holy Family",
    artist: "Giorgione",
    medium: "Painting",
    alt: "Joseph, bearded and holding a staff, sits beside Mary, who holds the Christ child on her lap, with an arched window behind them opening onto a landscape with a tower.",
    ...nga(41590),
    position: "36% 13%",
    wide: {
      file: "flight-egypt-carpaccio.jpg",
      width: 1800,
      height: 1166,
      title: "The Flight into Egypt",
      artist: "Vittore Carpaccio",
      medium: "Painting",
      alt: "Mary rides a donkey with the Christ child in her arms, and Joseph, in a red cloak, walks ahead with a staff through a bright landscape of water and hills.",
      ...nga(32),
      position: "58% 0%",
    },
  },
  epiphany: {
    file: "epiphany-botticelli.jpg",
    width: 1800,
    height: 1197,
    title: "The Adoration of the Magi",
    artist: "Sandro Botticelli",
    medium: "Painting",
    alt: "Mary holds the Christ child under a ruined building, with Joseph behind her, as the Magi and a crowd of followers gather to adore him.",
    ...nga(24),
    position: "42% 62%",
  },
  baptism: {
    file: "baptism-saint-bartholomew-master.jpg",
    width: 1800,
    height: 1110,
    title: "The Baptism of Christ",
    artist: "Master of the Saint Bartholomew Altar",
    medium: "Painting",
    alt: "Christ stands with folded hands as John the Baptist raises a hand over him, against a gold sky filled with saints and angels.",
    ...nga(46177),
    position: "50% 26%",
  },
  presentation: {
    file: "presentation-pirez.jpg",
    width: 1800,
    height: 1503,
    title: "The Presentation in the Temple",
    artist: "Alvaro Pirez",
    medium: "Painting",
    alt: "Mary, in blue, and a haloed priest in pink hold the infant Christ between them, with a woman carrying a scroll and a bearded man on the left.",
    ...met(437298),
    position: "38% 30%",
  },
  annunciation: {
    file: "annunciation-lippi.jpg",
    width: 1800,
    height: 1268,
    title: "The Annunciation",
    artist: "Fra Filippo Lippi",
    medium: "Painting",
    alt: "The angel Gabriel kneels with a lily before the Virgin Mary, who bows her head with a hand to her breast.",
    ...nga(12133),
    position: "72% 0%",
  },
  "palm-sunday": {
    file: "entry-jerusalem-relief.jpg",
    width: 1800,
    height: 1269,
    title: "The Entry into Jerusalem",
    artist: "German, 15th century",
    medium: "Relief",
    alt: "Painted wood carving of Christ riding a donkey toward a city gate, with his disciples behind him and a kneeling figure spreading a cloak in his path.",
    ...met(470618),
    position: "45% 21%",
  },
  "holy-thursday": {
    file: "washing-feet-garofalo.jpg",
    width: 1800,
    height: 1225,
    title: "Christ Washing the Disciples' Feet",
    artist: "Garofalo",
    medium: "Painting",
    alt: "Christ kneels to wash a disciple's feet in a brass basin, with the other disciples seated around him.",
    ...nga(118598),
    position: "49% 55%",
  },
  "good-friday": {
    file: "crucifixion-signorelli.jpg",
    width: 1800,
    height: 1296,
    title: "The Crucifixion",
    artist: "Luca Signorelli",
    medium: "Painting",
    alt: "Christ on the cross between the two thieves, above a crowd of soldiers and horsemen and a group of mourning women.",
    ...nga(41690),
    position: "36% 5%",
  },
  easter: {
    file: "resurrection-benvenuto.jpg",
    width: 1800,
    height: 1588,
    title: "The Resurrection",
    artist: "Benvenuto di Giovanni",
    medium: "Painting",
    alt: "The risen Christ stands at the mouth of a rock tomb with his right hand raised, holding a red and white banner.",
    ...nga(41670),
    position: "50% 5%",
  },
  ascension: {
    file: "ascension-koerbecke.jpg",
    width: 1800,
    height: 1465,
    title: "The Ascension",
    artist: "Johann Koerbecke",
    medium: "Painting",
    alt: "Christ, in a red robe and holding a banner, rises against a gold sky with his right hand raised in blessing.",
    ...nga(45890),
    position: "55% 0%",
  },
  pentecost: {
    file: "pentecost-miniature.jpg",
    width: 1800,
    height: 1762,
    title: "Pentecost",
    artist: "German, 13th century",
    medium: "Miniature",
    alt: "The Holy Spirit descends as a white dove over the Virgin Mary, crowned and robed in blue, with the apostles on either side under a painted arch.",
    ...nga(46308),
    position: "50% 24%",
  },
  trinity: {
    file: "trinity-icon-constantinople.jpg",
    width: 1800,
    height: 1042,
    title: "The Trinity",
    artist: "Constantinople, 15th century",
    medium: "Icon",
    alt: "Christ, holding a book, and God the Father sit side by side on a wide throne, with the Holy Spirit as a dove in a golden star between them.",
    ...cleveland("2016.32"),
    position: "50% 5%",
  },
  "corpus-christi": {
    file: "last-supper-ricci.jpg",
    width: 1800,
    height: 1159,
    title: "The Last Supper",
    artist: "Sebastiano Ricci",
    medium: "Painting",
    alt: "Christ and the apostles share the Last Supper around a long table in a grand hall with gilded statues.",
    ...nga(12130),
    position: "46% 64%",
  },
  "sacred-heart": {
    file: "sacred-heart-macon.jpg",
    width: 1800,
    height: 1462,
    title: "The Sacred Heart Appears to Saint Margaret Mary",
    artist: "Saint Joseph Church, Macon, Georgia",
    medium: "Stained glass",
    alt: "Christ, with a golden halo and red robe, points to the glowing heart on his chest as Saint Margaret Mary kneels before him.",
    ...commons(
      "Nheyob",
      "Saint_Joseph_Church_(Macon,_GA)_-_stained_glass,_Sacred_Heart_of_Jesus_appear_to_St._Margaret_Mary_-_detail.jpg",
    ),
    position: "50% 33%",
  },
  transfiguration: {
    file: "transfiguration-bellini.jpg",
    width: 1800,
    height: 1366,
    title: "The Transfiguration",
    artist: "Giovanni Bellini",
    medium: "Painting",
    alt: "Christ, in white, stands with raised arms in an open landscape between two bearded prophets, Moses and Elijah, while three apostles crouch on the grass below.",
    ...commons(
      "Romainbehar",
      "Paris_1er_-_Mus%C3%A9e_du_Louvre_-_Exposition_Naples_%C3%A0_Paris_-_La_Transfiguration_(Giovanni_Bellini).jpg",
    ),
    position: "50% 17%",
  },
  assumption: {
    file: "assumption-poussin.jpg",
    width: 1800,
    height: 1479,
    title: "The Assumption of the Virgin",
    artist: "Nicolas Poussin",
    medium: "Painting",
    alt: "The Virgin Mary is borne up to heaven among cherubs, one arm outstretched, between tall stone columns.",
    ...nga(46470),
    position: "52% 5%",
  },
  exaltation: {
    file: "saint-helena-cima.jpg",
    width: 1800,
    height: 1617,
    title: "Saint Helena",
    artist: "Cima da Conegliano",
    medium: "Painting",
    alt: "Saint Helena, crowned and wearing a red mantle, holds the tall wooden cross, with a hill town and a castle behind her.",
    ...nga(46111),
    position: "42% 14%",
  },
  "all-saints": {
    file: "paradise-giovanni-di-paolo.jpg",
    width: 1800,
    height: 1599,
    title: "Paradise",
    artist: "Giovanni di Paolo",
    medium: "Painting",
    alt: "Robed saints greet one another in a garden beneath a row of trees.",
    ...met(436512),
    position: "45% 13%",
  },
  "christ-the-king": {
    file: "christ-majesty-peterborough.jpg",
    width: 1800,
    height: 1726,
    title: "Christ in Majesty",
    artist: "English, 13th century",
    medium: "Miniature",
    alt: "Christ sits in majesty with his right hand raised in blessing and a book in his left, against a gold ground, with the angel of Saint Matthew and the eagle of Saint John in the upper corners.",
    ...cleveland("1945.132"),
    position: "50% 38%",
  },
  "immaculate-conception": {
    file: "immaculate-conception-reni.jpg",
    width: 1800,
    height: 1907,
    title: "The Immaculate Conception",
    artist: "Guido Reni",
    medium: "Painting",
    alt: "The Virgin Mary, crowned with stars, looks up with joined hands against a golden sky, with an angel on either side.",
    ...met(437423),
    position: "50% 14%",
  },
  "ides-of-march": {
    file: "death-caesar-gerome.jpg",
    width: 1800,
    height: 1058,
    title: "The Death of Caesar",
    artist: "Jean-Léon Gérôme",
    medium: "Painting",
    alt: "Caesar lies dead on the floor of the senate hall, covered by his toga, beside his overturned chair, as the conspirators move away together, several with daggers raised.",
    credit: "The Walters Art Museum",
    source: "https://art.thewalters.org/object/37.884/",
    position: "17% 85%",
  },
};

/** The picture for a civil date (day index as from `chicagoDayIndex`), or null when the page keeps St. Peter's. */
export function feastArtOn(index: number): FeastArt | null {
  const { art, banner } = celebrationOn(index);
  const id = art ?? banner ?? seasonArt(index) ?? romanDayOn(index)?.id;
  return (id && FEAST_ART[id]) ?? null;
}
