import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { itemAround, skillFor } from "../../../.claude/skills/latin-routes.mjs";

// The split between the two accuracy skills: /cicero (classical Latin, Roman history) and
// /jerome (Church Latin, Christian history). See .claude/skills/latin-routes.mjs.

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const HISTORY = "apps/web/src/roman-history.ts";
const PHRASES = "apps/api/src/phrases.ts";

/** The skill for the item around the one line of a file that contains `needle`. */
function route(path: string, needle: string): string {
  const lines = readFileSync(join(repoRoot, path), "utf8").split("\n");
  const at = lines.findIndex((line) => line.includes(needle));
  assert.ok(at >= 0, `${path} has no line with ${needle}`);
  return skillFor(path, itemAround(lines, at));
}

describe("which accuracy skill checks what", () => {
  // Checks that Church files go to Jerome whole, and dictionary data stays with Cicero even when it mentions the Church.
  it("routes whole files", () => {
    assert.equal(skillFor("apps/web/src/prayers.ts", 'id: "x",'), "jerome");
    assert.equal(skillFor("apps/web/src/liturgical-calendar.ts", "x"), "jerome");
    assert.equal(skillFor("apps/web/src/popes.ts", 'name: "Linus",'), "jerome");
    // Artwork is Jerome's whatever it shows, pagan statues included.
    assert.equal(skillFor("apps/web/src/feast-art.ts", 'title: "x",'), "jerome");
    assert.equal(skillFor("apps/web/images/SOURCES.md", "Athena Giustiniani"), "jerome");
    assert.equal(skillFor("apps/web/src/assets/feasts/holy-family-giorgione.jpg", ""), "jerome");
    assert.equal(skillFor("apps/api/db-fixes/0099-x.sql", "a Christian church"), "cicero");
    assert.equal(skillFor("apps/web/src/grammar.ts", "the ablative"), "cicero");
  });

  // Checks that an item is judged whole: a changed name or reign line follows the description below it.
  it("splits the History page item by item", () => {
    for (const name of ["Constantine I", "Diocletian", "Julian", "Theodosius I", "Maximinus Daia", "Marcian"])
      assert.equal(route(HISTORY, `name: "${name}"`), "jerome", name);
    for (const name of ["Trajan", "Constantine II", "Jovian", "Honorius"])
      assert.equal(route(HISTORY, `name: "${name}"`), "cicero", name);
    assert.equal(route(HISTORY, 'latin: "pontifex maximus"'), "cicero");
    // Its text says "council of war", which is no Church council.
    assert.equal(route(HISTORY, 'latin: "prīmus pīlus"'), "cicero");
  });

  // Checks that every era and council of the Christian history section goes to Jerome.
  it("routes the ecumenical councils to Jerome", () => {
    const lines = readFileSync(join(repoRoot, HISTORY), "utf8").split("\n");
    const start = lines.findIndex((line) => line.startsWith("export const COUNCIL_ERAS"));
    const items = lines.flatMap((line, i) => (i > start && /^\s+(id|latin): "/.test(line) ? [i] : []));
    const councils = items.filter((i) => lines[i].includes("Concilium"));
    assert.equal(councils.length, 21);
    const eras = items.filter((i) => /"(first-millennium|middle-ages|modern)"/.test(lines[i]));
    assert.equal(eras.length, 3);
    for (const i of [...eras, ...councils]) assert.equal(skillFor(HISTORY, itemAround(lines, i)), "jerome", lines[i]);
  });

  // Checks that a motto follows the source named in the comment above it.
  it("splits the mottos by their source", () => {
    assert.equal(route(PHRASES, "Surge et ambulā"), "jerome");
    assert.equal(route(PHRASES, "Perge modo!"), "cicero");
    assert.equal(route(PHRASES, "Tū nē cēde malīs"), "cicero");
  });

  // Checks that Church Latin among the grader's word sets reaches Jerome, and the rest stays with Cicero.
  it("splits the grader's word sets", () => {
    const wordSets = "apps/api/src/lexical-sets.ts";
    assert.equal(skillFor(wordSets, 'graderHint: "In the Vulgate, accept either word."'), "jerome");
    assert.equal(route(wordSets, 'id: "et-que"'), "cicero");
  });
});

describe("the helper's scope for Jerome", () => {
  // Checks that the artwork lists' lines are printed, though none is Latin, and the pictures are named.
  it("shows the artwork lists", () => {
    const helper = join(repoRoot, ".claude/skills/cicero/cicero.ts");
    const picture = "apps/web/src/assets/feasts/john-baptist-granacci.jpg";
    const files = ["apps/web/images/SOURCES.md", "apps/web/src/feast-art.ts", picture];
    const out = execFileSync(
      process.execPath,
      ["--import", "tsx", helper, "scope", "--skill", "jerome", "--audit", ...files],
      { cwd: repoRoot, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    );
    assert.match(out, /: ### `john-baptist-granacci\.jpg`/);
    assert.match(out, /: +file: "john-baptist-granacci\.jpg"/);
    // A picture is listed by itself, so one replaced under the same name is not missed.
    assert.ok(out.includes(`## ${picture}  [picture]`));
  });
});

describe("the latin-check hook", () => {
  const run = (path: string, toolInput: object): string =>
    execFileSync("node", [join(repoRoot, ".claude/hooks/latin-check.mjs")], {
      encoding: "utf8",
      env: { ...process.env, CLAUDE_PROJECT_DIR: repoRoot },
      input: JSON.stringify({ tool_input: { file_path: join(repoRoot, path), ...toolInput } }),
    });

  // Checks that the reminder names only the skill the edited item needs, and is silent elsewhere.
  it("names the skill the edit needs", () => {
    const trajan = run(HISTORY, { new_string: 'name: "Trajan"' });
    assert.match(trajan, /\/cicero/);
    assert.doesNotMatch(trajan, /\/jerome/);
    const constantine = run(HISTORY, { new_string: 'name: "Constantine I"' });
    assert.match(constantine, /\/jerome/);
    assert.doesNotMatch(constantine, /\/cicero/);
    assert.match(run("apps/web/src/prayers.ts", { new_string: "x" }), /\/jerome/);
    assert.match(run("apps/web/src/feast-art.ts", { new_string: "x" }), /\/jerome/);
    assert.equal(run("apps/web/src/api.ts", { new_string: "x" }), "");
  });
});
