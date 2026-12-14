#!/usr/bin/env node
// Builds apps/api/tutor/.cursor/rules/magister.mdc from the root magister skill.
//
// The API's Cursor agents run with `tools: []`, so they cannot fetch a skill on
// demand. Only AGENTS.md and `alwaysApply: true` rules reach the model, so the
// tutor project carries the skill's rules as an always-applied rule instead.
//
// Usage: node scripts/sync-tutor-rules.mjs [--check]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
export const SKILL_PATH = join(repoRoot, ".cursor/skills/magister/SKILL.md");
export const TUTOR_RULE_PATH = join(repoRoot, "apps/api/tutor/.cursor/rules/magister.mdc");
export const LADDER_PATH = join(repoRoot, "apps/api/tutor/vocabulary-ladder.json");

/** The line in SKILL.md that the ladder's word lists replace in the built rule. */
export const LADDER_MARKER = "<!-- vocabulary-ladder -->";

const LEVEL_NAMES = { beginner: "Beginner", elementary: "Elementary", intermediate: "Intermediate", "upper-intermediate": "Upper intermediate", advanced: "Advanced" };

const HEADER = `---
description: Magister generate/grade rules for the Latin tutor API.
alwaysApply: true
---

<!-- Built from .cursor/skills/magister/SKILL.md by \`npm run tutor:sync\`. Edit the skill, not this file. -->

# Magister

Every message in this project is a Magister request (see \`AGENTS.md\`). Your **first and only** reply is **one JSON object** that matches the schema exactly. No preamble or plan. No markdown fences. No extra keys (\`text\`, \`correct\`, \`category\`, \`severity\`, \`message\` are not valid).

`;

/** The skill's rules: everything from its first "## Generate" heading on. */
export function skillRules(skill) {
  const start = skill.indexOf("\n## Generate");
  if (start < 0) throw new Error("magister SKILL.md has no '## Generate' section.");
  return skill.slice(start + 1);
}

export function readLadder() {
  return JSON.parse(readFileSync(LADDER_PATH, "utf8"));
}

/** The ladder as the system prompt shows it: units numbered across the whole ladder, by level. */
export function formatLadder(ladder) {
  const lines = [];
  let level = "";
  ladder.units.forEach((unit, index) => {
    if (unit.level !== level) {
      level = unit.level;
      if (lines.length > 0) lines.push("");
      lines.push(`**${LEVEL_NAMES[level] ?? level}**`, "");
    }
    lines.push(`${index + 1}. *${unit.title}* (${unit.topic}): ${unit.words.join(", ")}`);
  });
  return lines.join("\n");
}

export function buildTutorRule(skill, ladder = readLadder()) {
  const rules = skillRules(skill);
  if (!rules.includes(LADDER_MARKER)) throw new Error(`magister SKILL.md has no '${LADDER_MARKER}' line.`);
  return HEADER + rules.replace(LADDER_MARKER, formatLadder(ladder));
}

function main() {
  const expected = buildTutorRule(readFileSync(SKILL_PATH, "utf8"));
  if (process.argv.includes("--check")) {
    let current = "";
    try {
      current = readFileSync(TUTOR_RULE_PATH, "utf8");
    } catch {}
    if (current !== expected) {
      console.error(`${TUTOR_RULE_PATH} is out of date. Run: npm run tutor:sync`);
      process.exit(1);
    }
    return;
  }
  mkdirSync(dirname(TUTOR_RULE_PATH), { recursive: true });
  writeFileSync(TUTOR_RULE_PATH, expected);
  console.log(`Wrote ${TUTOR_RULE_PATH}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
