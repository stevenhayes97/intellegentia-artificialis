import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";

// Keeps the docs in step with the developer skills (.claude/skills/) and agents (.claude/agents/ and
// .cursor/agents/), so new ones can be added safely: .claude/skills/README.md and the root README.md
// (for people), and AGENTS.md and CLAUDE.md (for agents).

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const skillsDir = join(repoRoot, ".claude/skills");

type Skill = { name: string; path: string; frontMatter: Record<string, string> };

function read(path: string): string {
  return readFileSync(path, "utf8");
}

/** Top-level keys of a file's YAML front matter. Folded (`>-`) and literal (`|`) values are joined into one line. */
function frontMatter(text: string): Record<string, string> {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!match) return {};
  const out: Record<string, string> = {};
  let key: string | null = null;
  for (const line of match[1].split("\n")) {
    const top = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
    if (top) {
      key = top[1];
      out[key] = /^[>|][-+]?$/.test(top[2]) ? "" : top[2].trim();
    } else if (key && /^\s+\S/.test(line) && !/^\s+-\s/.test(line)) {
      out[key] = `${out[key]} ${line.trim()}`.trim();
    }
  }
  return out;
}

const skills: Skill[] = readdirSync(skillsDir)
  .filter((name) => statSync(join(skillsDir, name)).isDirectory())
  .map((name) => {
    const path = `.claude/skills/${name}/SKILL.md`;
    const abs = join(repoRoot, path);
    return { name, path, frontMatter: existsSync(abs) ? frontMatter(read(abs)) : {} };
  });

/** Every `.claude/skills/<name>/SKILL.md` path named in a text. */
const SKILL_PATH = /\.claude\/skills\/[a-z0-9-]+\/SKILL\.md/g;

type Agent = { name: string; path: string; frontMatter: Record<string, string> };

const agents: Agent[] = [".claude/agents", ".cursor/agents"].flatMap((dir) =>
  readdirSync(join(repoRoot, dir))
    .filter((file) => file.endsWith(".md"))
    .map((file) => {
      const path = `${dir}/${file}`;
      return { name: file.slice(0, -".md".length), path, frontMatter: frontMatter(read(join(repoRoot, path))) };
    }),
);

/** Every `.claude/agents/<name>.md` or `.cursor/agents/<name>.md` path named in a text. */
const AGENT_PATH = /\.(?:claude|cursor)\/agents\/[a-z0-9-]+\.md/g;

/** One "## " section of a file, from its heading to the next "## " heading. */
function sectionOf(file: string, heading: string): string {
  const text = `\n${read(join(repoRoot, file))}`;
  const start = text.indexOf(`\n## ${heading}\n`);
  assert.ok(start >= 0, `${file} has no "## ${heading}" section`);
  const next = text.indexOf("\n## ", start + 1);
  return text.slice(start, next < 0 ? undefined : next);
}

/** The "Developer skills" section of the root AGENTS.md. */
const agentsSection = () => sectionOf("AGENTS.md", "Developer skills");

/** The README section for one skill: from its "## `/name`" heading to the next "## " heading. */
function readmeSection(readme: string, name: string): string | null {
  const lines = readme.split("\n");
  const start = lines.findIndex((line) => line.trim() === `## \`/${name}\``);
  if (start < 0) return null;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => line.startsWith("## "));
  return rest.slice(0, end < 0 ? undefined : end).join("\n");
}

