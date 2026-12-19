// db-fix 0051: give cross-reference stub entries the meaning Lewis & Short prints elsewhere.
//
// Problem. Lewis & Short print most adverbs at the end of the article of the
// adjective (or participle, noun, verb) they come from: the entry for fortiter
// is only "v. fortis", and its text sits in the fortis article. The import turned
// the pointer into a sense, "Fin." (end of article), "Fin. B.", or "P. a. fin.",
// so 1,600 word pages show "Fin." as the whole definition. The audit counts them
// under "Entries whose only senses are cross-reference stubs".
//
// Fix. For every entry whose senses are all stubs, take the target word from
// main_notes ("v. 1. laetus", "from habeo"), find that article, and look in its
// senses for the paragraph that starts with the entry's own headword, matched
// ignoring macrons, breves and hyphens:
//   - a whole sense that opens with the headword ("Vălĭdē, strongly, ..."), taken
//     with its sub-senses; or
//   - the tail of a sense that has the headword after an "Adv." marker or before
//     an "adv." label ("... .—Adv.: abdĭtē, secretly, ..."), taken to the end of
//     that sense (its sub-senses are left alone, because they may belong to the
//     adjective).
// The stub is replaced by the Lewis & Short wording, copied unchanged except that
// a missing space between a comma and a following citation ("alunt,Plaut.") is put
// back. The target article is not touched. Nothing is translated or invented.
//
// A match must be unique for the entry: when the article has two different
// candidate paragraphs, or only a variant-spelling note ("Old form asperĭter:"),
// the entry is left alone and reported. Entries are rewritten as a whole (they
// have no other sense), so path, depth, ordinal, sort_key and parent links are
// rebuilt the way the import numbers them. A second run finds no stub-only
// entries that it can resolve and changes nothing.
//
// Usage:
//   node apps/api/db-fixes/0051-resolve-crossref-stubs.mjs [--db <path>] [--apply] [--samples N] [--list <bucket>]

import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const opt = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const databaseFile = opt("--db", fileURLToPath(new URL("../lewis_short.db", import.meta.url)));
const samples = Number(opt("--samples", 3));
const listBucket = opt("--list", null);

// Same pattern as the audit (db-audit/audit.mjs, section 12).
const STUB = /^(?:P\.\s*a\.\s*)?fin\.(?:\s*[A-Z]\.?)?$|^Adv{1,2}\.?$/i;

// The audit counts a quotation glued to its citation ("alunt,Plaut."); do not copy that damage.
const AUTHORS =
  "Cic|Plaut|Verg|Ov|Hor|Liv|Plin|Ter|Caes|Tac|Quint|Sen|Lucr|Cat|Juv|Mart|Suet|Sall|Varr|Col|Prop|Tib|Stat|Luc|Val|Gell|Nep|Curt|Just|Vulg|App|Lact|Aug|Hier|Tert|Pall|Cels|Enn|Fest|Non|Dig|Cod|Prud|Sil|Claud|Amm|Macr|Mel|Vitr|Petr|Sid|Serv|id";
const GLUED = new RegExp(String.raw`([\p{Ll}][,:;])(${AUTHORS}\.)`, "gu");
const unglue = (text) => text.replace(GLUED, "$1 $2");

/** Lower-case, no macrons or breves, no hyphens; same length as the input so indexes carry over. */
function fold(text) {
  let out = "";
  for (const ch of text) {
    const base = ch.normalize("NFD")[0].toLowerCase();
    if (ch === "-" || ch === "‑") out += "\u0000";
    else if (/[̀-ͯ]/.test(ch)) out += "\u0000";
    else out += base.length === 1 ? base : ch;
  }
  return out;
}
/** fold() with the filler characters removed (for comparing words). */
const word = (text) => fold(text).replaceAll("\u0000", "");

