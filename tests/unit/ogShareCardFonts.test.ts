import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { cardFontFamilies, cardFonts, matchWeight } from "../../src/utils/og/fonts";

interface Entry {
  name: string;
  cssVariable: string;
  options?: { variants: { weight?: number | string; style?: string; src: string[] }[] };
}

const registry = vi.hoisted(() => ({
  siteFonts: [] as Entry[],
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

describe("share-card fonts from a local() entry's own files", () => {
  const INTER = path.join(process.cwd(), "node_modules/@fontsource/inter/files");
  const local = (name: string, cssVariable: string, variants: [number, string][]): Entry => ({
    name,
    cssVariable,
    options: {
      variants: variants.map(([weight, src]) => ({ weight, style: "normal", src: [src] })),
    },
  });

  it("matches each card weight to the variant files, ahead of any Fontsource package", () => {
    const variants: [number, string][] = [
      [400, "./node_modules/@fontsource/inter/files/inter-latin-400-normal.woff2"],
      [700, "@fontsource/inter/files/inter-latin-700-normal.woff2"],
    ];

    registry.siteFonts = [
      local("Brand Sans", "--font-body", variants),
      local("Brand Sans", "--font-headings", variants),
    ];

    const faces = cardFonts(process.cwd()).filter((font) => font.name === "Brand Sans");
    const file = (weight: number) =>
      readFileSync(path.join(INTER, `inter-latin-${weight}-normal.woff2`));

    expect(faces.map((font) => font.weight)).toEqual([400, 600, 700]);
    expect(faces[0].data.equals(file(400))).toBe(true);
    expect(faces[1].data.equals(file(700))).toBe(true);
    expect(faces[2].data.equals(file(700))).toBe(true);
  });

  it("reads weight and style from the file when a variant leaves them unset, as Astro does", () => {
    const variant = (file: string) => ({ src: [path.join(INTER, file)] });
    const entry = (cssVariable: string): Entry => ({
      name: "Brand Sans",
      cssVariable,
      options: {
        variants: [
          variant("inter-latin-700-italic.woff2"),
          variant("inter-latin-400-normal.woff2"),
          variant("inter-latin-700-normal.woff"),
        ],
      },
    });

    registry.siteFonts = [entry("--font-body"), entry("--font-headings")];

    const faces = cardFonts(process.cwd()).filter((font) => font.name === "Brand Sans");
    const bold = readFileSync(path.join(INTER, "inter-latin-700-normal.woff"));

    expect(
      faces[0].data.equals(readFileSync(path.join(INTER, "inter-latin-400-normal.woff2")))
    ).toBe(true);
    expect(faces[1].data.equals(bold)).toBe(true);
    expect(faces[2].data.equals(bold)).toBe(true);
  });

  it("refuses a variable file and points at shareCardFonts", () => {
    const variable = "./tests/unit/fixtures/og-fonts/variable-wght.woff2";

    registry.siteFonts = [
      local("Brand Sans", "--font-body", [[400, variable]]),
      local("Brand Sans", "--font-headings", [[700, variable]]),
    ];

    expect(() => cardFonts(process.cwd())).toThrow(
      `[og] Brand Sans ${variable} is a variable font; share cards need static faces. ` +
        `Name an installed @fontsource family in shareCardFonts.body.`
    );
  });

  it("renders a card from WOFF1 files with the same glyphs as their WOFF2 twins", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "og-woff-"));

    symlinkSync(path.join(process.cwd(), "src"), path.join(root, "src"));

    const render = async (extension: "woff" | "woff2") => {
      const variants: [number, string][] = [400, 600, 700].map((weight) => [
        weight,
        path.join(INTER, `inter-latin-${weight}-normal.${extension}`),
      ]);

      registry.siteFonts = [
        local("Brand Sans", "--font-body", variants),
        local("Brand Sans", "--font-headings", variants),
      ];
      vi.resetModules();

      const { renderCard } = await import("../../src/utils/og/render");
      const png = await renderCard(
        {
          title: "Brand face from WOFF1",
          description: "Body text",
          siteName: "Site",
          siteUrl: "example.com",
        },
        root
      );

      return sharp(png).raw().toBuffer();
    };

    try {
      const woff = await render("woff");
      const woff2 = await render("woff2");

      expect(woff.length).toBe(1200 * 630 * 3);
      const largestDifference = woff.reduce(
        (largest, value, index) => Math.max(largest, Math.abs(value - woff2[index])),
        0
      );

      // Antialiasing differs by a few levels; a substituted face differs by full contrast.
      expect(largestDifference).toBeLessThan(64);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
