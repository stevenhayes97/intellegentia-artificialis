<script lang="ts">
  import bust from "./assets/bust-marcus-aurelius.jpg";
  import ParadigmSearch from "./ParadigmSearch.svelte";
  import ParadigmTabs from "./ParadigmTabs.svelte";

  const PERSONS = ["I", "you (sg.)", "he, she, it", "we", "you (pl.)", "they"] as const;

  type Example = {
    principal: string;
    detail: string;
    present: readonly string[];
    imperfect: readonly string[];
    future: readonly string[];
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
          principal: "amō, amāre, amāvī, amātum",
          detail: "love",
          present: ["amō", "amās", "amat", "amāmus", "amātis", "amant"],
          imperfect: ["amābam", "amābās", "amābat", "amābāmus", "amābātis", "amābant"],
          future: ["amābō", "amābis", "amābit", "amābimus", "amābitis", "amābunt"],
        },
      ],
    },
    {
      name: "II",
      examples: [
        {
          principal: "moneō, monēre, monuī, monitum",
          detail: "warn, advise",
          present: ["moneō", "monēs", "monet", "monēmus", "monētis", "monent"],
          imperfect: ["monēbam", "monēbās", "monēbat", "monēbāmus", "monēbātis", "monēbant"],
          future: ["monēbō", "monēbis", "monēbit", "monēbimus", "monēbitis", "monēbunt"],
        },
      ],
    },
    {
      name: "III",
      examples: [
        {
          principal: "dūcō, dūcere, dūxī, ductum",
          detail: "lead",
          present: ["dūcō", "dūcis", "dūcit", "dūcimus", "dūcitis", "dūcunt"],
          imperfect: ["dūcēbam", "dūcēbās", "dūcēbat", "dūcēbāmus", "dūcēbātis", "dūcēbant"],
          future: ["dūcam", "dūcēs", "dūcet", "dūcēmus", "dūcētis", "dūcent"],
        },
      ],
    },
    {
      name: "III (-iō)",
      examples: [
        {
          principal: "capiō, capere, cēpī, captum",
          detail: "take, capture",
          present: ["capiō", "capis", "capit", "capimus", "capitis", "capiunt"],
          imperfect: ["capiēbam", "capiēbās", "capiēbat", "capiēbāmus", "capiēbātis", "capiēbant"],
          future: ["capiam", "capiēs", "capiet", "capiēmus", "capiētis", "capient"],
        },
      ],
    },
    {
      name: "IV",
      examples: [
        {
          principal: "audiō, audīre, audīvī, audītum",
          detail: "hear",
          present: ["audiō", "audīs", "audit", "audīmus", "audītis", "audiunt"],
          imperfect: ["audiēbam", "audiēbās", "audiēbat", "audiēbāmus", "audiēbātis", "audiēbant"],
          future: ["audiam", "audiēs", "audiet", "audiēmus", "audiētis", "audient"],
        },
      ],
    },
    {
      name: "Irregular",
      examples: [
        {
          principal: "sum, esse, fuī, futūrum",
          detail: "be",
          present: ["sum", "es", "est", "sumus", "estis", "sunt"],
          imperfect: ["eram", "erās", "erat", "erāmus", "erātis", "erant"],
          future: ["erō", "eris", "erit", "erimus", "eritis", "erunt"],
        },
      ],
    },
  ];
</script>

<main class="page">
  <img
    class="ground"
    src={bust}
    width="1200"
    height="1800"
    alt="Marble bust of Marcus Aurelius in the Louvre: curly hair and beard, against a red marble wall."
  />

  <article class="card">
    <p class="where">Marcus Aurelius, Louvre, Paris</p>
    <h1>Conjugations</h1>
    <p class="lede">Active indicative of the present, imperfect, and future. Macrons mark long vowels.</p>

    <ParadigmSearch kind="verb" />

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
                  <th scope="col">Person</th>
                  <th scope="col">Present</th>
                  <th scope="col">Imperfect</th>
                  <th scope="col">Future</th>
                </tr>
              </thead>
              <tbody>
                {#each PERSONS as person, formIndex}
                  <tr>
                    <th scope="row">{person}</th>
                    <td class="form" lang="la">{example.present[formIndex]}</td>
                    <td class="form" lang="la">{example.imperfect[formIndex]}</td>
                    <td class="form" lang="la">{example.future[formIndex]}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {/each}
      {/snippet}
    </ParadigmTabs>

    <p class="note">amō, moneō, dūcō, capiō, audiō, and sum are in the dictionary.</p>

    <p class="credit">
      Photograph: Bust of Marcus Aurelius, Louvre,
      <a
        href="https://commons.wikimedia.org/wiki/File:Marble_Bust_of_Marcus_Aurelius_(Roman_Emperor_161-180_AD)_(28273837396).jpg"
      >
        Gary Todd
      </a>
      (CC0).
    </p>
  </article>
</main>

<style>
  .page {
    position: relative;
    min-height: calc(100vh - 3.25rem);
    padding: clamp(8rem, 32vh, 18rem) 1.25rem 3rem;
  }

  .ground {
    position: fixed;
    z-index: 0;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center 36%;
    pointer-events: none;
  }

  .card {
    position: relative;
    z-index: 1;
    max-width: 46rem;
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
    white-space: nowrap;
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

  .form {
    font-size: 1.15rem;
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
