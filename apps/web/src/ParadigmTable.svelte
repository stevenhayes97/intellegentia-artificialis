<script lang="ts">
  import type { WordTable } from "./api";

  let {
    table,
    surface = "var(--paper)",
    large = false,
  }: {
    table: WordTable;
    /**
     * Opaque background behind the pinned person column; match the card it sits
     * on. The default is the solid twin of the translucent `--sheet`.
     */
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
          <th scope="col" class:sticky-col={wide && index === 0} class:group-start={groupStarts.has(index)}>
            {column}
          </th>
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
{#if table.imperative}
  <table class="verb-imperative" class:large>
    <caption>Imperative</caption>
    <thead>
      <tr>
        {#each table.imperative.columns as column, index (index)}
          <th scope="col">{column}</th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each table.imperative.rows as row (row.label)}
        <tr>
          <th scope="row">{row.label}</th>
          {#each row.cells as cell, index (index)}
            <td lang="la">{cell}</td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
{/if}
{#if table.forms.length > 0}
  <table class="verb-forms" class:large>
    <caption>Other forms</caption>
    <tbody>
      {#each table.forms as form (form.label)}
        <tr>
          <th scope="row">{form.label}</th>
          <td lang="la">{form.value}</td>
        </tr>
      {/each}
    </tbody>
  </table>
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

  .large td,
  .verb-imperative.large td,
  .verb-forms.large td {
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

  /* The surface must be opaque, or the forms scrolling underneath show through. */
  .sticky-col {
    position: sticky;
    left: 0;
    z-index: 1;
    background-color: var(--paradigm-surface);
    box-shadow: 1px 0 0 var(--line);
  }

  .verb-imperative,
  .verb-forms {
    width: 100%;
    margin-top: 0.15rem;
    border-top: 1px solid var(--rule);
  }

  /* The imperative is a mood of its own: its caption reads like the grid's mood headers. */
  .verb-imperative caption {
    padding: 0.55rem 0 0.3rem;
    text-align: left;
    caption-side: top;
    font-family: var(--display);
    font-size: 0.7rem;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--accent);
  }

  .verb-imperative th[scope="row"] {
    padding-right: 1rem;
  }

  .verb-forms caption {
    padding: 0.55rem 0 0.3rem;
    text-align: left;
    caption-side: top;
    font-family: var(--display);
    font-size: 0.68rem;
    letter-spacing: 0.14em;
    color: var(--muted);
  }

  .verb-forms th[scope="row"] {
    padding-right: 1rem;
    white-space: normal;
    vertical-align: baseline;
  }

  /* The scrolling wrap already draws the dividing rule. */
  .table-wrap--wide + .verb-imperative,
  .table-wrap--wide + .verb-forms {
    border-top: 0;
  }

  .verb-imperative + .verb-forms {
    margin-top: 0.6rem;
  }

  .table-note {
    margin: 0.7rem 0 0;
    font-size: 0.85rem;
    line-height: 1.45;
    color: var(--muted);
  }
</style>
