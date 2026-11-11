import { afterEach, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { resolveCardColors } from "../../src/utils/og/theme";

const roots: string[] = [];

function site(files: Record<string, string>): string {
  const root = mkdtempSync(path.join(tmpdir(), "og-colors-"));

  roots.push(root);
  for (const [file, css] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), css);
  }
  return root;
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

const THEME =
  ":root { --color-bg: var(--brand-ground); --color-text-strong: var(--ink); " +
  "--color-text-muted: var(--ink); --color-brand: var(--brand-primary); }";

describe("resolveCardColors", () => {
  it("resolves a token whose literal lives in any variables file the site imports", () => {
    const root = site({
      "src/styles/_variables.css":
        '@import url("variables/_colors.css");\n@import url("variables/_site-palette.css");\n',
      "src/styles/variables/_colors.css":
        ":root { --brand-primary: var(--site-lime); --brand-ground: #ffffff; --ink: #111111; }",
      "src/styles/variables/_site-palette.css": ":root { --site-lime: #bed62f; }",
      "src/styles/themes/_light.css": THEME,
    });

    expect(resolveCardColors(root, "light")).toEqual({
      colors: {
        "--color-bg": "#ffffff",
        "--color-text-strong": "#111111",
        "--color-text-muted": "#111111",
        "--color-brand": "#bed62f",
      },
      unresolved: [],
    });
  });

  it("ignores a variables file the site does not import", () => {
    const root = site({
      "src/styles/_variables.css": '@import url("variables/_colors.css");\n',
      "src/styles/variables/_colors.css":
        ":root { --brand-primary: var(--site-lime); --brand-ground: #ffffff; --ink: #111111; }",
      "src/styles/variables/_site-palette.css": ":root { --site-lime: #bed62f; }",
      "src/styles/themes/_light.css": THEME,
    });

    expect(resolveCardColors(root, "light").unresolved).toEqual(["--color-brand"]);
  });
});
