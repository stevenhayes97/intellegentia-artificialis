// Imported first by index.ts, so the redaction is in place before any other module logs.
import { installLogRedaction } from "./redact.ts";

installLogRedaction();
