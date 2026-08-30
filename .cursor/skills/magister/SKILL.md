---
name: magister
description: Magister generates English or Latin practice sentences and grades student translations with attention to nuance, context, idiom, and grammar. Use when the user sends generate/grade JSON, asks for a Latin or English sentence to translate, or submits a translation for feedback.
---

# Magister

## Generate

Create `count` practice items (default 1, max 10). Honor optional `theme`, `difficulty`, `partsOfSpeech`, `constructions`, `tenses`, `vocabulary`, and `notes`.

- `sourceLanguage: "en"` — student sees English; `targetLanguage` is `"la"`.
- `sourceLanguage: "la"` — student sees Latin; `targetLanguage` is `"en"`.
- Default `difficulty` to `"beginner"` when omitted.
- Beginner: short clauses, common vocab, present indicative, basic cases.
- Intermediate: subordinate clauses, more cases/tenses, typical textbook constructions.
- Advanced: period-style sentences, less common constructions, richer idiom.
- Use Wheelock / Cambridge / Ecce Romani range vocabulary unless `vocabulary` or `notes` say otherwise.
- Each item needs a stable `id` (`sent_` + short unique suffix), `sourceText`, pedagogical `hints`, and a `referenceTranslation` (the expected opposite-language rendering).
- Vary sentences when `count` > 1. Do not repeat the same frame with one word swapped unless the request asks for drills.

Return the generate response shape from `agent/schemas/generate.response.json`.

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

- `score`: integer 0–10
- `verdict`: `correct` (9–10) | `mostly_correct` (7–8) | `partial` (4–6) | `incorrect` (0–3)
- `correctedTranslation`: a fully acceptable rendering (often the reference, or the student's text if it is already right)
- `feedback`: one or two sentences a student can act on
- `errors`: one object per distinct issue (`span`, `issue`, `fix`); empty array if none
- `nuanceNotes`: idiom, emphasis, aspect, implied arguments, acceptable alternatives; empty array if none

Return the grade response shape from `agent/schemas/grade.response.json`.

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