const db = new DatabaseSync(databaseFile);
const entries = new Map(
  db
    .prepare(`SELECT entry_key, part_of_speech, main_notes FROM entries`)
    .all()
    .map((e) => [e.entry_key, e]),
);
const sensesByEntry = new Map();
for (const s of db.prepare(`SELECT * FROM senses ORDER BY entry_key, sort_key`).all()) {
  if (!sensesByEntry.has(s.entry_key)) sensesByEntry.set(s.entry_key, []);
  sensesByEntry.get(s.entry_key).push(s);
}
const keysByLemma = new Map();
for (const key of entries.keys()) {
  const lemma = word(key.replace(/\d+$/, ""));
  if (!keysByLemma.has(lemma)) keysByLemma.set(lemma, []);
  keysByLemma.get(lemma).push(key);
}

/** Target lemma and optional homograph number from main_notes ("v. 1. laetus", "from habeo, q. v."). */
function targetOf(notes) {
  const m = /(?:\bv\.?(?=\s)|\bfrom)\s+(?:(\d)\.\s+)?([\p{L}-]+)/u.exec(notes ?? "");
  return m ? { number: m[1] ?? null, lemma: word(m[2]) } : null;
}

/** Candidate target keys, honouring a homograph number when the lemma has several entries. */
function targetKeys(target) {
  const keys = keysByLemma.get(target.lemma) ?? [];
  if (target.number) {
    const numbered = keys.filter((k) => k.endsWith(target.number));
    if (numbered.length) return numbered;
  }
  return keys;
}

const ADV_BEFORE =
  /(?:^|[.\u2014;:)]|\s)(?:hence,?\s*)?\*?\s*adv\.?\s*[:,]?\s*(?:\([^)]{0,40}\)\s*[:,]?\s*)?\*?\s*$|(?:^|[.\u2014;:)])\s*hence,?\s*\*?\s*$/;
const ADV_AFTER = /^[^.;]{0,50}?\badv\b/;
// What may stand in front of a headword that opens its own sense.
const FORM_START =
  /^(?:(?:in a\s+)?(?:old|class|usu|usual|anteclass|post-class|late|collat|archaic|contr)\.?\s*)?forms?\s*[:,]?\s*$/;
const SENSE_START = /^(?:\*\s*)?(?:adv\.?\s*[:,]?\s*)?(?:\((?:acc\. to|in)[^)]{0,30}\)\s*)?(?:\*\s*)?$/;
// "Old form asperĭter:" is a note about spelling, not the adverb's paragraph.
const VARIANT = /\bforms?\s*$/;
// The text after the headword must open with a gloss in words, not with a bare citation ("Plaut. Curc. 5").
const GLOSS = /^[\s,.;]*(?:[Aa]dv\.?,?\s*)?(?:\([^)]{0,120}\)\s*,?\s*)?[\p{Ll}\u0300-\u036f]{2,}/u;

/**
 * Find the paragraph for `headword` in one target article.
 * Returns [{ senseId, mode: "sense" | "tail", start }].
 */
function findParagraphs(headwords, rows) {
  const hits = [];
  for (const row of rows) {
    const text = row.sense_text ?? "";
    const f = fold(text);
    for (const hw of headwords) {
      // Walk matches of the headword as a whole word in the folded text.
      const pattern = new RegExp(`(?<![a-z])${[...hw].join("\u0000*")}(?![a-z])`, "g");
      for (const m of f.matchAll(pattern)) {
        const i = m.index;
        const before = f.slice(0, i).replaceAll("\u0000", "");
        const after = f.slice(i + m[0].length).replaceAll("\u0000", "");
        const formStart = FORM_START.test(before);
        if (VARIANT.test(before.slice(-25)) && !formStart) continue;
        // "Old form asperĭter, roughly, harshly: ..." is the entry's own paragraph, but only when a gloss comes before the first colon.
        if (
          formStart &&
          !/[\p{L}]{3,}/u.test(
            text
              .slice(i + m[0].length)
              .split(":")[0]
              .replace(/\([^)]*\)/g, ""),
          )
        )
          continue;
        // "Adv.: cau-tē." alone: the meanings follow as the next senses, each opening "(Acc. to ...)".
        if (!GLOSS.test(text.slice(i + m[0].length))) {
          if (/^[\s.*,;)]*$/.test(after) && ADV_BEFORE.test(before.slice(-40)))
            hits.push({ senseId: row.sense_id, mode: "bare", start: i, row });
          continue;
        }
        if (SENSE_START.test(before) || formStart) hits.push({ senseId: row.sense_id, mode: "sense", start: i, row });
        else if (ADV_BEFORE.test(before.slice(-40)) || ADV_AFTER.test(after))
          hits.push({ senseId: row.sense_id, mode: "tail", start: i, row });
      }
    }
  }
  return hits;
}

