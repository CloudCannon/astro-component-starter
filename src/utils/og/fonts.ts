import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import * as fontRegistry from "../../../site-fonts.mjs";

/**
 * Two silent Takumi failures:
 *   - A weight with no registered face renders synthetic bold; weights must match `template.ts`.
 *   - Files sharing a `name` and weight overwrite each other; a subset needs a unique `name`
 *     plus `subsetOf`.
 */

/** Weights the card template uses. Changing one means changing the template. */
export const BODY_WEIGHT = 400;
export const BODY_STRONG_WEIGHT = 600;
export const HEADING_WEIGHT = 700;

export const EMOJI_FAMILY = "CardEmoji";

/** Root-relative: Vite bundles this module into `dist/.prerender/`, where the font isn't. */
const EMOJI_FONT_PATH = "src/utils/og/fonts/twemoji.woff2";

export interface CardFont {
  name: string;
  data: Buffer;
  weight: number;
  subsetOf?: string;
  generic?: "emoji";
}

export interface CardFontFamilies {
  heading: string;
  body: string;
}

/** Fontsource package slug (`"Noto Sans JP"` → `"noto-sans-jp"`); shared with `coverage.ts`. */
export const kebab = (name: string) => name.trim().toLowerCase().replace(/\s+/g, "-");

type ShareCardFonts = Partial<Record<keyof CardFontFamilies, string>>;

function familyFor(role: keyof CardFontFamilies, cssVariable: string): string {
  const registry = fontRegistry as {
    siteFonts: { name: string; cssVariable: string }[];
    shareCardFonts?: ShareCardFonts;
  };
  const pinned = registry.shareCardFonts?.[role];

  if (typeof pinned === "string" && pinned.trim()) return pinned.trim();

  const entry = registry.siteFonts.find((font) => font.cssVariable === cssVariable);

  if (!entry) {
    throw new Error(
      `[og] site-fonts.mjs has no entry for "${cssVariable}" and no shareCardFonts.${role}. ` +
        `Share cards read the families registered there; a site that paints only system ` +
        `fonts names an installed @fontsource family in shareCardFonts instead.`
    );
  }

  return entry.name;
}

export function matchWeight(available: number[], wanted: number): number | null {
  const sorted = [...new Set(available)].sort((a, b) => a - b);
  const lighter = sorted.filter((weight) => weight < wanted).reverse();

  if (wanted >= 400 && wanted <= 500) {
    return (
      sorted.find((weight) => weight >= wanted && weight <= 500) ??
      lighter[0] ??
      sorted.find((weight) => weight > 500) ??
      null
    );
  }

  if (wanted < 400) {
    return (
      sorted.filter((weight) => weight <= wanted).at(-1) ??
      sorted.find((weight) => weight > wanted) ??
      null
    );
  }

  return sorted.find((weight) => weight >= wanted) ?? lighter[0] ?? null;
}

function installedLatinFaces(root: string, slug: string): Map<number, string> {
  const faces = new Map<number, string>();
  const pattern = new RegExp(`^${slug}-latin-(\\d+)-normal\\.woff2$`);

  try {
    const entry = createRequire(path.join(root, "package.json")).resolve(`@fontsource/${slug}`);
    const directory = path.join(path.dirname(entry), "files");

    for (const file of readdirSync(directory)) {
      const weight = file.match(pattern)?.[1];

      if (weight) faces.set(Number(weight), path.join(directory, file));
    }
  } catch {
    return faces;
  }

  return faces;
}

/** Static faces only: the card renderer can't use Astro's variable-weight font files. */
function fontsourceFace(root: string, family: string, weight: number): Buffer {
  const slug = kebab(family);
  const faces = installedLatinFaces(root, slug);
  const matched = matchWeight([...faces.keys()], weight);

  if (matched === null) {
    throw new Error(
      `[og] Share cards need ${family} ${weight} but @fontsource/${slug} (latin, normal) is not ` +
        `installed. Run "npm i @fontsource/${slug}" (then "npm run deps:sync"), or change the ` +
        `family in site-fonts.mjs. Without it the text renders in a fallback face.`
    );
  }

  return readFileSync(faces.get(matched)!);
}

export function cardFontFamilies(): CardFontFamilies {
  return {
    heading: familyFor("heading", "--font-headings"),
    body: familyFor("body", "--font-body"),
  };
}

export function cardFonts(root: string): CardFont[] {
  const { heading, body } = cardFontFamilies();

  return [
    { name: body, data: fontsourceFace(root, body, BODY_WEIGHT), weight: BODY_WEIGHT },
    {
      name: body,
      data: fontsourceFace(root, body, BODY_STRONG_WEIGHT),
      weight: BODY_STRONG_WEIGHT,
    },
    { name: heading, data: fontsourceFace(root, heading, HEADING_WEIGHT), weight: HEADING_WEIGHT },
    // Last, so it only fills gaps. COLR, not bitmap: Takumi silently draws nothing for CBDT/CBLC.
    {
      name: `${EMOJI_FAMILY}-twemoji`,
      data: readFileSync(path.join(root, EMOJI_FONT_PATH)),
      weight: BODY_WEIGHT,
      subsetOf: EMOJI_FAMILY,
      generic: "emoji",
    },
  ];
}

/** CSS `font-family` stacks, emoji last so text faces win where both cover. */
export function cardFontStacks(): { heading: string; body: string } {
  const { heading, body } = cardFontFamilies();

  return {
    heading: `${heading}, ${EMOJI_FAMILY}`,
    body: `${body}, ${EMOJI_FAMILY}`,
  };
}
