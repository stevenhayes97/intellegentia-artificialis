/** Everything the pages call the API with, one module per part of the site. */
export {
  ApiError,
  apiBase,
  clientFetchFailureDetail,
  REPORT_LIMIT_MESSAGE,
  reportClientFetchFailure,
  TUTOR_BUSY_MESSAGE,
  TUTOR_DAILY_LIMIT_MESSAGE,
} from "./api/client.ts";
export * from "./api/dictionary.ts";
export * from "./api/grade-report.ts";
export { prepareTutorProof } from "./api/paid-request.ts";
export * from "./api/translate.ts";
export { resumeTutorJobPolling, TutorRequestCancelled } from "./api/tutor-job.ts";
export * from "./api/tutor.ts";
export { readDefinitions, readGovernment, readPluralSenses, readTable } from "./api/word-readers.ts";
export type * from "./api/word-types.ts";
