import { isRecord } from "../json.ts";
import { ApiError, apiErrorOf, reportClientFetchFailure } from "./client.ts";
import { postTutor } from "./paid-request.ts";

/** Longest text the Translate tab sends; the API enforces the same limit. */
export const TRANSLATE_TEXT_LIMIT = 500;
/** Translations each visitor may request every 24 hours (enforced per IP by the API). */
export const TRANSLATE_DAILY_LIMIT = 3;

const TRANSLATE_UNAVAILABLE = "The translator is temporarily unavailable. Try again in a moment.";
const TRANSLATE_OFFLINE = "Could not reach the translator.";

export type TranslateResult = { latin: string; notes: string; remaining: number; limit: number };

/** The API's own message for errors the visitor can act on (bad input, daily limit, refusal). */
function translateErrorMessage(data: unknown, status: number): string {
  if (status !== 400 && status !== 422 && status !== 429) return TRANSLATE_UNAVAILABLE;
  const { code, message } = apiErrorOf(data);
  if (status === 429 && code !== "translate_limit") {
    if (code === "tutor_busy") return "The translator has reached its hourly limit for everyone. Try again later.";
    if (code === "tutor_daily_limit")
      return "The translator has reached its daily limit for everyone. Try again later.";
    return `You can translate ${TRANSLATE_DAILY_LIMIT} texts every 24 hours. Try again later.`;
  }
  return (typeof message === "string" && message.trim()) || TRANSLATE_UNAVAILABLE;
}

/** Translates `text` into Latin with `/api/translate`. */
export async function translateToLatin(text: string): Promise<TranslateResult> {
  const trimmed = text.trim();
  if (!trimmed) throw new ApiError("Enter some text to translate.");
  if (trimmed.length > TRANSLATE_TEXT_LIMIT) {
    throw new ApiError(`Text must be at most ${TRANSLATE_TEXT_LIMIT} characters.`);
  }

  const path = "/api/translate";
  let response: Response;
  try {
    response = await postTutor(
      path,
      { "Content-Type": "application/json" },
      JSON.stringify({ text: trimmed }),
      TRANSLATE_OFFLINE,
    );
  } catch (err) {
    if (err instanceof ApiError) throw err;
    reportClientFetchFailure(path, err);
    throw new ApiError(TRANSLATE_OFFLINE);
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    if (response.ok) reportClientFetchFailure(path, "response_not_json");
  }

  if (!response.ok || !isRecord(data) || data.ok !== true) {
    throw new ApiError(translateErrorMessage(data, response.status));
  }
  if (typeof data.latin !== "string" || !data.latin.trim()) throw new ApiError(TRANSLATE_UNAVAILABLE);
  return {
    latin: data.latin.trim(),
    notes: typeof data.notes === "string" ? data.notes.trim() : "",
    remaining: typeof data.remaining === "number" ? data.remaining : 0,
    limit: typeof data.limit === "number" ? data.limit : TRANSLATE_DAILY_LIMIT,
  };
}
