<script lang="ts">
  import type { DegreeGuide } from "./adjective-degrees";
  import WordSection from "./WordSection.svelte";

  let { guides }: { guides: DegreeGuide[] } = $props();
</script>

<WordSection title="Degrees of comparison">
  {#each guides as guide (guide.name)}
    <div class="degree">
      <h3>
        {guide.name}{#if guide.forms.length > 0}:
          <span class="degree-forms" lang="la">{guide.forms.join(", ")}</span>{/if}
      </h3>
      <p>{guide.explain}</p>
      <p class="degree-example">
        {guide.example.before}<strong>{guide.example.marked}</strong>{guide.example.after}
      </p>
    </div>
  {/each}
</WordSection>

<style>
  .degree + .degree {
    margin-top: 1rem;
  }

  h3 {
    margin: 0 0 0.25rem;
    font-size: 1rem;
    font-weight: 600;
    letter-spacing: normal;
    text-transform: none;
    overflow-wrap: anywhere;
  }

  p {
    margin: 0;
    line-height: 1.5;
  }

  .degree-example {
    margin-top: 0.35rem;
  }
</style>