describe("developer skills (.claude/skills)", () => {
  // Checks that skills are still found, so a moved folder can't make the other checks pass by finding nothing.
  it("finds the skills", () => {
    assert.ok(skills.length > 0, "no skills found in .claude/skills");
  });

  // Checks that every skill folder has a SKILL.md whose name matches the folder, plus a description.
  // Claude Code loads a skill from <folder>/SKILL.md and uses the name as the slash command; a mismatch or missing file drops it silently.
  for (const s of skills) {
    it(`${s.path} has a matching name and a description`, () => {
      assert.ok(existsSync(join(repoRoot, s.path)), `${s.path} is missing (every folder in .claude/skills needs one)`);
      assert.equal(s.frontMatter.name, s.name, `${s.path}: front matter "name" must be "${s.name}"`);
      assert.match(s.name, /^[a-z0-9]+(-[a-z0-9]+)*$/, `${s.path}: name must be lowercase words joined by hyphens`);
      assert.ok(
        (s.frontMatter.description ?? "").length >= 20,
        `${s.path}: needs a description saying what it does and when`,
      );
    });
  }

  // Checks that disable-model-invocation, when set, is a real boolean: a typo would let Claude start a user-only skill by itself.
  it("only uses true or false for disable-model-invocation", () => {
    for (const s of skills) {
      const value = s.frontMatter["disable-model-invocation"];
      if (value !== undefined)
        assert.match(value, /^(true|false)$/, `${s.path}: disable-model-invocation is "${value}"`);
    }
  });
});

