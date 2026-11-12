import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { cardFontFamilies, cardFonts, matchWeight } from "../../src/utils/og/fonts";

const registry = vi.hoisted(() => ({
  siteFonts: [] as { name: string; cssVariable: string }[],
  shareCardFonts: undefined as Record<string, string> | undefined,
}));

vi.mock("../../site-fonts.mjs", () => registry);

afterEach(() => {
  registry.siteFonts = [];
  registry.shareCardFonts = undefined;
});

describe("share-card fonts on a site that paints only system fonts", () => {
  it("reads shareCardFonts when site-fonts.mjs registers no family", () => {
    registry.shareCardFonts = { heading: "Raleway", body: "Inter" };

    expect(cardFontFamilies()).toEqual({ heading: "Raleway", body: "Inter" });
    expect(cardFonts(process.cwd()).map((font) => `${font.name}:${font.weight}`)).toEqual(
      expect.arrayContaining(["Inter:400", "Inter:600", "Raleway:700"])
    );
  });

  it("prefers shareCardFonts over a registered page family", () => {
    registry.siteFonts = [
      { name: "Inter", cssVariable: "--font-body" },
      { name: "Inter", cssVariable: "--font-headings" },
    ];
    registry.shareCardFonts = { heading: "Raleway" };

    expect(cardFontFamilies()).toEqual({ heading: "Raleway", body: "Inter" });
  });

  it("names shareCardFonts in the error when neither source covers a role", () => {
    registry.shareCardFonts = { body: "Inter" };

    expect(() => cardFontFamilies()).toThrow(
      /no entry for "--font-headings" and no shareCardFonts\.heading/
    );
  });
});

describe("matchWeight", () => {
  it.each([
    [[400, 700], 600, 700],
    [[400, 700], 400, 400],
    [[300, 500], 400, 500],
    [[100, 200], 700, 200],
    [[], 400, null],
  ])("picks from %j for %i the face a browser paints (%s)", (available, wanted, expected) => {
    expect(matchWeight(available, wanted)).toBe(expected);
  });
});

describe("share-card fonts from a family without every card weight", () => {
  const INTER = path.join(process.cwd(), "node_modules/@fontsource/inter/files");
  const root = mkdtempSync(path.join(tmpdir(), "og-fonts-"));
  const files = path.join(root, "node_modules/@fontsource/tinos/files");

  mkdirSync(files, { recursive: true });
  writeFileSync(
    path.join(files, "../package.json"),
    '{"name":"@fontsource/tinos","main":"index.css"}'
  );
  writeFileSync(path.join(files, "../index.css"), "");
  copyFileSync(
    path.join(INTER, "inter-latin-400-normal.woff2"),
    path.join(files, "tinos-latin-400-normal.woff2")
  );
  copyFileSync(
    path.join(INTER, "inter-latin-700-normal.woff2"),
    path.join(files, "tinos-latin-700-normal.woff2")
  );
  mkdirSync(path.join(root, "src/utils/og/fonts"), { recursive: true });
  copyFileSync(
    path.join(process.cwd(), "src/utils/og/fonts/twemoji.woff2"),
    path.join(root, "src/utils/og/fonts/twemoji.woff2")
  );

  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it("registers 600 for a 400/700-only family from its 700 file", () => {
    registry.shareCardFonts = { heading: "Tinos", body: "Tinos" };

    const strong = cardFonts(root).find((font) => font.name === "Tinos" && font.weight === 600);

    expect(
      strong?.data.equals(readFileSync(path.join(files, "tinos-latin-700-normal.woff2")))
    ).toBe(true);
  });

  it("still names the package when no latin face is installed", () => {
    registry.shareCardFonts = { heading: "Tinos", body: "Absent Family" };

    expect(() => cardFonts(root)).toThrow(
      /Share cards need Absent Family 400 but @fontsource\/absent-family .* is not installed/
    );
  });
});
