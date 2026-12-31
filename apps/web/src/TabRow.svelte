<!-- One row of tabs. Arrow keys, Home, and End move between them, as in the WAI-ARIA tabs pattern. -->
<script lang="ts" generics="Id extends string">
  import { tabIndexAfterKey } from "./tab-keys.ts";

  let {
    items,
    selected,
    onselect,
    idPrefix,
    panelId,
    label,
    class: className = "",
    row = $bindable(),
  }: {
    items: readonly { id: Id; title: string; numeral?: boolean }[];
    selected: Id;
    onselect: (id: Id) => void;
    /** Each tab's element id is this, a hyphen, and the item's id. */
    idPrefix: string;
    /** The element id of the panel the tabs control. */
    panelId: string;
    label?: string;
    class?: string;
    row?: HTMLElement;
  } = $props();

  let tabs: HTMLButtonElement[] = [];

  function onkeydown(event: KeyboardEvent) {
    const index = items.findIndex((item) => item.id === selected);
    const next = tabIndexAfterKey(event.key, index, items.length);
    if (next === undefined) return;
    event.preventDefault();
    onselect(items[next].id);
    tabs[next]?.focus();
  }
</script>

<div class="tablist {className}" role="tablist" aria-label={label} tabindex="-1" bind:this={row} {onkeydown}>
  {#each items as item, index (item.id)}
    <button
      type="button"
      role="tab"
      class:numeral={item.numeral}
      id="{idPrefix}-{item.id}"
      bind:this={tabs[index]}
      aria-selected={item.id === selected}
      aria-controls={panelId}
      tabindex={item.id === selected ? 0 : -1}
      onclick={() => onselect(item.id)}
    >
      {item.title}
    </button>
  {/each}
</div>

<style>
  .tablist {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1.1rem;
  }

  button {
    margin: 0;
    padding: 0.15rem 0 0.1rem;
    border: 0;
    border-bottom: 1px solid transparent;
    background: none;
    color: var(--accent);
    cursor: pointer;
    text-align: left;
  }

  button:hover {
    color: var(--ink);
  }

  button[aria-selected="true"] {
    color: var(--ink);
    border-bottom-color: var(--ink);
  }

  button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
</style>