describe("skills README (.claude/skills/README.md)", () => {
  const readme = read(join(skillsDir, "README.md"));

  for (const s of skills) {
    // Checks that each skill has an index row and its own section in the shared layout, so people can find out what a new skill does.
    it(`documents /${s.name}`, () => {
      assert.ok(readme.includes(`| [\`/${s.name}\`](#${s.name}) |`), `README index has no row for /${s.name}`);
      const section = readmeSection(readme, s.name);
      assert.ok(section, `README has no "## \`/${s.name}\`" section`);
      for (const part of ["**Started by:**", "**Changes:**", "### How to use it", "### What it does", "### Files"]) {
        assert.ok(section.includes(part), `README section for /${s.name} is missing "${part}"`);
      }
      assert.ok(
        section.includes(`${s.name}/SKILL.md`),
        `README section for /${s.name} should list ${s.name}/SKILL.md under Files`,
      );
    });

    // Checks that the README tells people the truth about who can start the skill.
    it(`says who can start /${s.name}`, () => {
      const userOnly = s.frontMatter["disable-model-invocation"] === "true";
      const startedBy = /\*\*Started by:\*\*([^\n]*)/.exec(readmeSection(readme, s.name) ?? "")?.[1] ?? "";
      assert.equal(
        /you only/i.test(startedBy),
        userOnly,
        `/${s.name}: "Started by" should ${userOnly ? "" : "not "}say "you only"`,
      );
      const row = readme.split("\n").find((line) => line.startsWith(`| [\`/${s.name}\`]`)) ?? "";
      assert.equal(
        /\| You only \|/.test(row),
        userOnly,
        `/${s.name}: index row should ${userOnly ? "" : "not "}say "You only"`,
      );
    });
  }

  // Checks that the README has no section, index row, or path for a skill that no longer exists.
  it("names no removed skills", () => {
    const names = new Set(skills.map((s) => s.name));
    for (const m of readme.matchAll(/^## `\/([a-z0-9-]+)`$/gm))
      assert.ok(names.has(m[1]), `README section for unknown skill /${m[1]}`);
    for (const m of readme.matchAll(/^\| \[`\/([a-z0-9-]+)`\]/gm))
      assert.ok(names.has(m[1]), `README index row for unknown skill /${m[1]}`);
    for (const m of readme.matchAll(SKILL_PATH))
      assert.ok(existsSync(join(repoRoot, m[0])), `README names ${m[0]}, which does not exist`);
  });
});

describe('AGENTS.md "Developer skills"', () => {
  // Checks that agents get a summary and the file path of every skill, including ones added later.
  for (const s of skills) {
    it(`covers ${s.path}`, () => {
      assert.ok(agentsSection().includes(`\`${s.path}\``), `AGENTS.md "Developer skills" should name \`${s.path}\``);
    });
  }

  // Checks that AGENTS.md and CLAUDE.md point to no skill that has been removed or renamed.
  it("names no removed skills", () => {
    for (const file of ["AGENTS.md", "CLAUDE.md"]) {
      for (const m of read(join(repoRoot, file)).matchAll(SKILL_PATH)) {
        assert.ok(existsSync(join(repoRoot, m[0])), `${file} names ${m[0]}, which does not exist`);
      }
    }
  });
});

describe("developer agents (.claude/agents, .cursor/agents)", () => {
  // Checks that agents are still found in both folders, so a moved folder can't make the other checks pass by finding nothing.
  it("finds the agents", () => {
    for (const dir of [".claude/agents/", ".cursor/agents/"])
      assert.ok(
        agents.some((a) => a.path.startsWith(dir)),
        `no agents found in ${dir}`,
      );
  });

  for (const a of agents) {
    // Checks that the name an agent is started by matches its file, and that it says what it is for.
    it(`${a.path} has a matching name and a description`, () => {
      assert.equal(a.frontMatter.name, a.name, `${a.path}: front matter "name" must be "${a.name}"`);
      assert.ok((a.frontMatter.description ?? "").length >= 20, `${a.path}: needs a description`);
    });

    // Checks that each agent is covered in every guide, so people and agents can find out what it does.
    it(`${a.path} is documented`, () => {
      assert.ok(
        sectionOf("AGENTS.md", "Developer agents").includes(`- \`${a.name}\` (\`${a.path}\``),
        `AGENTS.md "Developer agents" has no bullet for ${a.name} with its path`,
      );
      assert.ok(
        sectionOf(".claude/skills/README.md", "Subagents").includes(`\n| \`${a.name}\` |`),
        `.claude/skills/README.md "Subagents" has no row for ${a.name}`,
      );
      assert.ok(
        sectionOf("CLAUDE.md", "Subagents").includes(`\`${a.name}\``),
        `CLAUDE.md "Subagents" does not name ${a.name}`,
      );
    });
  }

  // Checks that no guide points to an agent that has been removed or renamed.
  it("names no removed agents", () => {
    const names = new Set(agents.map((a) => a.name));
    for (const file of ["AGENTS.md", "CLAUDE.md", "README.md", ".claude/skills/README.md"]) {
      for (const m of read(join(repoRoot, file)).matchAll(AGENT_PATH))
        assert.ok(existsSync(join(repoRoot, m[0])), `${file} names ${m[0]}, which does not exist`);
    }
    for (const m of sectionOf("AGENTS.md", "Developer agents").matchAll(/^- `([a-z0-9-]+)`/gm))
      assert.ok(names.has(m[1]), `AGENTS.md has a bullet for unknown agent ${m[1]}`);
    for (const m of sectionOf(".claude/skills/README.md", "Subagents").matchAll(/^\| `([a-z0-9-]+)` \|/gm))
      assert.ok(names.has(m[1]), `.claude/skills/README.md has a row for unknown agent ${m[1]}`);
  });
});

describe('root README.md "Claude Code skills and agents"', () => {
  const section = () => sectionOf("README.md", "Claude Code skills and agents");

  // Checks that the project's front page lists every skill and agent.
  for (const name of [...skills.map((s) => `/${s.name}`), ...agents.map((a) => a.name)]) {
    it(`names ${name}`, () => {
      assert.ok(section().includes(`\`${name}\``), `README.md does not name \`${name}\``);
    });
  }

  // Checks that it lists no skill or agent that is gone. Paths and file names in backticks are not matched.
  it("names no removed skills or agents", () => {
    const known = new Set([...skills.map((s) => `/${s.name}`), ...agents.map((a) => a.name)]);
    for (const m of section().matchAll(/`(\/?[a-z0-9-]+)`/g))
      assert.ok(known.has(m[1]), `README.md names unknown skill or agent ${m[1]}`);
  });
});
