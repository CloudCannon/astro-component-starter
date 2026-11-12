/**
 * Site font registration — single place to change families, weights, or provider.
 *
 * - Used by `astro.config.mjs` (`fonts`) and layout `<SiteFonts />` (preload / Font component).
 * - `cssVariable` values must match tokens consumed in CSS (`--font-body`, `--font-headings`).
 * - Prefer `fontProviders.fontsource()` (local via @fontsource packages) over remote providers.
 * - Use a weight range string (e.g. `"100 900"`) for variable fonts instead of discrete weights.
 * - Share cards read these families too. A system-font site registers none and names in
 *   `shareCardFonts` installed @fontsource families metric-compatible with its stack (e.g. Arimo
 *   for Arial, Tinos for Times).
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