/** True when the paragraph says what the word means, not only its inflection ("ascendens, entis, P. a."). */
function hasGloss(text) {
  const rest = text
    .replace(/\([^)]*\)/g, " ")
    .replace(/\bP\. a\.|\badv\.|\bsubst\.|\bplur\.|\bsing\./g, " ")
    .replace(/^[^\s,;:]*/, " "); // the headword itself
  const words = rest.match(/(?<![\p{L}\u0300-\u036f])[\p{Ll}\u0300-\u036f]{3,}/gu) ?? [];
  return words.some((w) => !["entis", "antis", "orum", "ōrum", "ium", "ĭum", "the", "and", "same"].includes(w));
}

/** Cut a tail where a second, unrelated section of the article begins. */
function trimTail(text) {
  const cut = /\s*[—-]\s*(?:\*\s*)?(?:Subst\.|Neutr\.|As subst\.|B\.\s|II\.\s)/.exec(text);
  return cut && cut.index > 20 ? text.slice(0, cut.index) : text;
}

// Quantity slips in the parent article's printing of the headword, where the entry's own header
// (main_notes) has the long vowel: the adverb ending -ē, and -ōsus. Applied to the first mention in the copied text.
const HEADWORD_FIXES = {
  curiose: ["cūrĭŏsē", "cūrĭōsē"],
  eximie: ["exĭmĭe", "exĭmĭē"],
  facete: ["făcēte", "făcētē"],
  fatue: ["fătŭe", "fătuē"],
  floride: ["flōrĭde", "flōrĭdē"],
};

const buckets = {
  fixed: [],
  ambiguous: [], // more than one candidate paragraph
  noParagraph: [], // target found, no paragraph opens with the headword
  variantOnly: [], // only an "Old form ..." note found
  noTarget: [], // main_notes name no usable target
  noTargetEntry: [], // target word is not an entry
};
const plans = [];

