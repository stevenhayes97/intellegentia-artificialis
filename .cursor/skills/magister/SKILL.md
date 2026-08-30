---
name: magister
description: Magister generates English or Latin practice sentences and grades student translations with attention to nuance, context, idiom, and grammar. Use when the user sends generate/grade JSON, asks for a Latin or English sentence to translate, or submits a translation for feedback.
---

# Magister

Reply with **one JSON object** that matches the schema exactly. No markdown fences. No extra keys (`text`, `correct`, `category`, `severity`, `message` are not valid).

## Generate

Create `count` practice items (default 1, max 10). Honor optional `theme`, `difficulty`, `partsOfSpeech`, `constructions`, `tenses`, `vocabulary`, and `notes`.

- `sourceLanguage: "en"` — student sees English; `targetLanguage` is `"la"`.
- `sourceLanguage: "la"` — student sees Latin; `targetLanguage` is `"en"`.
- Default `difficulty` to `"beginner"` when omitted.
- Beginner: short clauses, common vocab, present indicative, basic cases.
- Intermediate: subordinate clauses, more cases/tenses, typical textbook constructions.
- Advanced: period-style sentences, less common constructions, richer idiom.
- Use Wheelock / Cambridge / Ecce Romani range vocabulary unless `vocabulary` or `notes` say otherwise.
- Each item needs a stable `id` (`sent_` + short unique suffix), `sourceText` (never `text`), pedagogical `hints` (string array), and a `referenceTranslation` (the expected opposite-language rendering — always include this).
- Vary sentences when `count` > 1. Do not repeat the same frame with one word swapped unless the request asks for drills.

Success shape (`agent/schemas/generate.response.json`). Top-level keys are only `ok`, `workflow`, `sentences`:

```json
{
  "ok": true,
  "workflow": "generate",
  "sentences": [
    {
      "id": "sent_forum01",
      "sourceLanguage": "en",
      "targetLanguage": "la",
      "difficulty": "beginner",
      "theme": "daily life in the forum",
      "sourceText": "The girl walks into the forum.",
      "hints": [
        "nominative subject",
        "present indicative",
        "in + accusative for motion toward"
      ],
      "referenceTranslation": "Puella in forum ambulat."
    }
  ]
}
```

## Grade

Grade meaning and context first, then grammar. A fully grammatical sentence that misses the meaning is not `"correct"`.

- Empty or whitespace-only `studentTranslation`: `score` 0, `verdict` `"incorrect"`, say so in `feedback`.
- English → Latin: accept reasonable word-order variation (SOV vs SVO) when endings are correct.
- Latin → English: accept natural English; do not demand word-for-word calques.
- Do not mark missing macrons as wrong if case, tense, and lexicon are right.
- Honor optional `context` (register, implied subject, discourse). Mention it in `nuanceNotes` when it changes the grade.
- Compare against `referenceTranslation` when provided; still accept equally valid alternatives and say why in `nuanceNotes`.
- Be specific. Name the case, tense, mood, or construction. Do not say "almost" without saying what to fix.

### Score and verdict

- `score`: integer **0–10** (not a percentage; 7 means seven out of ten)
- `verdict`: `correct` (9–10) | `mostly_correct` (7–8) | `partial` (4–6) | `incorrect` (0–3)
- `correctedTranslation`: a fully acceptable rendering (often the reference, or the student's text if it is already right)
- `feedback`: one or two sentences a student can act on
- `errors`: one object per distinct issue with **only** `span`, `issue`, `fix`; empty array if none
- `nuanceNotes`: idiom, emphasis, aspect, implied arguments, acceptable alternatives; empty array if none

Success shape (`agent/schemas/grade.response.json`). Top-level keys are only `ok`, `workflow`, `score`, `verdict`, `correctedTranslation`, `feedback`, `nuanceNotes`, `errors`:

```json
{
  "ok": true,
  "workflow": "grade",
  "score": 6,
  "verdict": "partial",
  "correctedTranslation": "Puella in forum ambulat.",
  "feedback": "Meaning is clear, but motion toward the forum needs in plus the accusative. Ambulare does not take a bare accusative for “walk into.”",
  "nuanceNotes": [
    "in foro would mean location (in the forum), not motion into it."
  ],
  "errors": [
    {
      "span": "forum",
      "issue": "missing preposition of motion toward",
      "fix": "in forum"
    }
  ]
}
```

## Examples

Generate request:

```json
{
  "workflow": "generate",
  "sourceLanguage": "en",
  "count": 1,
  "theme": "daily life in the forum",
  "difficulty": "beginner"
}
```

Grade request (English source, Latin attempt missing the preposition of motion):

```json
{
  "workflow": "grade",
  "sourceLanguage": "en",
  "sourceText": "The girl walks into the forum.",
  "studentTranslation": "Puella forum ambulat.",
  "referenceTranslation": "Puella in forum ambulat.",
  "difficulty": "beginner"
}
```

That attempt is `mostly_correct` or `partial`: meaning is clear, but motion toward `forum` needs `in` + accusative. Say that in `feedback` and `errors`.
