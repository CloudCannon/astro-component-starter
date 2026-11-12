import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as fontRegistry from "../../../site-fonts.mjs";
import { fontFileFacts } from "./fontFile.js";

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

type Role = keyof CardFontFamilies;
type ShareCardFonts = Partial<Record<Role, string>>;
type FontSource = string | URL | { url: string | URL };

interface LocalVariant {
  weight?: number | string;
  style?: string;
  src: FontSource[];
}

interface RoleFont {
  family: string;
  variants?: LocalVariant[];
}

function roleFont(role: Role, cssVariable: string): RoleFont {
  const registry = fontRegistry as {
    siteFonts: { name: string; cssVariable: string; options?: { variants?: LocalVariant[] } }[];
    shareCardFonts?: ShareCardFonts;
  };
  const pinned = registry.shareCardFonts?.[role];

  if (typeof pinned === "string" && pinned.trim()) return { family: pinned.trim() };

  const entry = registry.siteFonts.find((font) => font.cssVariable === cssVariable);

  if (!entry) {
    throw new Error(
      `[og] site-fonts.mjs has no entry for "${cssVariable}" and no shareCardFonts.${role}. ` +
        `Share cards read the families registered there; a site that paints only system ` +
        `fonts names an installed @fontsource family in shareCardFonts instead.`
    );
  }

  const variants = entry.options?.variants;

  return Array.isArray(variants) && variants.length > 0
    ? { family: entry.name, variants }
    : { family: entry.name };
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

const NAMED_WEIGHTS: Record<string, number> = { normal: 400, bold: 700 };

const sourceUrl = (source: FontSource) =>
  (typeof source === "string" || source instanceof URL ? source : source.url).toString();

// Must resolve `src` as Astro's local provider does, or cards read a file the page never loads.
function sourcePath(root: string, url: string): string {
  try {
    return createRequire(path.join(root, "package.json")).resolve(url);
  } catch {
    return fileURLToPath(new URL(url, pathToFileURL(path.join(root, path.sep))));
  }
}

// A range is no proof of a variable file (static faces ship as "400 700"); `fvar` decides.
function declaredWeight(weight: LocalVariant["weight"]): number | null {
  if (typeof weight === "number") return weight;

  const token = weight?.trim().split(/\s+/)[0] ?? "";

  return NAMED_WEIGHTS[token] ?? (Number.parseInt(token, 10) || null);
}

function localFace(
  root: string,
  role: Role,
  { family, variants }: Required<RoleFont>,
  weight: number
): Buffer {
  const faces = variants.flatMap((variant) => {
    const url = sourceUrl(variant.src[0]);
    const file = sourcePath(root, url);
    const declared = declaredWeight(variant.weight);
    const inferred = declared && variant.style ? null : fontFileFacts(readFileSync(file));
    const italic = variant.style ? variant.style !== "normal" : inferred?.italic;
    const faceWeight = declared ?? inferred?.weight;

    return italic || !faceWeight ? [] : [{ weight: faceWeight, url, file }];
  });
  const matched = matchWeight(
    faces.map((face) => face.weight),
    weight
  );
  const face = faces.find((candidate) => candidate.weight === matched);

  if (!face) {
    throw new Error(
      `[og] Share cards need ${family} ${weight} but its site-fonts.mjs variants have no ` +
        `normal-style face. Add one, or name an installed @fontsource family in shareCardFonts.${role}.`
    );
  }

  const data = readFileSync(face.file);

  if (fontFileFacts(data).variable) {
    throw new Error(
      `[og] ${family} ${face.url} is a variable font; share cards need static faces. ` +
        `Name an installed @fontsource family in shareCardFonts.${role}.`
    );
  }

  return data;
}

function roleFonts(): Record<Role, RoleFont> {
  return {
    heading: roleFont("heading", "--font-headings"),
    body: roleFont("body", "--font-body"),
  };
}

export function cardFontFamilies(): CardFontFamilies {
  const { heading, body } = roleFonts();

  return { heading: heading.family, body: body.family };
}

export function cardFonts(root: string): CardFont[] {
  const fonts = roleFonts();
  const face = (role: Role, weight: number): CardFont => {
    const { family, variants } = fonts[role];
    const data = variants
      ? localFace(root, role, { family, variants }, weight)
      : fontsourceFace(root, family, weight);

    return { name: family, data, weight };
  };

  return [
    face("body", BODY_WEIGHT),
    face("body", BODY_STRONG_WEIGHT),
    face("heading", HEADING_WEIGHT),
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
