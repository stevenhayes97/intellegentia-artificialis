export type Prayer = {
  id: string;
  latinTitle: string;
  englishTitle: string;
  latinText: string;
  englishText: string;
};

export const PRAYERS: readonly Prayer[] = [
  {
    id: "pater-noster",
    latinTitle: "Pater noster",
    englishTitle: "Our Father",
    latinText: [
      "Pater noster, qui es in caelis,",
      "sanctificetur nomen tuum.",
      "Adveniat regnum tuum.",
      "Fiat voluntas tua, sicut in caelo et in terra.",
      "Panem nostrum quotidianum da nobis hodie,",
      "et dimitte nobis debita nostra,",
      "sicut et nos dimittimus debitoribus nostris.",
      "Et ne nos inducas in tentationem,",
      "sed libera nos a malo.",
    ].join("\n"),
    englishText: [
      "Our Father, who art in heaven,",
      "hallowed be thy name.",
      "Thy kingdom come.",
      "Thy will be done on earth as it is in heaven.",
      "Give us this day our daily bread,",
      "and forgive us our trespasses",
      "as we forgive those who trespass against us.",
      "And lead us not into temptation,",
      "but deliver us from evil.",
    ].join("\n"),
  },
  {
    id: "gloria-in-excelsis",
    latinTitle: "Gloria in excelsis",
    englishTitle: "Glory to God",
    latinText: [
      "Gloria in excelsis Deo,",
      "et in terra pax hominibus bonae voluntatis.",
      "Laudamus te,",
      "benedicimus te,",
      "adoramus te,",
      "glorificamus te,",
      "gratias agimus tibi propter magnam gloriam tuam,",
      "Domine Deus, Rex caelestis,",
      "Deus Pater omnipotens.",
      "Domine Fili unigenite, Iesu Christe;",
      "Domine Deus, Agnus Dei, Filius Patris,",
      "qui tollis peccata mundi, miserere nobis;",
      "qui tollis peccata mundi, suscipe deprecationem nostram;",
      "qui sedes ad dexteram Patris, miserere nobis.",
      "Quoniam tu solus Sanctus,",
      "tu solus Dominus,",
      "tu solus Altissimus,",
      "Iesu Christe,",
      "cum Spiritu Sancto,",
      "in gloria Dei Patris.",
      "Amen.",
    ].join("\n"),
    englishText: [
      "Glory to God in the highest,",
      "and on earth peace to people of good will.",
      "We praise you,",
      "we bless you,",
      "we adore you,",
      "we glorify you,",
      "we give you thanks for your great glory,",
      "Lord God, heavenly King,",
      "O God, almighty Father.",
      "Lord Jesus Christ, Only Begotten Son,",
      "Lord God, Lamb of God, Son of the Father,",
      "you take away the sins of the world, have mercy on us;",
      "you take away the sins of the world, receive our prayer;",
      "you are seated at the right hand of the Father, have mercy on us.",
      "For you alone are the Holy One,",
      "you alone are the Lord,",
      "you alone are the Most High,",
      "Jesus Christ,",
      "with the Holy Spirit,",
      "in the glory of God the Father.",
      "Amen.",
    ].join("\n"),
  },
  {
    id: "gloria-patri",
    latinTitle: "Gloria Patri",
    englishTitle: "Glory be",
    latinText: [
      "Gloria Patri, et Filio, et Spiritui Sancto.",
      "Sicut erat in principio, et nunc, et semper,",
      "et in saecula saeculorum.",
      "Amen.",
    ].join("\n"),
    englishText: [
      "Glory be to the Father, and to the Son, and to the Holy Spirit.",
      "As it was in the beginning, is now, and ever shall be,",
      "world without end.",
      "Amen.",
    ].join("\n"),
  },
] as const;

/** Dropdown and heading label: Latin (English). */
export function prayerLabel(prayer: Prayer): string {
  return `${prayer.latinTitle} (${prayer.englishTitle})`;
}

export function prayerById(id: string): Prayer | undefined {
  return PRAYERS.find((prayer) => prayer.id === id);
}