/**
 * Helper for the /cicero and /jerome skills: finds the Latin and Roman history content a change touches (or,
 * with --audit, all of the files named), checks Latin against the bundled Lewis & Short, and reads
 * a fixed list of scholarly web sources. It never edits the repo.
 *
 * Run from the repo root:
 *
 *   npx tsx .claude/skills/cicero/cicero.ts scope [--base REF] [--max N]
 *       Changed files (committed since the merge base with REF, staged, unstaged, untracked),
 *       sorted by kind, with their added lines. Lines that look like Latin are marked "L".
 *       REF defaults to origin/main (main if there is no origin/main).
 *       With --skill cicero|jerome, only what that skill checks (.claude/skills/latin-routes.mjs).
 *
 *   npx tsx .claude/skills/cicero/cicero.ts route [--base REF]
 *       One line per skill: whether the change holds anything for it, so a skill with nothing to
 *       check is never read.
 *
 *   npx tsx .claude/skills/cicero/cicero.ts scope --audit <path ...>
 *       The same listing for every line of the files named, changed or not: an audit of content
 *       that is already on main, such as apps/web/src/roman-history.ts.
 *
 *   npx tsx .claude/skills/cicero/cicero.ts history [--skill cicero|jerome]
 *       The History page (apps/web/src/roman-history.ts) as a numbered checklist with file:line:
 *       each era's dates and summary, each rank's Latin title, English, and description, each
 *       emperor's name, reign, and summary, and each
 *       god's Latin, English, and Greek names and what the god was patron of, and each ecumenical
 *       council's Latin and English names, years, and summary.
 *
 *   npx tsx .claude/skills/cicero/cicero.ts words <latin text ...>     (or text on stdin)
 *       For every word: whether the dictionary knows it, which entries' tables hold the form
 *       (with principal parts and first gloss), and how the tables mark its macrons.
 *
 *   npx tsx .claude/skills/cicero/cicero.ts entry <headword|key ...> [--max-chars N]
 *       The bundled Lewis & Short article (the Perseus digitization): principal parts, our
 *       curated glosses and sentence, and every sense with its citations.
 *
 *   npx tsx .claude/skills/cicero/cicero.ts pages [--base REF] [--limit N]
 *       Builds every word page (paradigm tables, principal parts, curated glosses, example
 *       sentences, plural senses, pronunciation) from REF's dictionary code and database and
 *       from the working tree, and prints what differs: the Latin a code or database change
 *       puts in front of learners. About a minute.
 *
 *   npx tsx .claude/skills/cicero/cicero.ts web <source> <query> [--find TEXT] [--max-chars N]
 *       Reads one of a fixed list of scholarly sources (Gaffiot, Allen & Greenough, The Latin
 *       Library, the Clementine and Nova Vulgata, the Vatican's Latin prayers, Wiktionary, and for
 *       Roman history Smith's Dictionary of Antiquities and the translated ancient historians on
 *       LacusCurtius, and Livius.org, and for Christian history New Advent, CCEL, and Tertullian.org) and prints the text, or only the passages around TEXT. `web` alone lists the sources. It
 *       fetches with curl, so it follows the session's proxy and network allowlist.
 */
import { execFileSync, spawn } from "node:child_process";
import { createWriteStream, existsSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ART_FILES, ART_IMAGES, CHURCH_FILES, HISTORY_FILES, itemAround, skillFor } from "../latin-routes.mjs";

const repoRoot = resolve(fileURLToPath(new URL("../../..", import.meta.url)));
const scriptPath = fileURLToPath(import.meta.url);

const args = process.argv.slice(2);
const command = args[0];
const option = (name: string): string | undefined => {
  const i = args.indexOf(`--${name}`);
  return i > 0 ? args[i + 1] : undefined;
};
/** Flags that take no value. */
const BOOLEAN_FLAGS: ReadonlySet<string> = new Set(["--audit"]);
const flag = (name: string): boolean => args.includes(`--${name}`);
type AccuracySkill = "cicero" | "jerome";
/** The skill named by --skill, or null for both. */
function onlySkill(): AccuracySkill | null {
  const name = option("skill");
  if (name === undefined || name === "cicero" || name === "jerome") return name ?? null;
  throw new Error(`--skill must be cicero or jerome, not ${name}`);
}
/** Positional arguments after the command, without --flags and their values. */
const positional = (): string[] => {
  const out: string[] = [];
  for (let i = 1; i < args.length; i += 1) {
    if (BOOLEAN_FLAGS.has(args[i])) continue;
    if (args[i].startsWith("--")) i += 1;
    else out.push(args[i]);
  }
  return out;
};