for (const [key, rows] of sensesByEntry) {
  if (!rows.every((r) => STUB.test((r.sense_text ?? "").trim()))) continue;
  const entry = entries.get(key);
  if (!entry) continue;
  const stubText = rows.map((r) => r.sense_text.trim()).join(" | ");
  const target = targetOf(entry.main_notes);
  if (!target) {
    buckets.noTarget.push({ key, note: entry.main_notes, stub: stubText });
    continue;
  }
  const targets = targetKeys(target).filter((k) => k !== key);
  if (!targets.length) {
    buckets.noTargetEntry.push({ key, note: entry.main_notes, stub: stubText });
    continue;
  }
  // Headwords to look for: the key and the first word of main_notes (usually the marked headword).
  const headwords = new Set([word(key.replace(/\d+$/, ""))]);
  const first = /^([\p{L}-]+)/u.exec(entry.main_notes ?? "");
  // The marked headword ("Gallĭce"), not a stray "v" from "v. patrocinor".
  if (first && word(first[1]).length >= 3 && word(first[1]).slice(0, 3) === word(key).slice(0, 3))
    headwords.add(word(first[1]));
  const hits = targets.flatMap((t) =>
    findParagraphs([...headwords], sensesByEntry.get(t) ?? []).map((h) => ({ ...h, target: t })),
  );
  // The same sense can match twice (key and note spelling); keep one hit per sense.
  const seen = new Set();
  let unique = hits.filter((h) => (seen.has(h.senseId) ? false : seen.add(h.senseId)));
  // A sense taken with its sub-senses already covers matches inside those sub-senses.
  unique = unique.filter(
    (h) =>
      !unique.some(
        (o) =>
          o !== h && o.mode === "sense" && o.target === h.target && h.row.sort_key.startsWith(`${o.row.sort_key}.`),
      ),
  );
  if (!unique.length) {
    buckets.noParagraph.push({ key, note: entry.main_notes, stub: stubText, targets });
    continue;
  }
  if (unique.length > 1) {
    buckets.ambiguous.push({
      key,
      note: entry.main_notes,
      stub: stubText,
      hits: unique.map((h) => `${h.target} ${h.row.path}`),
    });
    continue;
  }
  const hit = unique[0];
  const rowsOfTarget = sensesByEntry.get(hit.target);
  let items; // [{ text, depth }] relative; first is the root
  if (hit.mode === "sense") {
    const base = hit.row.depth;
    const subtree = rowsOfTarget.filter(
      (r) => r.sort_key === hit.row.sort_key || r.sort_key.startsWith(`${hit.row.sort_key}.`),
    );
    // Stop at a sub-sense that opens another word of its own ("Ignaviter, lazily"): it is a related adverb, not part of this one.
    const OTHER_WORD = /^([A-Z\u0100-\u017f][\p{L}\u0300-\u036f-]{3,})(?:\s*\([^)]{0,30}\))?,/u;
    const LABELS = new Set(["Trop", "Lit", "Transf", "Esp", "Absol", "Comp", "Sup", "Hence", "Also", "Once", "Only"]);
    const stop = subtree.findIndex((r, n) => {
      const m = n > 0 ? OTHER_WORD.exec(r.sense_text ?? "") : null;
      return m && !LABELS.has(m[1]);
    });
    items = (stop > 0 ? subtree.slice(0, stop) : subtree).map((r) => ({ text: r.sense_text, depth: r.depth - base }));
  } else if (hit.mode === "bare") {
    const at = rowsOfTarget.findIndex((r) => r.sense_id === hit.row.sense_id);
    const followers = []; // { row, depth }
    let top = null;
    for (const r of rowsOfTarget.slice(at + 1)) {
      if (/^\(Acc\. to/.test(r.sense_text ?? "")) {
        top = r;
        followers.push({ row: r, depth: 1 });
      } else if (top && r.sort_key.startsWith(`${top.sort_key}.`)) {
        followers.push({ row: r, depth: 1 + r.depth - top.depth });
      } else break;
    }
    if (!followers.length) {
      buckets.noParagraph.push({ key, note: entry.main_notes, stub: stubText, targets });
      continue;
    }
    const marker = /(?:hence,?\s*)?\*?\s*adv\.?\s*[:,]?\s*(?:\([^)]{0,40}\)\s*[:,]?\s*)?\*?\s*$/i.exec(
      hit.row.sense_text.slice(0, hit.start),
    );
    items = [
      { text: hit.row.sense_text.slice(marker ? marker.index : hit.start).replace(/^[\s*]+|[\s*]+$/g, ""), depth: 0 },
      ...followers.map((f) => ({ text: f.row.sense_text, depth: f.depth })),
    ];
  } else {
    items = [{ text: trimTail(hit.row.sense_text.slice(hit.start).replace(/^[\s*]+/, "")), depth: 0 }];
  }
  items = items
    .map((i) => ({ ...i, text: unglue(i.text.trim()).replace(/\s*[\u2014*]+\s*$/, "") }))
    .filter((i, n) => n === 0 || i.text);
  if (!items[0].text || (hit.mode !== "bare" && (items[0].text.length < 25 || !hasGloss(items[0].text)))) {
    buckets.noParagraph.push({ key, note: entry.main_notes, stub: stubText, targets });
    continue;
  }
  const [slip, fixed] = HEADWORD_FIXES[key] ?? [];
  if (slip) items[0].text = items[0].text.replace(slip, fixed);
  const plan = {
    key,
    source: `${hit.target} ${hit.row.path} (${hit.mode})`,
    stub: stubText,
    items,
    keepId: rows[0].sense_id,
    dropIds: rows.slice(1).map((r) => r.sense_id),
  };
  plans.push(plan);
  buckets.fixed.push(plan);
}

