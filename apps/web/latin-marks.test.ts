import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";

const src = new URL("./src/", import.meta.url);
const css = readFileSync(new URL("latin-marks.css", src), "utf8");
const faces = css.match(/@font-face \{[^}]+\}/g) ?? [];

describe("fonts for marked Latin letters", () => {
  // Checks that y with a breve (Scy̆tha) has a font of ours in every weight and style main.ts loads.
  it("covers every weight and style of the main fonts", () => {
    const main = readFileSync(new URL("main.ts", src), "utf8");
    const loaded = [...main.matchAll(/@fontsource\/(cinzel|libre-caslon)\S*\/(\d+)(-italic)?\.css/g)];
    assert.ok(loaded.length > 0);
    for (const [, family, weight, italic] of loaded) {
      const file = `./assets/fonts/${family}-marks-${weight}-${italic ? "italic" : "normal"}.woff2`;
      const face = faces.find((rule) => rule.includes(file));
      assert.ok(face, `no @font-face for ${file}`);
      assert.ok(existsSync(new URL(file, src)), `${file} is missing`);
      // The plain letters must be in range too: a letter and its combining mark come from one font.
      for (const range of [
        "U+59",
        "U+79",
        "U+112-115",
        "U+12A-12D",
        "U+14C-14F",
        "U+16A-16D",
        "U+232-233",
        "U+304",
        "U+306",
      ]) {
        assert.match(face, new RegExp(`${range.replace("+", "\\+")}[,;]`, "i"));
      }
    }
  });

  // Checks that Vite does not copy the fonts (under its 4 KiB inline limit) into the main stylesheet,
  // which every page waits for.
  it("keeps the font files out of the stylesheet", () => {
    assert.ok(faces.length > 0);
    for (const face of faces) assert.match(face, /url\("[^"]+\.woff2\?no-inline"\)/);
  });

  // Checks that the companion fonts come right after the main ones, before any system font.
  it("puts the companion fonts ahead of the system fonts", () => {
    const app = readFileSync(new URL("app.css", src), "utf8");
    assert.match(app, /--text: "Libre Caslon Text", "Libre Caslon Marks",/);
    assert.match(app, /--display: Cinzel, "Cinzel Marks",/);
  });
});
