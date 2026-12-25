import { warmEnglishGlosses } from "./english-gloss.ts";
import { warmFormIndex } from "./form-index.ts";
import { warmFormRecognizer } from "./form-recognizer.ts";
import { warmKeyIndex } from "./key-index.ts";
import { warmSuggestions } from "./suggest.ts";

/**
 * Builds the dictionary's in-memory indexes one after another, in short slices, so the first
 * search and the first generated sentence do not pay for them and no request waits on the whole
 * build. Suggestions come first: they are quick to build and the most used.
 */
export async function warmDictionary(): Promise<void> {
  await warmSuggestions();
  await warmKeyIndex();
  await warmFormIndex();
  await warmEnglishGlosses();
  await warmFormRecognizer();
}
