import { mount } from "svelte";
import App from "./App.svelte";
// Fonts are bundled and served from this site, so a page load contacts no third party.
import "@fontsource/cinzel/400.css";
import "@fontsource/cinzel/700.css";
import "@fontsource/libre-caslon-text/400.css";
import "@fontsource/libre-caslon-text/400-italic.css";
import "@fontsource/libre-caslon-text/700.css";
import "./latin-marks.css";
import "./app.css";
import "./photo-page.css";
// Academic look (experiment): delete this line to roll it back.
import "./academic.css";

const target = document.getElementById("app");
if (!target) {
  throw new Error("Missing #app");
}

mount(App, { target });
