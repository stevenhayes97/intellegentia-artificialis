<script lang="ts" module>
  let instance = 0;
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import { keepForBack, keptForBack } from "./keep-for-back.ts";
  import { normalizeRomanDisplay } from "./roman.ts";
  import { tabIndexAfterKey } from "./tab-keys.ts";

  let { labels, children }: { labels: readonly string[]; children: Snippet<[string]> } = $props();

  const listId = `paradigm-tabs-${++instance}`;
  const panelId = `${listId}-panel`;

  const kept = keptForBack<string | null>("paradigm-tab");
  let chosen = $state<string | null>(kept ?? null);
  keepForBack<string | null>("paradigm-tab", () => chosen);
  let tabs: HTMLButtonElement[] = [];

  let selected = $derived(chosen !== null && labels.includes(chosen) ? chosen : (labels[0] ?? ""));
  let selectedIndex = $derived(Math.max(0, labels.indexOf(selected)));

  function tabId(index: number) {
    return `${listId}-tab-${index}`;
  }

  function tabLabel(label: string): string {
    return normalizeRomanDisplay(label);
  }

  function tabUsesNumeral(label: string): boolean {
    return /^[ivxlcdm]+(?: \(-iō\))?$/i.test(label.trim());
  }

  function select(index: number) {
    const label = labels[index];
    if (label === undefined) return;
    chosen = label;
    tabs[index]?.focus();
  }

  function onKeydown(event: KeyboardEvent) {
    const index = labels.indexOf(selected);
    if (index < 0) return;
    const next = tabIndexAfterKey(event.key, index, labels.length);
    if (next === undefined) return;
    event.preventDefault();
    select(next);
  }
</script>

<div class="tabs">
  <div class="tablist" role="tablist" tabindex="-1" onkeydown={onKeydown}>
    {#each labels as label, index (label)}
      <button
        type="button"
        role="tab"
        class:numeral={tabUsesNumeral(label)}
        id={tabId(index)}
        bind:this={tabs[index]}
        aria-selected={selected === label}
        aria-controls={panelId}
        tabindex={selected === label ? 0 : -1}
        onclick={() => (chosen = label)}
      >
        {tabLabel(label)}
      </button>
    {/each}
  </div>
  <div class="panel" role="tabpanel" id={panelId} aria-labelledby={tabId(selectedIndex)}>
    {@render children(selected)}
  </div>
</div>

<style>
  .tabs {
    margin-top: 1.15rem;
    padding-top: 0.9rem;
    border-top: 1px solid var(--line);
  }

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

  .panel {
    margin-top: 0.75rem;
  }
</style>
