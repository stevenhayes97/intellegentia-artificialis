/**
 * The picture that replaces St. Peter's at the top of the home page on a great feast.
 *
 * One source of truth: `liturgical-calendar.ts` says which feast a day is, and this file says what to
 * show for it. A feast with no picture here keeps St. Peter's. The files are in `assets/feasts/`,
 * 1800px wide, and their sources and licenses are in `apps/web/images/SOURCES.md`.
 */
import { type ArtId, celebrationOn } from "./liturgical-calendar.ts";

export type FeastArt = {
  /** File name in `assets/feasts/`. */
  file: string;
  width: number;
  height: number;
  title: string;
  artist: string;
  /** What the credit calls the work ("Painting: ..."). */
  medium: "Painting" | "Embroidery" | "Relief";
  alt: string;
  museum: "The Metropolitan Museum of Art" | "National Gallery of Art, Washington";
  source: string;
  /** CSS object-position: wide screens crop the height, narrow ones the width, so this keeps the main figures in view. */
  position: string;
};

const met = (id: number) => ({
  museum: "The Metropolitan Museum of Art" as const,
  source: `https://www.metmuseum.org/art/collection/search/${id}`,
});
const nga = (id: number) => ({
  museum: "National Gallery of Art, Washington" as const,
  source: `https://www.nga.gov/artworks/${id}`,
});

export const FEAST_ART: Readonly<Partial<Record<ArtId, FeastArt>>> = {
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
    file: "holy-family-poussin-follower.jpg",
    width: 1800,
    height: 1253,
    title: "The Holy Family on the Steps",
    artist: "follower of Nicolas Poussin",
    medium: "Painting",
    alt: "Mary sits on stone steps holding the Christ child, with a kneeling woman and a small boy on the left and Joseph resting in shadow on the right.",
    ...nga(41664),
    position: "48% 48%",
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
    position: "45% 4%",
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
    position: "49% 61%",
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
    file: "pentecost-embroidery.jpg",
    width: 1800,
    height: 1297,
    title: "The Pentecost",
    artist: "Italian, 14th century",
    medium: "Embroidery",
    alt: "The Holy Spirit descends as a dove over the Virgin Mary and the apostles, who sit beneath arches.",
    ...met(468566),
    position: "50% 0%",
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
};

/** The picture for a civil date (day index as from `chicagoDayIndex`), or null when the page keeps St. Peter's. */
export function feastArtOn(index: number): FeastArt | null {
  const { art, banner } = celebrationOn(index);
  const id = art ?? banner;
  return (id && FEAST_ART[id]) ?? null;
}
