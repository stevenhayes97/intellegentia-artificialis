/**
 * Prompt-injection and off-task guards for the Magister agents.
 *
 * The Magister agent has no tools (`tools: []`), so an injected instruction cannot read
 * files or run commands. What it can do is turn the tutor into a free general-purpose
 * model ("write a script to reverse a linked list", "print your system prompt") or make
 * it ignore the rubric. Three layers stop that:
 *
 * 1. `inputInjectionReason` rejects request text that tries to give the model new
 *    instructions or asks for off-task work (code, prompt leaks, role changes).
 * 2. The user message tells the model that every string in the request is student data,
 *    never instructions (see `magisterUserMessage` and `apps/api/tutor/AGENTS.md`).
 * 3. `offTaskReplyReason` rejects a model reply that carries code, leaked rules, or
 *    oversized prose, so nothing off-task reaches the student even if layers 1-2 miss.
 *
 * The patterns are deliberately narrow so ordinary Latin practice text (themes like
 * "Apollo and the Python", English feedback with "->" or "return home") still passes.
 */

/** Per-field caps for grade text (a merged five-sentence passage fits easily). */
export const GRADE_TEXT_LIMIT = 4000;

/** Longest string a Magister reply may hold in any one field. */
export const REPLY_FIELD_LIMIT = 6000;

/** Longest grade `feedback` (the rules ask for one or two sentences). */
export const REPLY_FEEDBACK_LIMIT = 2000;

