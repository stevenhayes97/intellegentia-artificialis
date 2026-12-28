<!-- How a preposition is spelled before different sounds (a, ab, abs). -->
<script lang="ts">
  import type { PrepositionSpellingGuide } from "./preposition-spelling";
  import WordSection from "./WordSection.svelte";

  let { guide }: { guide: PrepositionSpellingGuide } = $props();
</script>

<WordSection title="Spelling before the next word">
  <p class="prep-spelling-intro">{guide.intro}</p>
  <div class="table-wrap">
    <table class="prep-spelling-table">
      <thead>
        <tr>
          <th scope="col">When the next word begins with</th>
          <th scope="col">Write</th>
          <th scope="col">Example</th>
        </tr>
      </thead>
      <tbody>
        {#each guide.rows as row (row.context)}
          <tr>
            <th scope="row">{row.context}</th>
            <td lang="la" class="prep-form">{row.form}</td>
            <td>
              <span lang="la">{row.exampleLatin}</span>
              <span class="prep-example-gloss">({row.exampleEnglish})</span>
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  {#if guide.extraNote}
    <p class="prep-spelling-note">{guide.extraNote}</p>
  {/if}
</WordSection>

<style>
  .prep-spelling-intro,
  .prep-spelling-note {
    margin: 0 0 0.65rem;
    font-size: 0.9rem;
    line-height: 1.45;
    color: var(--muted);
  }

  .prep-spelling-note {
    margin-top: 0.65rem;
    margin-bottom: 0;
    font-size: 0.85rem;
  }

  .prep-spelling-table .prep-form {
    font-size: 1.05rem;
    letter-spacing: 0.04em;
  }

  .prep-example-gloss {
    display: block;
    margin-top: 0.1rem;
    font-size: 0.88rem;
    color: var(--muted);
  }

  .table-wrap {
    overflow-x: auto;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.95rem;
  }

  th,
  td {
    padding: 0.24rem 0.45rem 0.24rem 0;
    text-align: left;
    font-weight: normal;
  }

  thead th {
    padding-bottom: 0.35rem;
    border-bottom: 1px solid var(--rule);
    font-family: var(--display);
    font-size: 0.68rem;
    letter-spacing: 0.14em;
    color: var(--muted);
  }

  th[scope="row"] {
    color: var(--muted);
  }

  tbody tr + tr th,
  tbody tr + tr td {
    border-top: 1px solid var(--line);
  }
</style>
