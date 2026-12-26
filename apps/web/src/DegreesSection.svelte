<script lang="ts">
  import type { DegreeGuide } from "./adjective-degrees";

  let { guides }: { guides: DegreeGuide[] } = $props();
</script>

<section class="degrees">
  <h2>Degrees of comparison</h2>
  {#each guides as guide (guide.name)}
    <div class="degree">
      <h3>
        {guide.name}{#if guide.forms.length > 0}:
          <span class="degree-forms" lang="la">{guide.forms.join(", ")}</span>{/if}
      </h3>
      <p>{guide.explain}</p>
      <p class="degree-example">
        <span class="degree-example-label">Example in English:</span>
        {guide.example.before}<strong>{guide.example.marked}</strong>{guide.example.after}
      </p>
    </div>
  {/each}
</section>

<style>
  .degrees {
    margin-top: 1.4rem;
  }

  h2 {
    margin: 0 0 0.6rem;
    padding-bottom: 0.35rem;
    border-bottom: 1px solid var(--rule);
    font-size: 0.78rem;
    letter-spacing: 0.16em;
    color: var(--muted);
  }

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

  .degree-example-label {
    color: var(--muted);
    font-style: italic;
  }
</style>
