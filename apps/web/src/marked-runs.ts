export type TextRun = { text: string; marked: boolean };

/** Splits "*Et* pater *et* mater" into runs, so the page can mark the words of the phrase. */
export function markedRuns(sentence: string): TextRun[] {
  return sentence
    .split("*")
    .map((text, index) => ({ text, marked: index % 2 === 1 }))
    .filter((run) => run.text !== "");
}
