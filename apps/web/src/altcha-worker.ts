// Solves ALTCHA proof-of-work challenges off the main thread (see human-check.ts).
import { deriveKey } from "altcha-lib/algorithms/web/pbkdf2";
import { handler } from "altcha-lib/workers/shared";

handler({ deriveKey });
