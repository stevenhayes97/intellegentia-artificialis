<script lang="ts" module>
  let instance = 0;
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import { keepForBack, keptForBack } from "./keep-for-back.ts";
  import { normalizeRomanDisplay } from "./roman.ts";
  import TabRow from "./TabRow.svelte";

  let { labels, children }: { labels: readonly string[]; children: Snippet<[string]> } = $props();

  const listId = `paradigm-tabs-${++instance}`;
  const panelId = `${listId}-panel`;

  const kept = keptForBack<string | null>("paradigm-tab");
  let chosen = $state<string | null>(kept ?? null);
  keepForBack<string | null>("paradigm-tab", () => chosen);

  let selected = $derived(chosen !== null && labels.includes(chosen) ? chosen : (labels[0] ?? ""));
  let selectedIndex = $derived(Math.max(0, labels.indexOf(selected)));

  /** Numbered, not named: a label such as "III (-iō)" cannot be an element id. */
  const items = $derived(
    labels.map((label, index) => ({
      id: String(index),
      title: normalizeRomanDisplay(label),
      numeral: /^[ivxlcdm]+(?: \(-iō\))?$/i.test(label.trim()),
    })),
  );
</script>

<div class="tabs">
  <TabRow
    {items}
    selected={String(selectedIndex)}
    onselect={(id) => (chosen = labels[Number(id)])}
    idPrefix="{listId}-tab"
    {panelId}
  />
  <div class="panel" role="tabpanel" id={panelId} aria-labelledby="{listId}-tab-{selectedIndex}">
    {@render children(selected)}
  </div>
</div>

<style>
  .tabs {
    margin-top: 1.15rem;
    padding-top: 0.9rem;
    border-top: 1px solid var(--line);
  }

  .panel {
    margin-top: 0.75rem;
  }
</style>
