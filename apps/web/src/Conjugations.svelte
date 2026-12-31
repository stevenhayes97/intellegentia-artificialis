<script lang="ts">
  import bust from "./assets/bust-marcus-aurelius.jpg";
  import ParadigmExamples, { type ParadigmGroup } from "./ParadigmExamples.svelte";
  import ParadigmSearch from "./ParadigmSearch.svelte";

  const PERSONS = ["I", "you (sg.)", "he, she, it", "we", "you (pl.)", "they"] as const;

  const GROUPS: readonly ParadigmGroup<"present" | "imperfect" | "future">[] = [
    {
      name: "I",
      examples: [
        {
          principal: "amō, amāre, amāvī, amātum",
          detail: "love",
          forms: {
            present: ["amō", "amās", "amat", "amāmus", "amātis", "amant"],
            imperfect: ["amābam", "amābās", "amābat", "amābāmus", "amābātis", "amābant"],
            future: ["amābō", "amābis", "amābit", "amābimus", "amābitis", "amābunt"],
          },
        },
      ],
    },
    {
      name: "II",
      examples: [
        {
          principal: "moneō, monēre, monuī, monitum",
          detail: "warn, advise",
          forms: {
            present: ["moneō", "monēs", "monet", "monēmus", "monētis", "monent"],
            imperfect: ["monēbam", "monēbās", "monēbat", "monēbāmus", "monēbātis", "monēbant"],
            future: ["monēbō", "monēbis", "monēbit", "monēbimus", "monēbitis", "monēbunt"],
          },
        },
      ],
    },
    {
      name: "III",
      examples: [
        {
          principal: "dūcō, dūcere, dūxī, ductum",
          detail: "lead",
          forms: {
            present: ["dūcō", "dūcis", "dūcit", "dūcimus", "dūcitis", "dūcunt"],
            imperfect: ["dūcēbam", "dūcēbās", "dūcēbat", "dūcēbāmus", "dūcēbātis", "dūcēbant"],
            future: ["dūcam", "dūcēs", "dūcet", "dūcēmus", "dūcētis", "dūcent"],
          },
        },
      ],
    },
    {
      name: "III (-iō)",
      examples: [
        {
          principal: "capiō, capere, cēpī, captum",
          detail: "take, capture",
          forms: {
            present: ["capiō", "capis", "capit", "capimus", "capitis", "capiunt"],
            imperfect: ["capiēbam", "capiēbās", "capiēbat", "capiēbāmus", "capiēbātis", "capiēbant"],
            future: ["capiam", "capiēs", "capiet", "capiēmus", "capiētis", "capient"],
          },
        },
      ],
    },
    {
      name: "IV",
      examples: [
        {
          principal: "audiō, audīre, audīvī, audītum",
          detail: "hear",
          forms: {
            present: ["audiō", "audīs", "audit", "audīmus", "audītis", "audiunt"],
            imperfect: ["audiēbam", "audiēbās", "audiēbat", "audiēbāmus", "audiēbātis", "audiēbant"],
            future: ["audiam", "audiēs", "audiet", "audiēmus", "audiētis", "audient"],
          },
        },
      ],
    },
    {
      name: "Irregular",
      examples: [
        {
          principal: "sum, esse, fuī, futūrum",
          detail: "be",
          forms: {
            present: ["sum", "es", "est", "sumus", "estis", "sunt"],
            imperfect: ["eram", "erās", "erat", "erāmus", "erātis", "erant"],
            future: ["erō", "eris", "erit", "erimus", "eritis", "erunt"],
          },
        },
      ],
    },
  ];
</script>

<main class="photo-page">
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
    <p class="lede ruled">Active indicative of the present, imperfect, and future. Macrons mark long vowels.</p>

    <ParadigmSearch kind="verb" />

    <ParadigmExamples
      groups={GROUPS}
      rowHeading="Person"
      rows={PERSONS}
      columns={[
        { key: "present", heading: "Present" },
        { key: "imperfect", heading: "Imperfect" },
        { key: "future", heading: "Future" },
      ]}
    />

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
  .photo-page {
    padding-top: clamp(8rem, 32vh, 18rem);
  }

  .ground {
    object-position: center 36%;
  }

  .card {
    max-width: 46rem;
  }

  .note {
    color: var(--muted);
    margin: 1.15rem 0 0;
    font-size: 0.9rem;
  }

  a:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
</style>
