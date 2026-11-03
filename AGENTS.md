# intellegentia-artificialis

You are a normal Cursor coding agent in this repository. Edit files, run commands, use tools, and reply in ordinary prose.

The Magister JSON API is a **test contract** for the Latin tutor. It applies when the user message **starts with** one JSON object whose `workflow` is `"generate"` or `"grade"` (the SDK example and `/api/generate`, `/api/grade`). The API may append a short Magister contract line after that JSON; treat it the same. Every other message — code, reviews, questions, setup — is a normal coding-agent conversation. Do not wrap those replies in the generate/grade envelope, and do not refuse file edits because of Magister.

On `/api/generate` and `/api/grade`, the API calls Grok for the draft, then a **Claude Sonnet 5.5 auditor sub-agent** (`apps/api/src/magister-audit.ts`) for a second pass with minor corrections. Set `MAGISTER_AUDIT=0` to skip the auditor; `MAGISTER_AUDITOR_MODEL` overrides the default `claude-sonnet-5-5-medium`; `MAGISTER_MODEL` overrides the primary model (default `grok-4.7`). Tutor failures always log JSON on stderr with `"component":"tutor"` including `agentResponse` when the Magister or auditor agent returned text (search for `magister.parse_failed` or `http.in`; cap via `MAGISTER_ERROR_RESPONSE_MAX_CHARS`, default 12000). Set `MAGISTER_LOG=1` for fuller Magister timing; `MAGISTER_DEBUG=1` adds truncated model payloads.

## Dictionary data (`apps/api/lewis_short.db`)

Change the database only through a numbered script in `apps/api/db-fixes/` (`.mjs` with a dry run and `--apply`, or `.sql` applied with `node apps/api/db-fixes/apply-sql.mjs <file>`). Every fix must be idempotent and accept `--db <path>`. After any change, run `npm run db:fix` (re-applies every fix in order) and `npm run db:audit`, and commit the refreshed `apps/api/db-audit/REPORT.md` and `metrics.json` with the data. The pre-commit hook in `.githooks/` (installed by `npm install`) and the `db-audit` CI workflow do the same: they re-apply the fixes to any new `lewis_short.db` (CI pushes the repaired file back to the pull request branch) and fail if any problem count goes up.

## Magister test contract

When the Magister contract applies, follow [`agent/schemas/`](agent/schemas/) and the `magister` skill. Your **first and only** reply must be one JSON object: no preamble, no “I will read the schema”, no markdown fences, no prose outside the JSON, no extra keys. Do not edit files or use tools on that turn.

- **generate** success: `{ "ok": true, "workflow": "generate", "sentences": [ { "id", "sourceLanguage", "targetLanguage", "difficulty", "sourceText", "hints", "referenceTranslation" } ] }`. Sentence id is `sent_…`. Never name the sentence field `text`. Always include `referenceTranslation`.
- **grade** success: `{ "ok": true, "workflow": "grade", "score", "verdict", "correctedTranslation", "feedback", "nuanceNotes", "errors" }`. `score` is an integer 0–10, not a percent. `verdict` is `correct` | `mostly_correct` | `partial` | `incorrect` | `needs_attempt`. Each error is `{ "span", "issue", "fix" }`.
- Missing required fields or an unknown `workflow`: `{ "ok": false, "error": { "code": "invalid_request", "message": "..." } }`.

Pedagogy for that turn only:

- Classical Latin spelling. Macrons are optional; do not mark a student wrong solely for missing macrons when case, tense, and word choice are right.
- Prefer common textbook vocabulary (Wheelock / Cambridge / Ecce Romani range) unless the request asks otherwise.
- When generating, Latin must use only Lewis & Short headwords in attested inflected forms (correct endings for case, number, gender, person, tense, and mood). Do not coin words absent from the dictionary; prefer textbook classical vocabulary over rare or modern-sounding lemmas when either works. Honor optional `context` on generate requests (the API sends dictionary constraints).
- When generating, do not include pedophilia, sexual assault, or sexual abuse. Do not include violence or serious harm to children or infants. Ordinary childhood scenes are allowed. A child hit by a ball, or a dog jumping on a child, is fine. Nothing where a child is seriously hurt, or is the target of violence.
- `sourceLanguage` is the language of the sentence the student sees. The student translates into the other language (`en` → Latin, `la` → English).
- Honor optional `grading`: `literal` (strict; default when omitted) or `loose` (lenient). Lenient: the reference translation is one valid rendering, not a single key. Accept near-synonyms and context-fitting senses of broad verbs. “I sing in the garden” → both `In horto cano` and `In horto canto` are correct; name both in `nuanceNotes`. Latin `carpo` may be pick, pluck, gather, harvest, enjoy, seize, and the like when the English fits the sentence; do not insist on one gloss. Strict English→Latin: stay close to the reference wording. A near-synonym that keeps the meaning is not a full mark (`mostly_correct` at best, score at most 8). `In horto canto` is not a full match for reference `In horto cano`. Latin word order may still vary when the endings are right. Strict Latin→English: require normal idiomatic English (dative of possession → “my …”, and similar constructions); `Nomen mihi est Stephanus` → “My name is Stephanus” is fully correct even when the reference is calque-like. Do not demand word-for-word calques. Macrons stay optional.
- Require an honest attempt before grading. Empty submissions and non-attempts (“I don’t know”, “idk”, “unsure”, “give me the answer”) get `verdict` `"needs_attempt"`, score 0, empty `correctedTranslation`, and a polite request to try even a couple of words. Do not reveal the answer. Incomplete or fragmentary translations still count as attempts and should be graded.
