// Which Bash commands the read-only `aquila` agent may run. Used by aquila-bash.mjs.
// This is an allowlist: a command, an option, or a shell feature that is not named here is refused.
// Git and npm accept options that write files or run programs (`git diff --output=x`,
// `git fetch --upload-pack=x`), and git also accepts them shortened (`--outp=x`), so listing the
// bad ones would not hold.

/** Splits one plain command into words, or returns null if it uses any shell feature beyond quotes. */
export function words(command) {
  const out = [];
  let word = null;
  for (let i = 0; i < command.length;) {
    const c = command[i];
    if (c === "'" || c === '"') {
      const end = command.indexOf(c, i + 1);
      if (end < 0) return null;
      const text = command.slice(i + 1, end);
      // Inside double quotes the shell still expands $, ` and !, and \ escapes.
      if (/[\n\r\0]/.test(text) || (c === '"' && /[$`\\!]/.test(text))) return null;
      word = (word ?? "") + text;
      i = end + 1;
    } else if (c === " " || c === "\t") {
      if (word !== null) out.push(word);
      word = null;
      i += 1;
    } else if (/[A-Za-z0-9_.\/:=@^~,+%-]/.test(c)) {
      word = (word ?? "") + c;
      i += 1;
    } else {
      return null; // ; & | < > $ ` ( ) { } * ? \ # ! newline, and anything unexpected
    }
  }
  if (word !== null) out.push(word);
  return out;
}

const DIFF_OPTIONS = [
  /^--(stat|shortstat|numstat|compact-summary|summary|name-only|name-status|raw|check|patch|no-patch|cached|staged)$/,
  /^--(merge-base|no-color|no-ext-diff|no-textconv|no-renames|find-renames|function-context|full-index|text|root)$/,
  /^--(ignore-all-space|ignore-space-change|ignore-blank-lines|minimal|histogram|word-diff|exit-code|quiet)$/,
  /^--(stat|unified|diff-filter|find-renames|word-diff|abbrev)=[\w,%-]+$/,
  /^-(p|u|s|w|b|a|z|W|R|M\d*%?|U\d+)$/,
  /^-[SG]./,
  /^-[SG]$/,
];
const LOG_OPTIONS = [
  ...DIFF_OPTIONS,
  /^--(oneline|graph|all|decorate|no-decorate|merges|no-merges|first-parent|reverse|follow|abbrev-commit|left-right)$/,
  /^--(format|pretty|date|since|until|after|before|author|grep|max-count|skip)=/,
  /^-(\d+|n\d*|i)$/,
  /^-L./,
];

/** Options each git subcommand may take. A word that starts with "-" must match one, wherever it stands. */
const GIT = {
  diff: DIFF_OPTIONS,
  log: LOG_OPTIONS,
  show: LOG_OPTIONS,
  status: [
    /^--(short|branch|porcelain|long|ignored)$/,
    /^--(porcelain|untracked-files)=\w+$/,
    /^-(s|b|sb|z|u|uall|uno)$/,
  ],
  "merge-base": [/^--(all|is-ancestor|fork-point|octopus)$/, /^-a$/],
  "rev-parse": [/^--(abbrev-ref|verify|quiet|short|show-toplevel|is-shallow-repository|symbolic-full-name)$/, /^-q$/],
  "ls-files": [/^--(others|exclude-standard|cached|modified|deleted|stage)$/, /^-[ocmdsz]$/],
  "ls-tree": [/^--(name-only|full-tree|long)$/, /^-[rtlz]$/],
  fetch: [/^--(unshallow|quiet|no-tags)$/, /^--deepen=\d+$/, /^-q$/],
};

const NPM_AUDIT = [/^--json$/, /^--package-lock-only$/, /^--omit=(dev|optional|peer)$/, /^--audit-level=\w+$/];

const isOption = (word) => word.startsWith("-");
const optionsFit = (args, allowed) => args.filter(isOption).find((word) => !allowed.some((rule) => rule.test(word)));

/**
 * Why aquila may not run a command, or null when it may.
 *
 * @param {unknown} command
 * @returns {string | null}
 */
export function refusal(command) {
  const parsed = typeof command === "string" ? words(command.trim()) : null;
  if (!parsed || parsed.length === 0) {
    return "Run one plain command per call: no chaining, pipes, redirection, variables, substitution, unquoted wildcards, or line breaks.";
  }
  const [program, ...rest] = parsed;

  if (program === "git") {
    if (!/^\s*git\s/.test(command)) return "Write git without quotes, followed by a command.";
    const [sub, ...args] = rest[0] === "--no-pager" ? rest.slice(1) : rest;
    if (!Object.hasOwn(GIT, sub ?? "")) {
      return `Only these git commands are allowed, with no options before them except --no-pager: ${Object.keys(GIT).join(", ")}.`;
    }
    // "--" gets no special treatment: after `-S`, git would take it as a value and read on for options.
    const bad = optionsFit(
      args.filter((word) => word !== "--"),
      GIT[sub],
    );
    if (bad) return `git ${sub} ${bad} is not on the list of read-only options.`;
    // %G placeholders check signatures, which starts gpg. Git also takes them as %+G, %-G, and "% G".
    if (args.some((word) => isOption(word) && /%[-+ ]?G/.test(word))) return "%G placeholders start another program.";
    if (sub === "fetch") {
      // Only our own remote: another URL or path can run programs. No src:dst or +ref: those move local refs.
      const [remote, ...refs] = args.filter((word) => !isOption(word));
      if (remote !== "origin" || refs.some((ref) => !/^\w[\w./-]*$/.test(ref))) {
        return "git fetch may only fetch plain branch names from origin (git fetch origin <branch>).";
      }
    }
    return null;
  }

  if (program === "npm" && rest[0] === "audit") {
    // The hook looks for an .npmrc only when the command starts with a plain "npm".
    if (!/^\s*npm\s/.test(command)) return "Write npm without quotes.";
    const args = rest.slice(1);
    const bad = args.find((word) => !isOption(word)) ?? optionsFit(args, NPM_AUDIT);
    return bad ? `npm audit ${bad} is not allowed; use npm audit with --json, --omit=dev, or --audit-level=.` : null;
  }

  return "Only read-only git commands and npm audit are allowed. Use Read, Grep, and Glob for files.";
}

/**
 * The command as it should run. Git runs hooks from `.githooks/`, a tracked folder (core.hooksPath),
 * so a checked-out branch could add one that `git status` or `git fetch` starts. This turns off
 * hooks, the file system monitor, and index refreshes. Call it only on a command `refusal` accepts.
 *
 * @param {string} command
 * @returns {string}
 */
export function hardened(command) {
  return command
    .trim()
    .replace(/^git(?=\s)/, "git --no-optional-locks -c core.hooksPath=/dev/null -c core.fsmonitor=false");
}
