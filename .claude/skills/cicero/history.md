# Cicero: Roman history items

Read this only when a change (or `--audit`) has Roman history content: the History tab,
`apps/web/src/roman-history.ts` and `apps/web/src/History.svelte`. `SKILL.md` gives the rest of
the procedure; its rules on fixing, asking, and reporting apply here too. Items about the Church
or Christians are `/jerome`'s, even when the rest of the item is about an emperor.

## Find the items

Run `cicero history --skill cicero` for the page's data as a numbered checklist with `file:line`,
and check the items on changed lines (with `--audit`, all of them). In `History.svelte`, check the
text the page shows: headings, captions, the lede, credits.

An item is one era, rank, emperor, or god: its Latin title, the English, and the description.
Check the title like any other Latin, in the context of its era: a Late Empire title may be late
Latin, if it is attested in that period (the *Notitia Dignitatum*, the Theodosian Code).

## Check every claim

List every claim the text makes and check each:

- **Facts:** dates and periods, numbers (how many officers, men, years, months), names of
  people, places, and laws, and who created, held, or changed an office when.
- **What the office was:** its powers and duties as stated, who chose the holder and how,
  its rank against the others, and that it belongs to the era it is listed under (a title
  shown for the Kingdom must be attested for the Kingdom, not only later).
- **The English title:** a usual rendering in standard references, or a faithful literal
  one; no modern term presented as a Roman title. A modern scholarly name must say so
  (the precedent: "duumviri perduellionis" was dropped from the Kingdom ranks).
- **Tradition against fact:** the Kingdom and early Republic come to us from much later
  writers. A claim about them must be hedged ("tradition credits", "is said to") unless
  sound evidence supports it; flag a legend stated as fact.
- **Etymologies** the text gives (`optio` from `optare`) are checked against Lewis & Short
  or an ancient grammarian (Varro, Festus), like any Latin.
- **Simplification:** a one-line reference has to simplify. That is fine when what it says
  is true for the usual case; it is an error when it is false, or true only of an exception.

## Sources

| Source | How | Use it for |
| --- | --- | --- |
| Ancient authors in Latin (The Latin Library) | `cicero web latinlibrary <path> --find <words>`: Livy (`livy/liv.1.shtml`), Caesar, Tacitus, Suetonius, the *Res Gestae* (`resgestae.html`), Vegetius (`vegetius2.html`), Ammianus, the *Notitia Dignitatum* (`notitia.html`) | the primary evidence for a claim and its exact wording |
| Ancient authors in English (LacusCurtius) | `cicero web lacus E/Roman/Texts/home.html` lists the texts; then e.g. `cicero web lacus 'E/Roman/Texts/Cassius_Dio/53*.html' --find <words>` | Polybius, Dio, Suetonius, Ammianus, Frontinus in translation, to find a passage quickly (confirm wording in the Latin) |
| Smith, *Dictionary of Greek and Roman Antiquities* (1875), LacusCurtius | `cicero web smith <Article>` (e.g. `Dictator`, `Praefectus_Praetorio`); `cicero web smith home --find <word>` finds the file name | institutions and offices, with citations of the ancient passages; dated in places |
| Livius.org (Jona Lendering) | `cicero web livius <path>` (e.g. `articles/concept/dictator/`) | modern reference articles citing their sources; corroboration and leads |

Smith is 150 years old: where it is the only source and modern scholarship may differ (dates of
reforms, numbers in the army, the early kings), check the ancient passage it cites, and treat a
conflict with Livius.org as a judgment call. Wikipedia and other encyclopedias without cited
sources never verify anything; `WebSearch` may point to the passage, which is then read in a
source in these tables. Perseus (`www.perseus.tufts.edu`) now answers automated requests with a cookie
page: do not work around it.

The Latin of a title is checked against the sources in `SKILL.md`.

## The bar for Verified

Each claim is shown by an ancient source read in its text, or by two of the references above that
agree (Smith and Livius.org), with no reputable source against it. Note the passage
(`Livy 2.18`, `Suet. Aug. 58`, `Smith, Dictator`).

## Fix or ask

**Clear error:** a date, number, or name that the ancient source and a reference both show to be
wrong, fixed by changing only that fact; or a legend stated as fact, fixed by adding the hedge.

**Judgment call:** reputable sources disagree; a description needs rewriting rather than one fact
changed; a rank may not belong on the page at all.

After fixing, run `npm test -w web` (it includes `roman-history.test.ts`).

## Report

A table of its own with the columns of the Latin one, the sources being passages
(`Livy 2.18; Smith, Dictator`), and a last line of its own: **Roman history: verified** or
**Roman history: open items**.
