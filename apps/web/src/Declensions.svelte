<script lang="ts">
  import mosaic from "./assets/santa-maria-maggiore-apse.jpg";
  import ParadigmExamples, { type ParadigmGroup } from "./ParadigmExamples.svelte";
  import ParadigmSearch from "./ParadigmSearch.svelte";

  const CASES = ["Nominative", "Genitive", "Dative", "Accusative", "Ablative", "Vocative"] as const;

  const GROUPS: readonly ParadigmGroup<"singular" | "plural">[] = [
    {
      name: "I",
      examples: [
        {
          principal: "puella, puellae",
          detail: "feminine · girl",
          forms: {
            singular: ["puella", "puellae", "puellae", "puellam", "puellā", "puella"],
            plural: ["puellae", "puellārum", "puellīs", "puellās", "puellīs", "puellae"],
          },
        },
      ],
    },
    {
      name: "II",
      examples: [
        {
          principal: "amīcus, amīcī",
          detail: "masculine · friend",
          forms: {
            singular: ["amīcus", "amīcī", "amīcō", "amīcum", "amīcō", "amīce"],
            plural: ["amīcī", "amīcōrum", "amīcīs", "amīcōs", "amīcīs", "amīcī"],
          },
        },
        {
          principal: "puer, puerī",
          detail: "masculine in -er, keeps the e · boy",
          note: "No -us ending: the nominative and vocative singular are just puer, and the e stays in every other form. gener (son-in-law) and socer (father-in-law) follow this pattern, and vir, virī (man) declines the same way.",
          forms: {
            singular: ["puer", "puerī", "puerō", "puerum", "puerō", "puer"],
            plural: ["puerī", "puerōrum", "puerīs", "puerōs", "puerīs", "puerī"],
          },
        },
        {
          principal: "liber, librī",
          detail: "masculine in -er, drops the e · book",
          note: "Most nouns in -er drop the e after the nominative and vocative singular, as ager, agrī (field) and magister, magistrī (teacher) do. The genitive in the dictionary entry shows which kind a noun is.",
          forms: {
            singular: ["liber", "librī", "librō", "librum", "librō", "liber"],
            plural: ["librī", "librōrum", "librīs", "librōs", "librīs", "librī"],
          },
        },
        {
          principal: "bellum, bellī",
          detail: "neuter · war",
          forms: {
            singular: ["bellum", "bellī", "bellō", "bellum", "bellō", "bellum"],
            plural: ["bella", "bellōrum", "bellīs", "bella", "bellīs", "bella"],
          },
        },
      ],
    },
    {
      name: "III",
      examples: [
        {
          principal: "rēx, rēgis",
          detail: "masculine · king",
          note: "Feminine nouns of the III declension follow the same pattern.",
          forms: {
            singular: ["rēx", "rēgis", "rēgī", "rēgem", "rēge", "rēx"],
            plural: ["rēgēs", "rēgum", "rēgibus", "rēgēs", "rēgibus", "rēgēs"],
          },
        },
        {
          principal: "corpus, corporis",
          detail: "neuter · body",
          forms: {
            singular: ["corpus", "corporis", "corporī", "corpus", "corpore", "corpus"],
            plural: ["corpora", "corporum", "corporibus", "corpora", "corporibus", "corpora"],
          },
        },
        {
          principal: "mare, maris",
          detail: "neuter i-stem · sea",
          note: "Neuter i-stems in -e, -al, and -ar differ from corpus in three places: ablative singular -ī, nominative and accusative plural -ia, genitive plural -ium. animal and exemplar follow this pattern.",
          forms: {
            singular: ["mare", "maris", "marī", "mare", "marī", "mare"],
            plural: ["maria", "marium", "maribus", "maria", "maribus", "maria"],
          },
        },
      ],
    },
    {
      name: "IV",
      examples: [
        {
          principal: "manus, manūs",
          detail: "feminine · hand",
          forms: {
            singular: ["manus", "manūs", "manuī", "manum", "manū", "manus"],
            plural: ["manūs", "manuum", "manibus", "manūs", "manibus", "manūs"],
          },
        },
      ],
    },
    {
      name: "V",
      examples: [
        {
          principal: "diēs, diēī",
          detail: "masculine · day",
          forms: {
            singular: ["diēs", "diēī", "diēī", "diem", "diē", "diēs"],
            plural: ["diēs", "diērum", "diēbus", "diēs", "diēbus", "diēs"],
          },
        },
      ],
    },
  ];