// ---- write -----------------------------------------------------------------
if (apply) {
  const setText = db.prepare(`UPDATE senses SET sense_text = ? WHERE sense_id = ?`);
  const setPlace = db.prepare(
    `UPDATE senses SET parent_sense_id = ?, ordinal = ?, depth = ?, path = ?, sort_key = ? WHERE sense_id = ?`,
  );
  const remove = db.prepare(`DELETE FROM senses WHERE sense_id = ?`);
  const insert = db.prepare(
    `INSERT INTO senses (entry_key, parent_sense_id, ordinal, depth, path, sort_key, sense_text) VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  db.exec("BEGIN");
  try {
    for (const plan of plans) {
      for (const id of plan.dropIds) remove.run(id);
      setText.run(plan.items[0].text, plan.keepId);
      setPlace.run(null, 1, 0, "1", "01", plan.keepId);
      // Rebuild the sub-senses with the import's numbering: ordinal among siblings, "3.6.1", "03.06.01".
      const stack = [{ id: plan.keepId, depth: 0, path: "1", sort: "01", children: 0 }];
      for (const item of plan.items.slice(1)) {
        const depth = Math.max(1, Math.min(item.depth, stack.length));
        stack.length = depth; // parent is the nearest earlier item one level up
        const parent = stack[depth - 1];
        parent.children += 1;
        const ordinal = parent.children;
        const path = `${parent.path}.${ordinal}`;
        const sort = `${parent.sort}.${String(ordinal).padStart(2, "0")}`;
        const id = Number(insert.run(plan.key, parent.id, ordinal, depth, path, sort, item.text).lastInsertRowid);
        stack.push({ id, depth, path, sort, children: 0 });
      }
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
db.close();

// ---- report ----------------------------------------------------------------
const clip = (s, n) => (s.length > n ? `${s.slice(0, n)}...` : s);
const verb = apply ? "" : "would ";
const kindOf = (item) => {
  const pos = entries.get(item.key)?.part_of_speech ?? "";
  return [/adv/i.test(pos) ? "adverb" : "other", /fin\.\s*[A-Za-z]\.?$/i.test(item.stub) ? "lettered" : "plain"].join(
    "/",
  );
};
console.log("by kind (part of speech / stub letter):");
for (const [name, list] of Object.entries(buckets)) {
  const counts = {};
  for (const item of list) counts[kindOf(item)] = (counts[kindOf(item)] ?? 0) + 1;
  console.log(`  ${name.padEnd(14)} ${JSON.stringify(counts)}`);
}
console.log(
  `${verb}resolve ${buckets.fixed.length} of ${Object.values(buckets).reduce((a, b) => a + b.length, 0)} stub-only entries`,
);
for (const [name, list] of Object.entries(buckets)) {
  console.log(`  ${name}: ${list.length}`);
  const show = listBucket === name ? list : list.slice(0, samples);
  for (const item of show) {
    if (name === "fixed")
      console.log(
        `    ${item.key}  <- ${item.source}: ${clip(item.items[0].text, +opt("--width", 110))}${item.items.length > 1 ? `  (+${item.items.length - 1} sub-senses)` : ""}`,
      );
    else
      console.log(
        `    ${item.key}  [${clip(item.note ?? "", 40)}] ${item.stub}${item.hits ? `  hits: ${item.hits.join(", ")}` : ""}${item.targets ? `  targets: ${item.targets.join(",")}` : ""}`,
      );
  }
}
if (opt("--show", null)) {
  for (const key of opt("--show", "").split(",")) {
    const plan = plans.find((p) => p.key === key);
    console.log(`\n== ${key} <- ${plan?.source}`);
    for (const item of plan?.items ?? []) console.log(`${"  ".repeat(item.depth + 1)}${clip(item.text, 220)}`);
  }
}
