/**
 * Site font registration — single place to change families, weights, or provider.
 *
 * - Used by `astro.config.mjs` (`fonts`) and layout `<SiteFonts />` (preload / Font component).
 * - `cssVariable` values must match tokens consumed in CSS (`--font-body`, `--font-headings`).
 * - Prefer `fontProviders.fontsource()` (local via @fontsource packages) over remote providers.
 * - Use a weight range string (e.g. `"100 900"`) for variable fonts instead of discrete weights.
 * - Share cards read these families too. A site that paints only system fonts registers none and
 *   exports `shareCardFonts = { heading: "Arimo", body: "Arimo" }` instead: installed @fontsource
 *   families used for the generated share images only, never loaded on the page.
 *
 * @see https://docs.astro.build/en/guides/fonts/
 */
import { fontProviders } from "astro/config";

export const siteFonts = [
  {
    name: "Inter",
    cssVariable: "--font-body",
    provider: fontProviders.fontsource(),
    weights: ["100 900"],
    styles: ["normal"],
    subsets: ["latin"],
  },
  {
    name: "Raleway",
    cssVariable: "--font-headings",
    provider: fontProviders.fontsource(),
    weights: ["100 900"],
    styles: ["normal"],
    subsets: ["latin"],
  },
];
