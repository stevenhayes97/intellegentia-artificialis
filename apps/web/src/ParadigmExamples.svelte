<!-- The model words of the Declensions and Conjugations pages: a tab per group, a table per word. -->
<script lang="ts" module>
  /** One model word. `forms` holds each column's forms, in the order of the table's rows. */
  export type ParadigmExample<Column extends string> = {
    principal: string;
    detail: string;
    forms: Record<Column, readonly string[]>;
    note?: string;
  };

  export type ParadigmGroup<Column extends string> = {
    name: string;
    examples: readonly ParadigmExample<Column>[];
  };
</script>

<script lang="ts" generics="Column extends string">
  import ParadigmTabs from "./ParadigmTabs.svelte";

  let {
    groups,
    rowHeading,
    rows,
    columns,
  }: {
    groups: readonly ParadigmGroup<Column>[];
    rowHeading: string;
    rows: readonly string[];
    columns: readonly { key: Column; heading: string }[];
  } = $props();
</script>

<ParadigmTabs labels={groups.map((group) => group.name)}>
  {#snippet children(selected)}
    {@const group = groups.find((item) => item.name === selected) ?? groups[0]}
    {#each group.examples as example, index (example.principal)}
      <div class="table-wrap" class:lead={index === 0} class:wide={columns.length > 2}>
        <table>
          <caption>
            <span class="kicker">Default</span>
            <span class="principal" lang="la">{example.principal}</span>
            <span class="detail">{example.detail}</span>
          </caption>
          <thead>
            <tr>
              <th scope="col">{rowHeading}</th>
              {#each columns as column (column.key)}
                <th scope="col">{column.heading}</th>
              {/each}
            </tr>
          </thead>
          <tbody>
            {#each rows as row, rowIndex (row)}
              <tr>
                <th scope="row">{row}</th>
                {#each columns as column (column.key)}
                  <td class="form" lang="la">{example.forms[column.key][rowIndex]}</td>
                {/each}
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

<style>
  .detail,
  .kicker,
  .example-note,
  thead th,
  th[scope="row"] {
    color: var(--muted);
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

  .table-wrap:not(.wide) th[scope="row"] {
    width: 38%;
  }

  .wide th,
  .wide td {
    white-space: nowrap;
  }

  .form {
    font-size: 1.15rem;
  }

  .example-note {
    margin: 0.45rem 0 0;
    font-size: 0.9rem;
  }
</style>
