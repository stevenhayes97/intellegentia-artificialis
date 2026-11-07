/// <reference types="svelte" />
/// <reference types="vite/client" />

export {};

declare module "svelte/elements" {
  export interface HTMLTextareaAttributes {
    /** WebKit mobile keyboard; not in every DOM typings build. */
    autocorrect?: "on" | "off" | boolean | null;
  }
}

declare global {
  interface Window {
    API_URL?: string;
  }
}