function git(...gitArgs: string[]): string {
  return execFileSync("git", gitArgs, { cwd: repoRoot, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
}

function gitOk(...gitArgs: string[]): boolean {
  try {
    execFileSync("git", gitArgs, { cwd: repoRoot, stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

/** The commit the change started from: the merge base of HEAD and the base branch. */
function mergeBase(): { ref: string; sha: string } {
  const ref = option("base") ?? (gitOk("rev-parse", "--verify", "-q", "origin/main") ? "origin/main" : "main");
  if (ref.startsWith("-") || !gitOk("rev-parse", "--verify", "-q", "--end-of-options", `${ref}^{commit}`)) {
    throw new Error(`--base ${ref} is not a commit, branch, or tag`);
  }
  return { ref, sha: git("merge-base", ref, "HEAD").trim() };
}

/** Every file that differs from the merge base in the working tree, plus untracked files. */
function changedFiles(base: string): string[] {
  const tracked = git("diff", "--name-only", "--no-renames", base).split("\n");
  const untracked = git("ls-files", "--others", "--exclude-standard").split("\n");
  return [...new Set([...tracked, ...untracked].filter(Boolean))].sort();
}

// ---------------------------------------------------------------------------------------------
// Kinds of file. The order matters: the first rule that matches wins.

type Kind =
  | "skip"
  | "database"
  | "history"
  | "church"
  | "art"
  | "picture"
  | "curated"
  | "generator"
  | "prompt"
  | "ui"
  | "test"
  | "docs"
  | "other";

const KIND_RULES: Array<[Kind, RegExp]> = [
  ["picture", ART_IMAGES],
  // Generated copies and reports: their sources are checked instead.
  [
    "skip",
    /(^|\/)package-lock\.json$|\.lock$|(^|\/)db-audit\/(REPORT\.md|metrics\.json)$|tutor\/\.cursor\/rules\/magister\.mdc$/,
  ],
  ["skip", /\.(png|jpe?g|gif|webp|ico|svg|woff2?|ttf|otf|mp3|wav|ogg|pdf|zip|gz)$/i],
  [
    "skip",
    /^\.claude\/(skills\/((cicero|jerome)\/|latin-routes\.mjs)|hooks\/)|^apps\/api\/src\/latin-routes\.test\.ts$/,
  ],
  ["database", /^apps\/api\/lewis_short\.db(\.part\d+)?$|^apps\/api-rs\/lewis_short\.db\.sha256$/],
  ["history", HISTORY_FILES],
  ["church", CHURCH_FILES],
  ["art", ART_FILES],
  ["curated", /^apps\/api\/db-fixes\//],
  [
    "curated",
    /^apps\/api\/tutor\/vocabulary-ladder\.json$|^apps\/api\/src\/flashcard-entries\.json$|^apps\/api\/src\/dictionary\/english-function-words\.json$/,
  ],
  [
    "curated",
    /^apps\/api\/src\/(phrases|grade-pedagogy|grade-errors)\.ts$|^apps\/web\/src\/(grammar|word-of-the-day|roman)\.ts$/,
  ],
  ["test", /(\.|-)test\.(ts|mts|mjs|js)$|(^|\/)golden\//],
  ["generator", /^apps\/api\/src\/dictionary\/|^apps\/api-rs\/src\//],
  [
    "prompt",
    /^\.cursor\/skills\/magister\/|^apps\/api\/tutor\/|^agent\/|^apps\/api\/src\/(magister|generate-context|translate|passage|vocabulary-ladder|vocabulary-coverage)\.ts$/,
  ],
  ["ui", /^apps\/web\/(src|public)\/|^apps\/web\/index\.html$/],
  ["docs", /\.md$/],
];

function kindOf(path: string): Kind {
  for (const [kind, pattern] of KIND_RULES) if (pattern.test(path)) return kind;
  return "other";
}

/** Kinds whose added lines are all shown, not only the ones that look like Latin. */
const SHOW_ALL: ReadonlySet<Kind> = new Set(["curated", "history", "church", "art"]);

const KIND_NOTE: Record<Kind, string> = {
  skip: "generated, binary, or the checking tools: not checked",
  database: "the dictionary database: run `pages` to see what learners will see differently",
  history:
    "Roman history content: check every Latin title and its English, and every historical claim (`history` lists them)",
  church: "prayers and the liturgical calendar: check the text against the Church's own, and every claim",
  art: "the artwork lists: check every picture added or replaced, whatever its subject",
  picture: "a picture that is new or changed: look at it and check it as artwork",
  curated: "curated learner content: check every Latin word and every English gloss",
  generator: "code that builds Latin (paradigms, principal parts, search): run `pages`",
  prompt: "Magister prompts and schemas: check the Latin examples they teach the model",
  ui: "web app: check Latin the page shows",
  test: "tests: expected Latin output is checked like the code that produces it",
  docs: "docs: check Latin examples that teach or describe the app",
  other: "other files",
};

// ---------------------------------------------------------------------------------------------
// Dictionary helpers (loaded lazily: `pages` runs them in child processes instead).

type Dictionary = {
  isRecognizedLatinForm: (token: string) => boolean;
  entriesWithForm: (form: string) => readonly string[];
  entriesWithImperative: (form: string) => readonly string[];
  loadWord: (key: string) => WordPage | null;
  foldLatin: (value: string) => string;
  /** Entries whose headword is the token itself (indeclinables such as bene, et, non have no table). */
  headwords: (token: string) => readonly string[];
};

type Table = { rows: Array<{ label: string; cells: string[] }>; columns: string[] };
type WordPage = {
  word: { key: string; principal: string | null; gloss: string | null; partOfSpeech: string | null };
  table: Table | null;
};

async function loadDictionary(root: string): Promise<Dictionary> {
  const dir = join(root, "apps/api/src/dictionary");
  const load = (file: string) => import(pathToFileURL(join(dir, file)).href);
  const [recognizer, formIndex, word, latin, db] = await Promise.all([
    load("form-recognizer.ts"),
    load("form-index.ts"),
    load("word.ts"),
    load("latin.ts"),
    load("db.ts"),
  ]);
  let byLemma: Map<string, string[]> | null = null;
  const headwords = (token: string): readonly string[] => {
    if (!byLemma) {
      byLemma = new Map();
      const rows = db.dictionaryDb.prepare("SELECT entry_key FROM entries").all() as Array<{ entry_key: string }>;
      for (const { entry_key: key } of rows) {
        const lemma = latin.lemmaFromKey(key) as string;
        byLemma.set(lemma, [...(byLemma.get(lemma) ?? []), key]);
      }
    }
    return byLemma.get(latin.foldLatin(token)) ?? [];
  };
  return {
    headwords,
    isRecognizedLatinForm: recognizer.isRecognizedLatinForm,
    entriesWithForm: formIndex.entriesWithForm,
    entriesWithImperative: formIndex.entriesWithImperative,
    loadWord: word.loadWord,
    foldLatin: latin.foldLatin,
  };
}

const TOKEN = /[A-Za-zÀ-ɏḀ-ỿ]+/g;
const MACRON = /[āēīōūȳĀĒĪŌŪȲăĕĭŏŭ]/;

/**
 * Common English words that are also Latin forms (a, in, me, do, et cetera), so an English
 * line is not marked as Latin. Only for the "looks like Latin" mark; `words` checks every token.
 */
const ENGLISH = new Set(
  (
    "a an and as at be but by do for from go he her him his i if in into is it its me my no not of on or our " +
    "she so the their them they this to up us we was were what when which who will with you your all any are " +
    "can has have had new one two use used may more most must only other same such than that then there these " +
    "those very via per data item post time case cell form forms line lines word words latin english test tests " +
    "true false null undefined const let return function export import type string number label text note notes " +
    "class id key value list name names page pages table tables row rows column columns error errors check " +
    "npm ci api run repo root script scripts skill skills agent agents claude code sub mode file files node"
  ).split(" "),
);

/**
 * A line looks like Latin when it has a macron, or when one of its pieces (split at quotes,
 * markup, and code punctuation, so `{ latin: "...", english: "..." }` is judged string by
 * string) has at least two words and is mostly Latin forms that are not also English words.
 */
function looksLatin(line: string, dictionary: Dictionary): boolean {
  if (MACRON.test(line)) return true;
  return line.split(/["'`<>{}()[\]=;|]|\/\/|\s-\s|:\s/).some((segment) => {
    const tokens = (segment.match(TOKEN) ?? []).filter((t) => t.length >= 2);
    if (tokens.length < 2) return false;
    const latin = tokens.filter((t) => !ENGLISH.has(t.toLowerCase()) && dictionary.isRecognizedLatinForm(t));
    return latin.length >= 2 && latin.length * 10 >= tokens.length * 6;
  });
}

// ---------------------------------------------------------------------------------------------
// scope

type Added = { line: number; text: string };

/** Lines the working tree adds to a file, compared with the merge base. */
function addedLines(base: string, path: string, untracked: boolean): Added[] {
  if (untracked) {
    const text = readFileSync(join(repoRoot, path), "utf8");
    return text.split("\n").map((t, i) => ({ line: i + 1, text: t }));
  }
  const diff = git("diff", "-U0", "--no-color", "--no-ext-diff", base, "--", path);
  const out: Added[] = [];
  let next = 0;
  let inHunk = false;
  for (const raw of diff.split("\n")) {
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(raw);
    if (hunk) {
      next = Number(hunk[1]);
      inHunk = true;
    } else if (inHunk && raw.startsWith("+")) {
      // Inside a hunk every "+" line is content, even one whose text starts with "++".
      out.push({ line: next, text: raw.slice(1) });
      next += 1;
    }
  }
  return out;
}

function isBinary(path: string): boolean {
  const abs = join(repoRoot, path);
  if (!existsSync(abs)) return false;
  return readFileSync(abs).subarray(0, 8000).includes(0);
}

/** The files named for --audit, as repo-relative paths; every one must be a file inside the repo. */
function auditFiles(): string[] {
  const paths = positional();
  if (paths.length === 0)
    throw new Error("--audit needs the files to check, e.g. scope --audit apps/web/src/roman-history.ts");
  return paths.map((p) => {
    const abs = resolve(repoRoot, p);
    const rel = abs.slice(repoRoot.length + 1);
    if (!abs.startsWith(`${repoRoot}/`) || !existsSync(abs) || !statSync(abs).isFile())
      throw new Error(`not a file in the repo: ${p}`);
    return rel;
  });
}

/** Whether an added line may hold something to check: Latin, or any line of learner content. */
const checkable = (kind: Kind, latin: boolean): boolean => latin || SHOW_ALL.has(kind);

/** The skill each added line belongs to, judged by the whole item around it. */
function withSkill<T extends Added>(path: string, added: readonly T[]): Array<T & { skill: AccuracySkill }> {
  const lines = readFileSync(join(repoRoot, path), "utf8").split("\n");
  return added.map((a) => ({ ...a, skill: skillFor(path, itemAround(lines, a.line - 1)) }));
}

/** Says which skills have anything to check in the change. */
async function route(): Promise<void> {
  const { sha } = mergeBase();
  const untracked = new Set(git("ls-files", "--others", "--exclude-standard").split("\n").filter(Boolean));
  const dictionary = await loadDictionary(repoRoot);
  const found: Record<AccuracySkill, Set<string>> = { cicero: new Set(), jerome: new Set() };
  for (const path of changedFiles(sha)) {
    const kind = kindOf(path);
    if (kind === "skip" || !existsSync(join(repoRoot, path))) continue;
    if (kind === "database" || kind === "generator") {
      found.cicero.add(path);
      continue;
    }
    if (kind === "picture") {
      found.jerome.add(path);
      continue;
    }
    if (isBinary(path)) continue;
    for (const a of withSkill(path, addedLines(sha, path, untracked.has(path)))) {
      // An English line about the Church on a page counts too: it is a claim, though it holds no Latin.
      const claim = kind === "ui" && a.skill === "jerome";
      if (a.text.trim() !== "" && (claim || checkable(kind, looksLatin(a.text, dictionary)))) found[a.skill].add(path);
    }
  }
  for (const skill of ["cicero", "jerome"] as const) {
    const files = [...found[skill]];
    console.log(
      files.length === 0
        ? `${skill}: nothing to check`
        : `${skill}: CHECK ${files.length} file(s): ${files.slice(0, 12).join(", ")}${files.length > 12 ? ", …" : ""}`,
    );
  }
}

async function scope(): Promise<void> {
  const audit = flag("audit");
  const skill = onlySkill();
  const { ref, sha } = audit ? { ref: "", sha: "" } : mergeBase();
  const files = audit ? auditFiles() : changedFiles(sha);
  const untracked = audit
    ? new Set(files)
    : new Set(git("ls-files", "--others", "--exclude-standard").split("\n").filter(Boolean));
  const dictionary = await loadDictionary(repoRoot);
  const max = Number(option("max") ?? (audit ? 2000 : 400));

  console.log(
    audit
      ? "# Audit: every line of the files named, changed or not\n"
      : `# Scope: changes since ${ref} (merge base ${sha.slice(0, 10)})\n`,
  );
  if (files.length === 0) {
    console.log("No changed files. Nothing to check.");
    return;
  }

  const counts = new Map<Kind, number>();
  let latinLines = 0;
  const runPages = new Set<string>();
  const others = new Map<string, number>();
  for (const path of files) {
    const kind = kindOf(path);
    if (kind === "picture" && existsSync(join(repoRoot, path))) {
      // No lines to split: the whole picture is Jerome's.
      if (skill === "cicero") continue;
      counts.set(kind, (counts.get(kind) ?? 0) + 1);
      console.log(`## ${path}  [${kind}]  ${KIND_NOTE[kind]}\n`);
      continue;
    }
    // Files with no lines to split (deleted, binary, the database) are listed for Cicero only.
    const whole = kind === "skip" || kind === "database" || !existsSync(join(repoRoot, path)) || isBinary(path);
    if (skill === "jerome" && whole) continue;
    if (!skill || whole) counts.set(kind, (counts.get(kind) ?? 0) + 1);
    const abs = join(repoRoot, path);
    if (!audit && skill !== "jerome" && (kind === "database" || kind === "generator")) runPages.add(path);
    if (!audit && skill !== "jerome" && path.startsWith("apps/api/db-fixes/")) runPages.add(path);
    if (!existsSync(abs)) {
      console.log(`## ${path}  [${kind}]  deleted\n`);
      continue;
    }
    if (kind === "skip" || kind === "database" || isBinary(path)) {
      console.log(`## ${path}  [${kind}]  ${KIND_NOTE[kind]}\n`);
      continue;
    }
    // An untracked file, or any file under --audit, counts as added in full.
    const added = addedLines(sha, path, untracked.has(path)).filter((a) => a.text.trim() !== "");
    const all = withSkill(path, added).map((a) => ({ ...a, latin: looksLatin(a.text, dictionary) }));
    const marked = skill ? all.filter((a) => a.skill === skill) : all;
    const other = all.length - marked.length;
    if (other > 0) others.set(path, other);
    if (skill && marked.length === 0) continue;
    if (skill) counts.set(kind, (counts.get(kind) ?? 0) + 1);
    // Jerome's lines in a web page are shown even without Latin: an English claim is checked too.
    const showAll = SHOW_ALL.has(kind) || (skill === "jerome" && kind === "ui");
    const shown = showAll ? marked : marked.filter((a) => a.latin);
    const latinCount = marked.filter((a) => a.latin).length;
    latinLines += latinCount;
    console.log(`## ${path}  [${kind}]  +${marked.length} lines, ${latinCount} look like Latin`);
    console.log(`   ${KIND_NOTE[kind]}`);
    if (!audit && /^apps\/api\/db-fixes\/\d{4}-/.test(path) && gitOk("cat-file", "-e", `${sha}:${path}`)) {
      console.log(
        "   WARNING: this fix already existed on the base branch. Fixes only touch rows that still have their" +
          " problem, so an edit here may never reach a database that already ran it: correct Latin with a new" +
          " numbered fix instead (see 0038-curated-latin-audit.sql).",
      );
    }
    for (const a of shown.slice(0, max)) {
      const text = a.text.length > 240 ? `${a.text.slice(0, 240)}…` : a.text;
      console.log(`${a.latin ? "L" : " "} ${String(a.line).padStart(5)}: ${text}`);
    }
    if (shown.length > max) console.log(`  … ${shown.length - max} more lines: read the file.`);
    console.log();
  }

  console.log("# Summary\n");
  for (const [kind, n] of [...counts].sort()) console.log(`- ${kind}: ${n} file(s)`);
  console.log(`- lines that look like Latin: ${latinLines}`);
  if (skill && others.size > 0) {
    const list = [...others].map(([path, n]) => `${path} (${n} lines)`).join(", ");
    console.log(`- left to /${skill === "cicero" ? "jerome" : "cicero"}: ${list}`);
  }
  if (counts.has("history")) {
    console.log(
      "- Roman history content: run `history` (with the same --skill) for a checklist of its items, then check each claim",
    );
  }
  console.log(
    '\nThe "L" mark is a guess from the dictionary: read the whole hunk around it, and look for Latin' +
      " in unmarked lines too (single words, names, Latin in template strings).",
  );
  if (runPages.size > 0) {
    console.log(
      `\nThese change what the dictionary generates or stores, so run \`pages\` to see the Latin learners will see differently:\n${[...runPages].map((p) => `- ${p}`).join("\n")}`,
    );
  }
}

// ---------------------------------------------------------------------------------------------
// words

function readStdin(): Promise<string> {
  return new Promise((resolveText) => {
    if (process.stdin.isTTY) return resolveText("");
    let text = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => (text += chunk));
    process.stdin.on("end", () => resolveText(text));
  });
}

async function words(): Promise<void> {
  const text = positional().join(" ") || (await readStdin());
  const tokens = [...new Set(text.match(TOKEN) ?? [])];
  if (tokens.length === 0) {
    console.log("Give Latin text as arguments or on stdin.");
    return;
  }
  const dictionary = await loadDictionary(repoRoot);
  let unknown = 0;
  for (const token of tokens) {
    const folded = dictionary.foldLatin(token);
    const keys = [
      ...new Set([
        ...dictionary.headwords(token),
        ...dictionary.entriesWithForm(token),
        ...dictionary.entriesWithImperative(token),
      ]),
    ];
    const recognized = dictionary.isRecognizedLatinForm(token);
    if (keys.length === 0) {
      if (!recognized) unknown += 1;
      console.log(
        recognized
          ? `${token}  STEM+ENDING ONLY  the generate check accepts it, but no table holds it: confirm the parse on the web`
          : `${token}  UNKNOWN  not a headword or a form any table generates: check spelling, then the web`,
      );
      continue;
    }
    console.log(`${token}  ok  ${keys.length} entr${keys.length === 1 ? "y" : "ies"}`);
    for (const key of keys.slice(0, 6)) {
      const page = dictionary.loadWord(key);
      if (!page) continue;
      const cells = new Set<string>();
      for (const row of page.table?.rows ?? []) {
        for (const cell of row.cells) {
          for (const part of cell.split(/[,/]\s*|\s+/)) if (dictionary.foldLatin(part) === folded) cells.add(part);
        }
      }
      const marks = [...cells].filter((c) => c !== token);
      console.log(
        `    ${key}  ${page.word.principal ?? "(no principal parts)"}  [${page.word.partOfSpeech ?? "?"}]  ${page.word.gloss ?? ""}` +
          (marks.length > 0 ? `\n      tables spell it: ${marks.join(", ")}` : ""),
      );
    }
    if (keys.length > 6) console.log(`    … and ${keys.length - 6} more: ${keys.slice(6).join(", ")}`);
  }
  console.log(`\n${tokens.length} word(s), ${unknown} unknown.`);
  console.log(
    '"ok" means the form exists, not that it is the right word or case here: confirm the parse and the sense' +
      " you intend, and the macrons against Lewis & Short (the tables leave many long vowels unmarked).",
  );
}

// ---------------------------------------------------------------------------------------------
// pages

/** Child process: write every word page built from `root` as "key\tjson" lines to `out`. */
async function dump(): Promise<void> {
  const root = option("root");
  const outFile = option("out");
  if (!root || !outFile) throw new Error("dump needs --root and --out");
  const dictionary = await loadDictionary(root);
  const { DatabaseSync } = await import("node:sqlite");
  const dbUri = `${pathToFileURL(join(root, "apps/api/lewis_short.db")).href}?mode=ro&immutable=1`;
  const db = new DatabaseSync(dbUri, { readOnly: true });
  const keys = (
    db.prepare("SELECT entry_key FROM entries ORDER BY entry_key").all() as Array<{ entry_key: string }>
  ).map((row) => row.entry_key);
  const out = createWriteStream(outFile);
  for (const key of keys) {
    const line = `${key}\t${JSON.stringify(dictionary.loadWord(key))}\n`;
    if (!out.write(line)) await new Promise((r) => out.once("drain", r));
  }
  await new Promise<void>((r) => out.end(r));
}

function runDump(root: string, outFile: string): Promise<void> {
  return new Promise((resolveRun, reject) => {
    const child = spawn(
      process.execPath,
      ["--no-warnings", "--import", "tsx", scriptPath, "dump", "--root", root, "--out", outFile],
      { cwd: repoRoot, stdio: ["ignore", "inherit", "inherit"] },
    );
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? resolveRun() : reject(new Error(`dump of ${root} exited with ${code}`))));
  });
}

async function readDump(file: string): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const lines = createInterface({ input: (await import("node:fs")).createReadStream(file), crlfDelay: Infinity });
  for await (const line of lines) {
    const tab = line.indexOf("\t");
    if (tab > 0) map.set(line.slice(0, tab), line.slice(tab + 1));
  }
  return map;
}

/** Every string (and number) leaf of a JSON value, by path. */
function leaves(value: unknown, path = "", out = new Map<string, string>()): Map<string, string> {
  if (value === null || value === undefined) return out;
  if (typeof value === "object") {
    if (Array.isArray(value)) value.forEach((v, i) => leaves(v, `${path}[${i}]`, out));
    else for (const [k, v] of Object.entries(value)) leaves(v, path ? `${path}.${k}` : k, out);
  } else {
    out.set(path, String(value));
  }
  return out;
}

/** Turns table cell paths into "table: Indicative active / Perfect / I" where the labels exist. */
function readablePath(path: string, page: unknown): string {
  const match = /^(table|degrees\.(?:comparative|superlative))\.rows\[(\d+)\]\.cells\[(\d+)\]$/.exec(path);
  if (!match) return path;
  const table = match[1].split(".").reduce<any>((v, k) => v?.[k], page) as Table | undefined;
  const row = table?.rows?.[Number(match[2])]?.label ?? match[2];
  const column = table?.columns?.[Number(match[3]) + 1] ?? match[3];
  return `${match[1]}: ${column} / ${row}`;
}

async function pages(): Promise<void> {
  const { ref, sha } = mergeBase();
  const limit = Number(option("limit") ?? 150);
  const dbFixesChanged = !gitOk("diff", "--quiet", sha, "--", "apps/api/db-fixes");
  const dbChanged = !gitOk("diff", "--quiet", sha, "--", "apps/api-rs/lewis_short.db.sha256");
  if (dbFixesChanged && !dbChanged) {
    console.log(
      "WARNING: apps/api/db-fixes changed but lewis_short.db did not. Run `npm run db:fix` first, or these" +
        " pages will not show what the fixes do. If the database still does not change, the edit is to a fix" +
        " the database already ran, and it will never reach learners: put the correction in a new numbered fix.\n",
    );
  }

  const work = mkdtempSync(join(tmpdir(), "cicero-"));
  try {
    const baseRoot = join(work, "base");
    const tar = join(work, "base.tar");
    // The database is committed in parts (apps/api/db-parts.mjs), or whole in a base from before that.
    const baseFiles = git("ls-tree", "--name-only", sha, "apps/api/", "apps/api-rs/")
      .split("\n")
      .filter((file) => /\/(lewis_short\.db(\.part\d+|\.sha256)?|db-parts\.mjs)$/.test(file));
    git("archive", "--format=tar", "-o", tar, "--prefix=base/", sha, "apps/api/src/dictionary", ...baseFiles);
    execFileSync("tar", ["-xf", tar, "-C", work]);
    rmSync(tar);
    console.log(`# Cicero pages: ${ref} (merge base ${sha.slice(0, 10)}) against the working tree\n`);
    console.error("Building every word page twice (about a minute)...");
    const baseFile = join(work, "base.tsv");
    const headFile = join(work, "head.tsv");
    await Promise.all([runDump(baseRoot, baseFile), runDump(repoRoot, headFile)]);
    const [before, after] = await Promise.all([readDump(baseFile), readDump(headFile)]);

    const removed = [...before.keys()].filter((k) => !after.has(k));
    const added = [...after.keys()].filter((k) => !before.has(k));
    const changed = [...after.keys()].filter((k) => before.has(k) && before.get(k) !== after.get(k));
    const byField = new Map<string, number>();
    const report: string[] = [];

    for (const key of [...added, ...changed]) {
      const oldPage = before.has(key) ? JSON.parse(before.get(key)!) : null;
      const newPage = JSON.parse(after.get(key)!);
      const oldLeaves = leaves(oldPage);
      const newLeaves = leaves(newPage);
      const lines: string[] = [];
      for (const path of new Set([...oldLeaves.keys(), ...newLeaves.keys()])) {
        const was = oldLeaves.get(path);
        const now = newLeaves.get(path);
        if (was === now) continue;
        const field = path
          .replace(/\[\d+\]/g, "[]")
          .split(".")
          .slice(0, 2)
          .join(".");
        byField.set(field, (byField.get(field) ?? 0) + 1);
        const label = readablePath(path, now === undefined ? oldPage : newPage);
        lines.push(
          `    ${label}: ${was === undefined ? "(none)" : JSON.stringify(was)} -> ${now === undefined ? "(none)" : JSON.stringify(now)}`,
        );
      }
      if (lines.length > 0)
        report.push(
          `## ${key}${before.has(key) ? "" : "  (new entry)"}\n${lines.slice(0, 60).join("\n")}${lines.length > 60 ? `\n    … ${lines.length - 60} more changes` : ""}`,
        );
    }

    if (report.length === 0 && removed.length === 0) {
      console.log("No word page changed. The change shows learners no new or different dictionary Latin.");
      return;
    }
    console.log(`${changed.length} entries changed, ${added.length} added, ${removed.length} removed.\n`);
    console.log("Changed values by field:");
    for (const [field, n] of [...byField].sort((a, b) => b[1] - a[1])) console.log(`- ${field}: ${n}`);
    if (removed.length > 0)
      console.log(`\nRemoved entries: ${removed.slice(0, 50).join(", ")}${removed.length > 50 ? " …" : ""}`);
    console.log();
    console.log(report.slice(0, limit).join("\n\n"));
    if (report.length > limit) {
      console.log(
        `\n… ${report.length - limit} more entries. Rerun with --limit ${report.length} to see them all;` +
          " a large count usually means one rule changed, so check the rule on a sample of every kind of word it touches.",
      );
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------------------------------------
// entry

type Sense = { path: string; text: string; children: Sense[] };

/** The bundled Lewis & Short article for each word: header, curated layer, and every sense. */
async function entry(): Promise<void> {
  const queries = positional();
  if (queries.length === 0) {
    console.log("Give one or more headwords or entry keys (amo, liber4).");
    return;
  }
  const dictionary = await loadDictionary(repoRoot);
  const maxChars = Number(option("max-chars") ?? 4000);
  for (const query of queries) {
    const direct = dictionary.loadWord(query) ? [query] : [];
    const keys = [...new Set([...direct, ...dictionary.headwords(query)])];
    if (keys.length === 0) {
      console.log(`## ${query}\nNo entry with this headword. Try \`words ${query}\` for an inflected form.\n`);
      continue;
    }
    for (const key of keys) {
      const page = dictionary.loadWord(key) as
        | (WordPage & {
            customDefinition: Array<{ rank: number; text: string }>;
            customSentence: { latin: string; english: string } | null;
            lewisShort: Sense[];
          })
        | null;
      if (!page) continue;
      console.log(`## ${key}  ${page.word.principal ?? ""}  [${page.word.partOfSpeech ?? "?"}]`);
      if (page.customDefinition.length > 0) {
        console.log(`Curated glosses: ${page.customDefinition.map((d) => `${d.rank}. ${d.text}`).join(" | ")}`);
      }
      if (page.customSentence)
        console.log(`Curated sentence: ${page.customSentence.latin} = ${page.customSentence.english}`);
      const lines: string[] = [];
      const walk = (senses: Sense[], depth: number) => {
        for (const sense of senses) {
          lines.push(`${"  ".repeat(depth)}${sense.path} ${sense.text}`.trimEnd());
          walk(sense.children, depth + 1);
        }
      };
      walk(page.lewisShort, 0);
      const text = lines.join("\n");
      console.log("Lewis & Short:");
      console.log(
        text.length > maxChars
          ? `${text.slice(0, maxChars)}\n… (${text.length - maxChars} more characters: --max-chars)`
          : text,
      );
      console.log();
    }
  }
}

// ---------------------------------------------------------------------------------------------
// web

/**
 * The only places `web` will fetch from: scholarly dictionaries, grammars, and primary texts
 * that answer automated requests. Each takes a query and builds one URL on its own host.
 */
type Source = { describe: string; url: (query: string) => string; extract: (body: string, query: string) => string };

const enc = encodeURIComponent;
/** A path below a site's root, without a scheme, host, "..", or query string. */
const sitePath = (query: string): string => {
  if (!/^[A-Za-z0-9_./-]+$/.test(query) || query.includes("..")) throw new Error(`not a plain site path: ${query}`);
  return query.replace(/^\/+/, "");
};
/** A LacusCurtius path: a plain site path that may also hold "*", which the site uses in its file names (Livy/1*.html). */
const lacusPath = (query: string): string => sitePath(query.replace(/\*/g, "_STAR_")).replace(/_STAR_/g, "*");

/**
 * Plain text from a Gaffiot article as the site stores it: a template literal of TeX-like
 * markup (\\entree{cōnsaucĭō,} \\des{āvī, ātum, āre,} ... \\cl{quote} \\aut{Cic.} \\refch{2, 24,}).
 * Sense numbers (\\pp{2}) become "2°" and \\F (see also) an arrow; other commands keep their text.
 */
function gaffiotText(literal: string): string {
  return literal
    .replace(/\\([\\`$])/g, "$1")
    .replace(/\\pp\{(\d+)\}/g, " $1° ")
    .replace(/\\F\b/g, "→")
    .replace(/\\[A-Za-z]+\{/g, "")
    .replace(/\\[A-Za-z]+/g, "")
    .replace(/[{}]/g, "")
    .replace(/[ \t]+/g, " ")
    .trim();
}

const SOURCES: Record<string, Source> = {
  gaffiot: {
    describe:
      "Gaffiot, Dictionnaire latin-français (gaffiot.fr, 2016 edition): headword, e.g. saucio; homographs come numbered (1 juvenis, 2 juvenis)",
    url: () => "https://gaffiot.fr/",
    extract: (body, query) => {
      const word = foldText(query)
        .replace(/^\d+\s+/, "")
        .replace(/[^a-z ]/g, "");
      // The site's app bundle holds every article as  key:{article:`...`}  or  "2 key":{article:`...`}.
      const pattern = new RegExp(`[{,]"?((?:\\d+ )?${word})"?:\\{article:\`((?:[^\`\\\\]|\\\\.)*)\``, "gi");
      const found = [...body.matchAll(pattern)].map((m) => `${m[1]}\n${gaffiotText(m[2])}`);
      return found.length > 0 ? found.join("\n\n") : `No Gaffiot article with the headword "${query}".`;
    },
  },
  wiktionary: {
    describe:
      "Wiktionary, Latin section only (macrons, conjugation class, inflection templates): word, e.g. saucio. Corroboration only, never the sole authority.",
    url: (q) => `https://en.wiktionary.org/w/index.php?title=${enc(q)}&action=raw`,
    extract: (body) => {
      const start = body.indexOf("==Latin==");
      if (start < 0) return "No Latin section on this page.";
      const rest = body.slice(start + 9);
      const end = rest.search(/\n==[^=]/);
      return `==Latin==${end < 0 ? rest : rest.slice(0, end)}`;
    },
  },
  ag: {
    describe:
      "Allen & Greenough, New Latin Grammar (Dickinson College Commentaries): page slug, e.g. ablative-absolute; 'index' lists every page",
    url: (q) => `https://dcc.dickinson.edu/grammar/latin/${sitePath(q)}`,
    extract: (body) => {
      const main = body.indexOf('id="main-content"');
      const text = htmlToText(main < 0 ? body : body.slice(main + 18));
      const end = text.search(/Suggested Citation|Article Nav|Dickinson College Commentaries is supported/);
      return end < 0 ? text : text.slice(0, end);
    },
  },
  latinlibrary: {
    describe:
      "The Latin Library, classical and later texts: path, e.g. horace/serm1.shtml ('index.html' for authors). Use --find.",
    url: (q) => `https://www.thelatinlibrary.com/${sitePath(q)}`,
    extract: (body) => htmlToText(body),
  },
  vulgate: {
    describe: "Clementine Vulgate (Bible Gateway, VULGATE): reference, e.g. 'Matthew 25:21'",
    url: (q) => `https://www.biblegateway.com/passage/?search=${enc(q)}&version=VULGATE`,
    extract: (body) => {
      const start = body.indexOf("passage-text");
      if (start < 0) return "No passage found for this reference.";
      const text = htmlToText(body.slice(start + "passage-text".length + 2));
      const end = text.search(/Read full chapter|Biblia Sacra Vulgata \(VULGATE\)/);
      return end < 0 ? text.slice(0, 3000) : text.slice(0, end);
    },
  },
  smith: {
    describe:
      "Smith's Dictionary of Greek and Roman Antiquities (1875) on LacusCurtius: article file name, e.g. Dictator, " +
      "Legatus, Praefectus_Praetorio; 'home' lists the articles (--find a word to get its file name). Detailed and sourced, but dated: corroborate with a primary text.",
    url: (q) =>
      q === "home"
        ? "https://penelope.uchicago.edu/Thayer/E/Roman/Texts/secondary/SMIGRA/home.html"
        : `https://penelope.uchicago.edu/Thayer/E/Roman/Texts/secondary/SMIGRA*/${sitePath(q).replace(/\.html$/, "")}.html`,
    extract: (body, query) => {
      if (query !== "home") return htmlToText(body);
      // The index links many articles by an image or bare initial, so list the file names themselves.
      const names = [...body.matchAll(/SMIGRA\*\/([A-Za-z0-9_]+)\.html/g)].map((m) => m[1]);
      return [...new Set(names)].sort().join("\n");
    },
  },
  lacus: {
    describe:
      "LacusCurtius (Bill Thayer, University of Chicago): path under /Thayer/, e.g. E/Roman/Texts/Cassius_Dio/53*.html, " +
      "E/Roman/Texts/Suetonius/12Caesars/Augustus*.html, E/Roman/Texts/home.html (every text). English translations of " +
      "Polybius, Dio, Suetonius, Ammianus, Frontinus, and others (not Livy: read him in Latin on latinlibrary). Use --find.",
    url: (q) => `https://penelope.uchicago.edu/Thayer/${lacusPath(q).replace(/^Thayer\//, "")}`,
    extract: (body) => htmlToText(body),
  },
  livius: {
    describe:
      "Livius.org (Jona Lendering): path, e.g. articles/concept/dictator/. Modern reference articles that cite their " +
      "ancient sources: corroboration and leads, checked against the primary text where it matters.",
    url: (q) => `https://www.livius.org/${sitePath(q)}`,
    extract: (body) => {
      const start = body.search(/<main\b|<article\b/);
      return htmlToText(start < 0 ? body : body.slice(start));
    },
  },
  cathen: {
    describe:
      "The Catholic Encyclopedia (1907-14) on New Advent: article number, e.g. 08341a (St. Jerome), or a letter index, e.g. j. " +
      "Catholic and well sourced, but dated: corroborate with a primary text or a historical reference.",
    url: (q) => `https://www.newadvent.org/cathen/${sitePath(q).replace(/\.htm$/, "")}.htm`,
    extract: (body, query) => {
      if (!/^[a-z]{1,2}$/.test(query)) return htmlToText(body);
      // A letter index is a list of links: print each title with the article number `web cathen` takes.
      const links = [...body.matchAll(/href="[^"]*?(\d{5}[a-z])\.htm"[^>]*>([\s\S]*?)<\/a>/g)];
      return links.map((m) => `${htmlToText(m[2])}: ${m[1]}`).join("\n") || htmlToText(body);
    },
  },
  fathers: {
    describe:
      "Church Fathers and councils in English on New Advent: page number, e.g. 250110 (Eusebius, Church History, book 10), " +
      "3801 (Nicaea I), 2708 (Jerome, De Viris Illustribus); 'index' lists the works with their numbers.",
    url: (q) =>
      q === "index"
        ? "https://www.newadvent.org/fathers/"
        : `https://www.newadvent.org/fathers/${sitePath(q).replace(/\.htm$/, "")}.htm`,
    extract: (body, query) => {
      if (query !== "index") return htmlToText(body);
      const links = [...body.matchAll(/href="[^"]*?fathers\/(\d+)\.htm"[^>]*>([\s\S]*?)<\/a>/g)];
      return links.map((m) => `${htmlToText(m[2])}: ${m[1]}`).join("\n");
    },
  },
  wace: {
    describe:
      "Wace, Dictionary of Early Christian Biography (1911) on CCEL: a letter, e.g. c, lists the article names; then the " +
      "exact name, e.g. 'Constantinus I'. Anglican scholarship, so independent of the Catholic references.",
    url: (q) =>
      /^[a-z]$/i.test(q)
        ? `https://www.ccel.org/ccel/wace/biodict/biodict.${q.toLowerCase()}.html`
        : `https://www.ccel.org/ccel/wace/biodict/biodict.html?term=${enc(q)}`,
    extract: (body, query) => {
      if (!/^[a-z]$/i.test(query)) return htmlToText(body);
      const names = [...body.matchAll(/href="biodict\.html\?term=[^"]*"[^>]*>([\s\S]*?)<\/a>/g)];
      return [...new Set(names.map((m) => htmlToText(m[1])))].join("\n");
    },
  },
  ccel: {
    describe:
      "Christian Classics Ethereal Library: path, e.g. " +
      "ccel/schaff/npnf203/npnf203.toc.html (Theodoret, Jerome, Gennadius); a .toc.html lists its pages as paths. Protestant scholarship, so independent of the Catholic references.",
    url: (q) => `https://www.ccel.org/${sitePath(q)}`,
    extract: (body, query) => {
      if (!query.endsWith(".toc.html")) return htmlToText(body);
      // Contents pages are lists of links: print them as paths `web ccel` takes.
      const dir = query.slice(0, query.lastIndexOf("/") + 1);
      const links = [...body.matchAll(/href="([\w.-]+\.html)"[^>]*>([\s\S]*?)<\/a>/g)];
      return links.map((m) => `${htmlToText(m[2])}: ${dir}${m[1]}`).join("\n") || htmlToText(body);
    },
  },
  tertullian: {
    describe:
      "The Tertullian Project (Roger Pearse): path, e.g. fathers/ (index of texts in translation, among them Jerome's Chronicle).",
    url: (q) => `https://www.tertullian.org/${sitePath(q)}`,
    extract: (body) => htmlToText(body),
  },
  vatican: {
    describe:
      "vatican.va: 'prayers' (Compendium of the Catechism, Appendix A, common prayers in Latin), " +
      "'nova-vulgata' (the Nova Vulgata index), or a path under www.vatican.va. Use --find.",
    url: (q) =>
      q === "prayers"
        ? "https://www.vatican.va/archive/compendium_ccc/documents/archive_2005_compendium-ccc_en.html"
        : q === "nova-vulgata"
          ? "https://www.vatican.va/archive/bible/nova_vulgata/documents/nova-vulgata_index_lt.html"
          : `https://www.vatican.va/${sitePath(q)}`,
    extract: (body, query) => {
      const text = htmlToText(body);
      // The Nova Vulgata index pages are lists of links: print them as paths `web vatican` takes.
      if (!/^nova-vulgata$|nova-vulgata_(index|novum-testamentum|vetus-testamentum)_lt\.html$/.test(query)) return text;
      const dir = "archive/bible/nova_vulgata/documents/";
      const links = [...body.matchAll(/href="([^"]*nova-vulgata_[^"]+\.html)"[^>]*>([^<]*)</g)]
        .map((m) => `${htmlToText(m[2])}: ${m[1].startsWith("/") ? m[1].slice(1) : dir + m[1].replace(/^.*\//, "")}`)
        .filter((line) => !/^:/.test(line));
      return links.join("\n") || text;
    },
  },
};

/** Lower case, no macrons, breves, accents or other marks; æ and œ kept apart from ae and oe. */
function foldText(value: string): string {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
}

function htmlToText(body: string): string {
  const named: Record<string, string> = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'",
    nbsp: " ",
    aelig: "æ",
    AElig: "Æ",
    oelig: "œ",
    OElig: "Œ",
    szlig: "ß",
    lsquo: "‘",
    rsquo: "’",
    ldquo: "“",
    rdquo: "”",
    laquo: "«",
    raquo: "»",
    hellip: "…",
    ndash: "–",
    mdash: "\u2014",
    middot: "·",
    dagger: "†",
    sect: "§",
    shy: "",
  };
  const marks: Record<string, string> = {
    acute: "\u0301",
    grave: "\u0300",
    circ: "\u0302",
    uml: "\u0308",
    tilde: "\u0303",
    macr: "\u0304",
    ring: "\u030A",
    cedil: "\u0327",
  };
  return body
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
      if (code[0] === "#") {
        const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : Number(code.slice(1));
        return Number.isFinite(n) ? String.fromCodePoint(n) : whole;
      }
      const accented = /^([A-Za-z])(acute|grave|circ|uml|tilde|macr|ring|cedil)$/.exec(code);
      if (accented) return (accented[1] + marks[accented[2]]).normalize("NFC");
      return named[code] ?? named[code.toLowerCase()] ?? whole;
    })
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

/** Up to `limit` passages around each place `needle` occurs, ignoring case and marks. */
function excerpts(text: string, needle: string, radius = 300, limit = 8): string[] {
  const folded: string[] = [];
  const origin: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    for (const ch of foldText(text[i])) {
      folded.push(ch);
      origin.push(i);
    }
  }
  const haystack = folded.join("");
  const target = foldText(needle);
  const out: string[] = [];
  for (
    let at = haystack.indexOf(target);
    at >= 0 && out.length < limit;
    at = haystack.indexOf(target, at + target.length)
  ) {
    const from = Math.max(0, origin[at] - radius);
    const to = Math.min(text.length, origin[Math.min(origin.length - 1, at + target.length)] + radius);
    out.push(`…${text.slice(from, to).replace(/\s+/g, " ")}…`);
  }
  return out;
}

/**
 * Fetches with curl, so the session's HTTPS proxy applies. Gaffiot ships its dictionary inside
 * its app bundle (about 20 MB, named by a content hash in the front page): it is found from the
 * front page and cached for a day.
 */
function fetchText(name: string, url: string): string {
  const agent = "latin-reference-check/1.0";
  if (name === "gaffiot") {
    const cache = join(tmpdir(), "cicero-gaffiot-bundle.js");
    const fresh = existsSync(cache) && Date.now() - statSync(cache).mtimeMs < 24 * 3600 * 1000;
    if (!fresh) {
      const page = execFileSync("curl", ["-sS", "-L", "--fail", "--max-time", "40", "-A", agent, url], {
        encoding: "utf8",
      });
      const bundle = /src="\.?\/?(assets\/index-[A-Za-z0-9_-]+\.js)"/.exec(page)?.[1];
      if (!bundle)
        throw new Error(`${url} names no assets/index-*.js bundle: the site changed; say Gaffiot was unavailable.`);
      // Download beside the cache and rename, so a failed or cut-off download never passes for a fresh cache.
      const partial = `${cache}.${process.pid}.part`;
      try {
        execFileSync("curl", [
          "-sS",
          "-L",
          "--fail",
          "--max-time",
          "180",
          "-A",
          agent,
          "-o",
          partial,
          new URL(bundle, url).href,
        ]);
        renameSync(partial, cache);
      } finally {
        rmSync(partial, { force: true });
      }
    }
    return readFileSync(cache, "utf8");
  }
  const out = execFileSync("curl", ["-sS", "-L", "--max-time", "40", "-A", agent, "-w", "\n%{http_code}", url], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  const cut = out.lastIndexOf("\n");
  const status = Number(out.slice(cut + 1));
  if (status !== 200)
    throw new Error(`${url} answered HTTP ${status}: try another source, and say this one was unavailable.`);
  return out.slice(0, cut);
}

async function web(): Promise<void> {
  const [name, ...rest] = positional();
  const source = SOURCES[name ?? ""];
  if (!source || rest.length === 0) {
    console.log("Usage: cicero.ts web <source> <query> [--find text] [--max-chars N]\n\nSources:");
    for (const [key, s] of Object.entries(SOURCES)) console.log(`  ${key.padEnd(13)}${s.describe}`);
    process.exit(name ? 1 : 0);
  }
  const query = rest.join(" ");
  const url = source.url(query);
  const text = source.extract(fetchText(name, url), query);
  const find = option("find");
  const maxChars = Number(option("max-chars") ?? 6000);
  console.log(`# ${name}: ${query}\n${url}\n`);
  if (find) {
    const hits = excerpts(text, find);
    console.log(hits.length > 0 ? hits.join("\n\n") : `"${find}" does not occur on this page.`);
  } else {
    console.log(
      text.length > maxChars
        ? `${text.slice(0, maxChars)}\n… (${text.length - maxChars} more characters: --find or --max-chars)`
        : text,
    );
  }
}

// ---------------------------------------------------------------------------------------------
// history

type HistoryModule = {
  ERAS: ReadonlyArray<{ id: string; title: string; dates: string; summary: string }>;
  RANK_CATEGORIES: ReadonlyArray<{
    id: string;
    title: string;
    ranks: Readonly<Record<string, ReadonlyArray<{ latin: string; english: string; about: string }>>>;
  }>;
  EMPERORS: Readonly<Record<string, ReadonlyArray<{ name: string; reign: string; about: string }>>>;
  PANTHEON: ReadonlyArray<{ latin: string; english: string; greek?: string; patron: string }>;
  PANTHEON_SUMMARY: string;
  COUNCIL_ERAS: HistoryModule["ERAS"];
  COUNCILS: Readonly<Record<string, ReadonlyArray<{ latin: string; english: string; dates: string; about: string }>>>;
};

/** The History page as a checklist: every era, rank, emperor, god, and council, in page order, with file:line. */
async function history(): Promise<void> {
  const path = "apps/web/src/roman-history.ts";
  const lines = readFileSync(join(repoRoot, path), "utf8").split("\n");
  const { ERAS, RANK_CATEGORIES, EMPERORS, PANTHEON, PANTHEON_SUMMARY, COUNCIL_ERAS, COUNCILS } = (await import(
    pathToFileURL(join(repoRoot, path)).href
  )) as HistoryModule;
  // Entries are written in page order, so each one is found by searching on from the last.
  let cursor = 0;
  const lineOf = (needle: string): number => {
    const at = lines.findIndex((text, i) => i >= cursor && text.includes(needle));
    if (at < 0) return 0;
    cursor = at + 1;
    return at + 1;
  };
  const skill = onlySkill();
  let n = 0;
  let left = 0;
  let heading = "";
  /** Prints one item, unless the other skill checks it. */
  const item = (line: number, text: string): void => {
    if (skill && skillFor(path, text) !== skill) {
      left += 1;
      return;
    }
    // A section with no items for this skill prints nothing.
    if (heading) console.log(heading);
    heading = "";
    n += 1;
    console.log(`${n}. ${path}:${line}  ${text}`);
  };
  console.log(`# History page checklist (${path})${skill ? `: /${skill}'s items` : ""}\n`);
  console.log("Check each item's Latin and each claim in its English.\n");
  heading = "## Eras";
  for (const era of ERAS) {
    item(lineOf(`id: ${JSON.stringify(era.id)}`), `${era.title} (${era.dates}): ${era.summary}`);
  }
  for (const category of RANK_CATEGORIES) {
    cursor = 0;
    lineOf(`id: ${JSON.stringify(category.id)}`);
    for (const era of ERAS) {
      const ranks = category.ranks[era.id] ?? [];
      heading = `\n## ${category.title}: ${era.title}`;
      for (const rank of ranks) {
        item(lineOf(`latin: ${JSON.stringify(rank.latin)}`), `${rank.latin} = ${rank.english}: ${rank.about}`);
      }
    }
  }
  cursor = 0;
  lineOf("export const EMPERORS");
  for (const era of ERAS) {
    const emperors = EMPERORS[era.id];
    if (!emperors) continue;
    heading = `\n## Emperors: ${era.title}`;
    for (const emperor of emperors) {
      item(lineOf(`name: ${JSON.stringify(emperor.name)}`), `${emperor.name} (${emperor.reign}): ${emperor.about}`);
    }
  }
  cursor = 0;
  heading = "\n## Pantheon";
  item(lineOf("PANTHEON_SUMMARY ="), `${PANTHEON_SUMMARY}`);
  for (const god of PANTHEON) {
    item(
      lineOf(`latin: ${JSON.stringify(god.latin)}`),
      `${god.latin} = ${god.english} (Greek: ${god.greek ?? "none"}): ${god.patron}`,
    );
  }
  cursor = 0;
  lineOf("export const COUNCIL_ERAS");
  heading = "\n## Ecumenical councils: eras";
  for (const era of COUNCIL_ERAS) {
    item(lineOf(`id: ${JSON.stringify(era.id)}`), `${era.title} (${era.dates}): ${era.summary}`);
  }
  for (const era of COUNCIL_ERAS) {
    heading = `\n## Ecumenical councils: ${era.title}`;
    for (const council of COUNCILS[era.id] ?? []) {
      item(
        lineOf(`latin: ${JSON.stringify(council.latin)}`),
        `${council.latin} = ${council.english} (${council.dates}): ${council.about}`,
      );
    }
  }
  console.log(`\n${n} items.${left > 0 ? ` ${left} more are checked by the other skill.` : ""}`);
}

// ---------------------------------------------------------------------------------------------

const commands: Record<string, () => Promise<void>> = { scope, route, words, entry, pages, web, history, dump };
const run = commands[command ?? ""];
if (!run) {
  console.log(
    "Usage: npx tsx .claude/skills/cicero/cicero.ts scope|route|words|entry|pages|web|history [options] (see the comment at the top)",
  );
  process.exit(command ? 1 : 0);
}
run().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
