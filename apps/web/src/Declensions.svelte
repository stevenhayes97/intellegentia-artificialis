<script lang="ts">
  import mosaic from "./assets/santa-maria-maggiore-apse.jpg";
  import ParadigmSearch from "./ParadigmSearch.svelte";
  import ParadigmTabs from "./ParadigmTabs.svelte";

  const CASES = [
    "Nominative",
    "Genitive",
    "Dative",
    "Accusative",
    "Ablative",
    "Vocative",
  ] as const;

  type Example = {
    principal: string;
    detail: string;
    singular: readonly string[];
    plural: readonly string[];
    note?: string;
  };

  type Group = {
    name: string;
    examples: readonly Example[];
  };

  const GROUPS: readonly Group[] = [
    {
      name: "I",
      examples: [
        {
          principal: "puella, puellae",
          detail: "feminine · girl",
          singular: ["puella", "puellae", "puellae", "puellam", "puellā", "puella"],
          plural: ["puellae", "puellārum", "puellīs", "puellās", "puellīs", "puellae"],
        },
      ],
    },
    {
      name: "II",
      examples: [
        {
          principal: "amīcus, amīcī",
          detail: "masculine · friend",
          singular: ["amīcus", "amīcī", "amīcō", "amīcum", "amīcō", "amīce"],
          plural: ["amīcī", "amīcōrum", "amīcīs", "amīcōs", "amīcīs", "amīcī"],
        },
        {
          principal: "puer, puerī",
          detail: "masculine in -er, keeps the e · boy",
          note: "No -us ending: the nominative and vocative singular are just puer, and the e stays in every other form. gener (son-in-law) and socer (father-in-law) follow this pattern, and vir, virī (man) declines the same way.",
          singular: ["puer", "puerī", "puerō", "puerum", "puerō", "puer"],
          plural: ["puerī", "puerōrum", "puerīs", "puerōs", "puerīs", "puerī"],
        },
        {
          principal: "liber, librī",
          detail: "masculine in -er, drops the e · book",
          note: "Most nouns in -er drop the e after the nominative and vocative singular, as ager, agrī (field) and magister, magistrī (teacher) do. The genitive in the dictionary entry shows which kind a noun is.",
          singular: ["liber", "librī", "librō", "librum", "librō", "liber"],
          plural: ["librī", "librōrum", "librīs", "librōs", "librīs", "librī"],
        },
        {
          principal: "bellum, bellī",
          detail: "neuter · war",
          singular: ["bellum", "bellī", "bellō", "bellum", "bellō", "bellum"],
          plural: ["bella", "bellōrum", "bellīs", "bella", "bellīs", "bella"],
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
          singular: ["rēx", "rēgis", "rēgī", "rēgem", "rēge", "rēx"],
          plural: ["rēgēs", "rēgum", "rēgibus", "rēgēs", "rēgibus", "rēgēs"],
        },
        {
          principal: "corpus, corporis",
          detail: "neuter · body",
          singular: ["corpus", "corporis", "corporī", "corpus", "corpore", "corpus"],
          plural: ["corpora", "corporum", "corporibus", "corpora", "corporibus", "corpora"],
        },
        {
          principal: "mare, maris",
          detail: "neuter i-stem · sea",
          note: "Neuter i-stems in -e, -al, and -ar differ from corpus in three places: ablative singular -ī, nominative and accusative plural -ia, genitive plural -ium. animal and exemplar follow this pattern.",
          singular: ["mare", "maris", "marī", "mare", "marī", "mare"],
          plural: ["maria", "marium", "maribus", "maria", "maribus", "maria"],
        },
      ],
    },
    {
      name: "IV",
      examples: [
        {
          principal: "manus, manūs",
          detail: "feminine · hand",
          singular: ["manus", "manūs", "manuī", "manum", "manū", "manus"],
          plural: ["manūs", "manuum", "manibus", "manūs", "manibus", "manūs"],
        },
      ],
    },
    {
      name: "V",
      examples: [
        {
          principal: "diēs, diēī",
          detail: "masculine · day",
          singular: ["diēs", "diēī", "diēī", "diem", "diē", "diēs"],
          plural: ["diēs", "diērum", "diēbus", "diēs", "diēbus", "diēs"],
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

    <ParadigmTabs labels={GROUPS.map((group) => group.name)}>
      {#snippet children(selected)}
        {@const group = GROUPS.find((item) => item.name === selected) ?? GROUPS[0]}
        {#each group.examples as example, index (example.principal)}
          <div class="table-wrap" class:lead={index === 0}>
            <table>
              <caption>
                <span class="kicker">Default</span>
                <span class="principal" lang="la">{example.principal}</span>
                <span class="detail">{example.detail}</span>
              </caption>
              <thead>
                <tr>
                  <th scope="col">Case</th>
                  <th scope="col">Singular</th>
                  <th scope="col">Plural</th>
                </tr>
              </thead>
              <tbody>
                {#each CASES as caseName, formIndex}
                  <tr>
                    <th scope="row">{caseName}</th>
                    <td class="form" lang="la">{example.singular[formIndex]}</td>
                    <td class="form" lang="la">{example.plural[formIndex]}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
            {#if example.note}
              <p class="example-note">{example.note}</p>
            {/if}
          </div>
        {/each}
      {/snippet}
    </ParadigmTabs>

    <p class="note">
      puella, amīcus, puer, liber, bellum, rēx, corpus, and mare are in the dictionary. manus and diēs are the usual models
      for the IV and V declensions.
    </p>

    <p class="note">
      For ordinary places, Latin uses <span lang="la">in</span> with the ablative (<span lang="la">in hortō</span>,
      “in the garden”). Names of towns, cities, and small islands are different: they use the locative case, with no
      preposition. The locative is not the genitive, though the two look alike in the first and second declension
      singular: “in Rome” is <span lang="la">Rōmae</span>, “at Corinth” <span lang="la">Corinthī</span>. Plural names
      use the ablative plural form: “in Athens” is <span lang="la">Athēnīs</span>, “in Pompeii”
      <span lang="la">Pompēiīs</span> (not the genitive <span lang="la">Pompēiōrum</span>). Third-declension names
      end in -ī or -e: <span lang="la">Carthāginī</span> or <span lang="la">Carthāgine</span>, “at Carthage.” A few
      common nouns keep it too: <span lang="la">domī</span> (at home), <span lang="la">rūrī</span> (in the country),
      <span lang="la">humī</span> (on the ground). Where a noun has a locative, its dictionary table shows it in a
      Locative row.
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
  .detail,
  .kicker,
  .example-note,
  .note,
  .credit,
  thead th,
  th[scope="row"] {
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

  .table-wrap {
    overflow-x: auto;
  }

  table {
    width: 100%;
    border-collapse: collapse;
  }

  caption {
    margin: 0.85rem 0 0.35rem;
    text-align: left;
    caption-side: top;
  }

  .table-wrap.lead caption {
    margin-top: 0;
  }

  .kicker {
    display: block;
    font-family: var(--display);
    font-size: 0.68rem;
    letter-spacing: 0.16em;
  }

  .principal {
    font-size: 1.15rem;
  }

  .detail {
    margin-left: 0.45rem;
  }

  th,
  td {
    padding: 0.32rem 0.75rem 0.32rem 0;
    text-align: left;
    vertical-align: baseline;
    border-bottom: 1px solid var(--line);
    font-weight: normal;
  }

  thead th {
    padding-bottom: 0.4rem;
    border-bottom-color: var(--rule);
    font-family: var(--display);
    font-size: 0.7rem;
    letter-spacing: 0.14em;
  }

  tbody tr:last-child th,
  tbody tr:last-child td {
    border-bottom-color: var(--rule);
  }

  th[scope="row"] {
    width: 38%;
  }

  .form {
    font-size: 1.15rem;
  }

  .example-note {
    margin: 0.45rem 0 0;
    font-size: 0.9rem;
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
