import { afterEach, describe, expect, it, vi } from "vitest";
import { cardFontFamilies, cardFonts } from "../../src/utils/og/fonts";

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
