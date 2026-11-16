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
] as const;

/** Dropdown and heading label: Latin (English). */
export function prayerLabel(prayer: Prayer): string {
  return `${prayer.latinTitle} (${prayer.englishTitle})`;
}

export function prayerById(id: string): Prayer | undefined {
  return PRAYERS.find((prayer) => prayer.id === id);
}