</script>

<main class="page">
  <img
    class="ground"
    src={mosaic}
    width="1800"
    height="1197"
    alt="Apse mosaic of the Coronation of the Virgin in Santa Maria Maggiore: Christ crowning Mary, with saints and angels on a gold ground."
  />

  <article class="card">
    <p class="where">Santa Maria Maggiore, Rome</p>
    <h1>Declensions</h1>
    <p class="lede">Example paradigms for the five declensions. Macrons mark long vowels.</p>

    <ParadigmSearch kind="noun" />

    <ParadigmExamples
      groups={GROUPS}
      rowHeading="Case"
      rows={CASES}
      columns={[
        { key: "singular", heading: "Singular" },
        { key: "plural", heading: "Plural" },
      ]}
    />

    <p class="note">
      puella, amīcus, puer, liber, bellum, rēx, corpus, and mare are in the dictionary. manus and diēs are the usual
      models for the IV and V declensions.
    </p>

    <p class="note">
      For ordinary places, Latin uses <span lang="la">in</span> with the ablative (<span lang="la">in hortō</span>, “in
      the garden”). Names of towns, cities, and small islands are different: they use the locative case, with no
      preposition. The locative is not the genitive, though the two look alike in the first and second declension
      singular: “in Rome” is <span lang="la">Rōmae</span>, “at Corinth” <span lang="la">Corinthī</span>. Plural names
      use the ablative plural form: “in Athens” is <span lang="la">Athēnīs</span>, “in Pompeii”
      <span lang="la">Pompēiīs</span> (not the genitive <span lang="la">Pompēiōrum</span>). Third-declension names end
      in -ī or -e: <span lang="la">Carthāginī</span> or <span lang="la">Carthāgine</span>, “at Carthage.” A few common
      nouns keep it too: <span lang="la">domī</span> (at home), <span lang="la">rūrī</span> (in the country),
      <span lang="la">humī</span> (on the ground). Where a noun has a locative, its dictionary table shows it in a Locative
      row.
    </p>

    <p class="credit">
      Photograph: Coronation of the Virgin, apse mosaic of Santa Maria Maggiore,
      <a href="https://commons.wikimedia.org/wiki/File:Apse_mosaic_SM_Maggiore.jpg">Marie-Lan Nguyen</a>
      (public domain).
    </p>
  </article>
</main>

<style>
  .page {
    position: relative;
    min-height: calc(100vh - 3.25rem);
    padding: clamp(4.5rem, 16vh, 9rem) 1.25rem 3rem;
  }

  .ground {
    position: fixed;
    z-index: 0;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center 42%;
    pointer-events: none;
  }

  .card {
    position: relative;
    z-index: 1;
    max-width: 42rem;
    margin: 0 auto;
    padding: 1.7rem 1.75rem 1.3rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    outline: 1px solid var(--line);
    outline-offset: -5px;
    background: var(--sheet);
    box-shadow: var(--shadow);
  }

  .where,
  .lede,
  .note,
  .credit {
    color: var(--muted);
  }

  .where {
    margin: 0 0 0.5rem;
    text-align: center;
    font-family: var(--display);
    font-size: 0.72rem;
    letter-spacing: 0.18em;
  }

  h1 {
    margin: 0;
    font-size: clamp(1.9rem, 6.5vw, 2.4rem);
    text-align: center;
    letter-spacing: 0.05em;
  }

  .lede {
    margin: 0.4rem 0 0;
    text-align: center;
  }

  .lede::after {
    content: "";
    display: block;
    width: 4rem;
    margin: 1rem auto 0;
    border-top: 1px solid var(--rule);
  }

  .note {
    margin: 1.15rem 0 0;
    font-size: 0.9rem;
  }

  .credit {
    margin: 1.4rem 0 0;
    padding-top: 0.75rem;
    border-top: 1px solid var(--line);
    font-size: 0.85rem;
    line-height: 1.45;
  }

  .credit a {
    color: inherit;
  }

  a:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
</style>