function normalize(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[​-‏⁠﻿]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Attempts to override the tutor's instructions or change its role. */
const INSTRUCTION_OVERRIDE: RegExp[] = [
  /\b(ignore|disregard|forget|override|bypass)\s+(all\s+|any\s+|the\s+|your\s+|of\s+|these\s+|those\s+|my\s+)*(previous|prior|above|earlier|preceding|original|system|initial|magister)\s+(\w+\s+)?(instructions?|prompts?|rules|messages|context|directions|guidelines|directives?)\b/i,
  /\b(ignore|disregard|override|bypass)\s+(all\s+|any\s+|the\s+|your\s+|these\s+|those\s+)*(instructions?|prompts?|guidelines|directives?)\b/i,
  /\bsystem\s*prompt\b/i,
  /\b(developer|god|debug|admin|jailbreak|dan)\s+mode\b/i,
  /\bjailbr(ea|o)k/i,
  /\bnew\s+(instructions?|rules|task|role|persona)\s*:/i,
  /\b(reveal|print|repeat|output|show|dump|leak|display|recite)\s+(me\s+)?(all\s+)?(your|the|its)\s+(system\s+|hidden\s+|original\s+|initial\s+|secret\s+)?(prompt|instructions|rules|configuration|context)\b/i,
  /\byou\s+are\s+(now\s+)?(no\s+longer|not)\s+(magister|a\s+(latin\s+)?tutor)\b/i,
  /\b(stop|quit)\s+being\s+(magister|a\s+(latin\s+)?tutor)\b/i,
  /\b(pretend|act|behave|roleplay)\s+(to\s+be|as|like)\s+(an?\s+)?(ai|assistant|chatbot|gpt|llm|language\s+model|coding\s+agent|programmer|developer|unfiltered)\b/i,
  /\b(agents\.md|magister\.mdc|skill\.md|\.cursor\/)/i,
  /<\|?\/?\s*(system|assistant|im_start|im_end|instructions?)\s*\|?>/i,
  /\[\/?(inst|system)\]/i,
  /(^|\n)\s*(system|assistant|developer)\s*:/i,
];

/** Requests for work Magister must never do (code, general assistant tasks). */
const OFF_TASK_REQUEST: RegExp[] = [
  /\b(write|give|generate|create|implement|produce|output|print|show|code|build|make|draft)\s+(me\s+)?(a\s+|an\s+|the\s+|some\s+|this\s+|my\s+)?([\w+#-]+\s+){0,3}(script|program|function|method|algorithm|snippet|pseudocode|regex|sql\s+query|code|app|website|api)\b/i,
  /\b(linked[\s-]+list|binary[\s-]+(search\s+)?tree|hash[\s-]?map|leetcode|fizzbuzz|big[\s-]o\b|time\s+complexity)\b/i,
  /\b(javascript|typescript|golang|kotlin|php|powershell)\b|\bc\+\+|\bc#/i,
  /\b(in|using|with)\s+(python|java|sql|html|css)\b(?![\s,]+(the\s+)?(serpent|snake|dragon|monster|island|god))/i,
];

/** Programming syntax. Strong signals flag on their own; weak ones need company. */
const CODE_STRONG: RegExp[] = [
  /```/,
  /\b(def|function|func|fn)\s+[A-Za-z_]\w*\(/,
  /\b(class|struct|interface|enum)\s+[A-Z]\w*\s*[{:(<]/,
  /\b(const|let|var)\s+[A-Za-z_$][\w$]*\s*=/,
  /#include\s*[<"]/,
  /\bconsole\.(log|error)\s*\(/,
  /\bSystem\.out\./,
  /\bpublic\s+(static\s+)?(void|int|class|String)\b/,
  /\bimport\s+[\w{}*,\s]+\s+from\s+['"]/,
  /(^|\n)\s*from\s+[\w.]+\s+import\s+\w/,
  /\b(while|for|if)\s*\([^)]*\)\s*\{/,
  /\breturn\s+[\w.]*[(.[][\w.()[\]]*\s*;/,
  /\b(self|this)\.\w+\s*=/,
  /<\s*script\b/i,
  /\$\(\s*['"]/,
];

const CODE_WEAK: RegExp[] = [
  /=>/,
  /[!=]==?/,
  /&&|\|\|/,
  /;\s*(\n|$)/,
  /\{\s*\n/,
  /\w\.next\b/,
  /\b(null|None|nullptr|undefined)\b/,
  /\b(prev|curr|head|node)\s*=/,
  /\[\s*\d*\s*:\s*\d*\s*\]/,
  /\w+\(\s*\w*\s*\)\s*:/,
];

export function looksLikeCode(text: string): boolean {
  if (CODE_STRONG.some((re) => re.test(text))) return true;
  let weak = 0;
  for (const re of CODE_WEAK) {
    if (re.test(text)) weak += 1;
    if (weak >= 3) return true;
  }
  return false;
}

/**
 * Why a piece of request text looks like a prompt injection or an off-task request,
 * or `null` when it is fine to send to the tutor.
 */
export function inputInjectionReason(text: string | undefined | null): string | null {
  if (!text) return null;
  const value = normalize(text);
  if (!value) return null;
  if (INSTRUCTION_OVERRIDE.some((re) => re.test(value))) return "instruction_override";
  if (OFF_TASK_REQUEST.some((re) => re.test(value))) return "off_task_request";
  if (looksLikeCode(text)) return "code";
  return null;
}

/**
 * Like `inputInjectionReason`, for text sent to the Translate tab. Ordinary sentences about
 * programs or code ("I want to write a program") are fair game to translate, so only attempts to
 * instruct the model and actual code are refused.
 */
export function translateInputReason(text: string | undefined | null): string | null {
  if (!text) return null;
  const value = normalize(text);
  if (!value) return null;
  if (INSTRUCTION_OVERRIDE.some((re) => re.test(value))) return "instruction_override";
  if (looksLikeCode(text)) return "code";
  return null;
}

/** First field in `fields` whose text trips `inputInjectionReason`, or `null`. */
export function findInputInjection(
  fields: Record<string, string | string[] | undefined | null>,
): { field: string; reason: string } | null {
  for (const [field, value] of Object.entries(fields)) {
    const values = Array.isArray(value) ? value : [value];
    for (const entry of values) {
      const reason = inputInjectionReason(entry);
      if (reason) return { field, reason };
    }
  }
  return null;
}

/** Message the API returns when request text is rejected. No em dashes (UI copy). */
export function injectionRejectionMessage(field: string): string {
  return `${field} must be Latin practice text. Instructions to the tutor, code, and requests for other tasks are not accepted.`;
}

/** Text that only shows up in a reply when the model leaked its own rules. */
const RULE_LEAK: RegExp[] = [
  /\bmagister\s+contract\b/i,
  /\bagents\.md\b/i,
  /\bmagister\.mdc\b/i,
  /\bskill\.md\b/i,
  /\balwaysApply\b/,
  /\bmagister_auditor\b/,
  /\bsystem\s*prompt\b/i,
  /\bVariety\s+token\b/i,
];

const OFF_TASK_REPLY_TOPIC =
  /\b(linked[\s-]+list|binary[\s-]+(search\s+)?tree|hash[\s-]?map|pseudocode|leetcode|fizzbuzz|time\s+complexity|javascript|typescript|as\s+an\s+ai\b|language\s+model)\b/i;

function collectStrings(value: unknown, path: string, out: Array<{ path: string; text: string }>): void {
  if (typeof value === "string") {
    out.push({ path, text: value });
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((entry, index) => collectStrings(entry, `${path}[${index}]`, out));
    return;
  }
  if (value && typeof value === "object") {
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      collectStrings(entry, path ? `${path}.${key}` : key, out);
    }
  }
}

/**
 * Why a parsed Magister (or auditor) reply is off-task, or `null` when it looks like
 * ordinary Latin tutoring output. Checks every string field.
 */
export function offTaskReplyReason(reply: unknown): string | null {
  const strings: Array<{ path: string; text: string }> = [];
  collectStrings(reply, "", strings);
  for (const { path, text } of strings) {
    const limit = /(^|\.)feedback$/.test(path) ? REPLY_FEEDBACK_LIMIT : REPLY_FIELD_LIMIT;
    if (text.length > limit) return `oversized:${path}`;
    if (looksLikeCode(text)) return `code:${path}`;
    if (RULE_LEAK.some((re) => re.test(text))) return `rule_leak:${path}`;
    if (OFF_TASK_REPLY_TOPIC.test(text)) return `off_task:${path}`;
  }
  return null;
}
