import { CLIENT_REPORT_PATH } from "../client-report-path.ts";
import { isRecord } from "../json.ts";
import { formatRomanNumeral } from "../roman.ts";

/** What every API call shares: the base URL, the error a page can show, and failure reports for our own logs. */

export const RATE_LIMIT_MESSAGE = `Try again in ${formatRomanNumeral(60)} seconds, since you have reached your current cap.`;
/** The API's hourly ceiling on paid tutor calls for all users (not this browser's per-minute cap). */
export const TUTOR_BUSY_MESSAGE = "The tutor has reached its hourly limit for everyone. Try again later.";
/** The API's daily ceiling on paid tutor calls for all users. */
export const TUTOR_DAILY_LIMIT_MESSAGE = "The tutor has reached its daily limit for everyone. Try again later.";
/** The API's daily ceiling on grading reports filed from the app for all users. */
export const REPORT_LIMIT_MESSAGE = "The daily limit for grading reports has been reached. Try again later.";
export const GENERIC_TUTOR_UNAVAILABLE = "The tutor is temporarily unavailable. Try again in a moment.";
export const GENERIC_TUTOR_OFFLINE = "Could not reach the tutor.";
export const GENERIC_DICTIONARY_UNAVAILABLE = "The dictionary is temporarily unavailable.";

export class ApiError extends Error {
  /** HTTP status of the failed response, when there was one. */
  readonly status: number | null;

  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function apiBase(): string {
  const raw = window.API_URL?.trim();
  if (raw === "") {
    return window.location.origin.replace(/\/+$/, "");
  }
  if (raw) {
    return raw.replace(/\/+$/, "");
  }
  return "http://localhost:3000";
}

/** Diagnostics for Railway web logs; never shown in the UI. */
export function clientFetchFailureDetail(path: string, cause: unknown): string {
  const pageHost = typeof window.location?.hostname === "string" ? window.location.hostname : "";
  const pageIsLocal = pageHost === "localhost" || pageHost === "127.0.0.1";
  const pageOrigin = typeof window.location?.origin === "string" ? window.location.origin : null;
  const base = apiBase();
  let apiHost = "";
  try {
    apiHost = new URL(base).hostname;
  } catch {
    apiHost = base;
  }
  const crossHost = !pageIsLocal && apiHost && pageHost !== apiHost;
  const causeText = cause instanceof Error ? cause.message : String(cause);
  return JSON.stringify({
    path,
    apiBase: base,
    pageOrigin,
    crossHost,
    cause: causeText,
  });
}

export function reportClientFetchFailure(path: string, cause: unknown): void {
  const detail = clientFetchFailureDetail(path, cause);
  try {
    const pageOrigin = typeof window.location?.origin === "string" ? window.location.origin.replace(/\/+$/, "") : "";
    if (!pageOrigin) {
      console.error("[tutor] fetch failed", detail);
      return;
    }
    void fetch(`${pageOrigin}${CLIENT_REPORT_PATH}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "fetch_failed",
        path,
        pageOrigin,
        apiBase: apiBase(),
        detail,
      }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Best-effort logging only.
  }
  console.error("[tutor] fetch failed", detail);
}

/** The API's own error code and message, when the body carries them. */
export function apiErrorOf(data: unknown): { code?: unknown; message?: unknown } {
  return isRecord(data) && isRecord(data.error) ? data.error : {};
}

/** The API's explanation of a request it calls invalid; `fallback` for any other error. */
export function invalidRequestMessage(data: unknown, fallback: string): string {
  const { code, message } = apiErrorOf(data);
  return (code === "invalid_request" && typeof message === "string" && message.trim()) || fallback;
}

export function userFacingHttpError(data: unknown, status: number, generic: string): string {
  return status === 400 ? invalidRequestMessage(data, generic) : generic;
}

export function saysNotOk(data: unknown): boolean {
  return isRecord(data) && data.ok === false;
}

/** Per-browser cap by default; a shared ceiling for everyone when the API names one. */
export async function rateLimitMessage(response: Response): Promise<string> {
  try {
    const { code } = apiErrorOf(await response.json());
    if (code === "tutor_busy") return TUTOR_BUSY_MESSAGE;
    if (code === "tutor_daily_limit") return TUTOR_DAILY_LIMIT_MESSAGE;
    if (code === "report_limit") return REPORT_LIMIT_MESSAGE;
  } catch {
    // Per-IP limits answer in plain text.
  }
  return RATE_LIMIT_MESSAGE;
}

/** One request for JSON. Throws an ApiError when the API is unreachable, over a limit, or not answering in JSON. */
export async function fetchJson(
  path: string,
  init: RequestInit,
  offlineMessage: string,
  invalidMessage: string,
): Promise<{ response: Response; data: unknown }> {
  let response: Response;
  try {
    response = await fetch(`${apiBase()}${path}`, init);
  } catch (err) {
    reportClientFetchFailure(path, err);
    throw new ApiError(offlineMessage);
  }

  if (response.status === 429) throw new ApiError(await rateLimitMessage(response));

  try {
    return { response, data: await response.json() };
  } catch {
    reportClientFetchFailure(path, "response_not_json");
    throw new ApiError(invalidMessage);
  }
}

/** Like fetchJson, but an answer that reports a failure throws too, with a message a page can show. */
export async function requestJson(
  path: string,
  init: RequestInit,
  offlineMessage: string,
  invalidMessage = GENERIC_TUTOR_UNAVAILABLE,
): Promise<unknown> {
  const { response, data } = await fetchJson(path, init, offlineMessage, invalidMessage);
  if (!response.ok || saysNotOk(data)) {
    throw new ApiError(userFacingHttpError(data, response.status, invalidMessage), response.status);
  }
  return data;
}
