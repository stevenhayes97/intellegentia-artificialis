<script lang="ts">
  import type { WordTable } from "./api";

  let {
    table,
    surface = "var(--sheet)",
    large = false,
  }: {
    table: WordTable;
    /** Background behind the pinned person column; match the card it sits on. */
    surface?: string;
    /** Larger Latin cells, for the lookup dialog. */
    large?: boolean;
  } = $props();

  const wide = $derived(table.groups.length > 0);

  /** Column indices (the person column is 0) where a mood/voice group begins. */
  const groupStarts = $derived.by(() => {
    const starts = new Set<number>();
    let column = 1;
    for (const group of table.groups) {
      starts.add(column);
      column += group.span;
    }
    return starts;
  });
</script>

{#if table.groups.length > 1}
  <p class="table-hint">Scroll sideways for every mood and voice.</p>
{/if}
<div class="table-wrap" class:table-wrap--wide={wide} style:--paradigm-surface={surface}>
  <table class:paradigm-wide={wide} class:large>
    <thead>
      {#if wide}
        <tr class="group-row">
          <td class="sticky-col"></td>
          {#each table.groups as group, index (index)}
            <th scope="colgroup" colspan={group.span} class="group-start">{group.label}</th>
          {/each}
        </tr>
      {/if}
      <tr>
        {#each table.columns as column, index (index)}
          <th scope="col" class:sticky-col={wide && index === 0} class:group-start={groupStarts.has(index)}>{column}</th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each table.rows as row (row.label)}
        <tr>
          <th scope="row" class:sticky-col={wide}>{row.label}</th>
          {#each row.cells as cell, index (index)}
            <td lang="la" class:group-start={groupStarts.has(index + 1)}>{cell}</td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
</div>
{#if table.forms.length > 0}
  <dl class="verb-forms">
    {#each table.forms as form (form.label)}
      <div>
        <dt>{form.label}</dt>
        <dd lang="la">{form.value}</dd>
      </div>
    {/each}
  </dl>
{/if}
{#if table.note}
  <p class="table-note">{table.note}</p>
{/if}

<style>
  .table-wrap {
    overflow-x: auto;
  }

  .table-wrap--wide {
    overscroll-behavior-x: contain;
    border-bottom: 1px solid var(--rule);
  }

  .table-hint {
    margin: -0.2rem 0 0.5rem;
    font-size: 0.82rem;
    color: var(--muted);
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

  .large td {
    font-size: 1.15rem;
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

  .paradigm-wide {
    width: max-content;
    min-width: 100%;
  }

  .paradigm-wide th,
  .paradigm-wide td {
    padding-right: 0.9rem;
    white-space: nowrap;
  }

  .paradigm-wide .group-start {
    padding-left: 0.9rem;
    border-left: 1px solid var(--rule);
  }

  .group-row th {
    padding-bottom: 0.25rem;
    border-bottom: 0;
    font-family: var(--display);
    font-size: 0.7rem;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--accent);
  }

  .sticky-col {
    position: sticky;
    left: 0;
    z-index: 1;
    background: var(--paradigm-surface);
    box-shadow: 1px 0 0 var(--line);
  }

  .verb-forms {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
    gap: 0.35rem 1.25rem;
    margin: 0.9rem 0 0;
  }

  .verb-forms div {
    display: grid;
    grid-template-columns: 9.5rem 1fr;
    gap: 0.5rem;
    align-items: baseline;
  }

  .verb-forms dt {
    font-size: 0.82rem;
    color: var(--muted);
  }

  .verb-forms dd {
    margin: 0;
  }

  .table-note {
    margin: 0.7rem 0 0;
    font-size: 0.85rem;
    line-height: 1.45;
    color: var(--muted);
  }
</style>
