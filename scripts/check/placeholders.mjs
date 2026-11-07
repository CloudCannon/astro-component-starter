// `site` left at the starter's URL fails silently: every canonical, sitemap and RSS URL
// points at a domain the site doesn't own. Warns by default because this repo
// holds the placeholders; a real site should use --strict.
//   node scripts/check/placeholders.mjs [--strict]
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const strict = process.argv.includes("--strict");

const STARTER_URLS = ["https://example.com", "https://astro-component-starter.cc"];
const STARTER_NAME = "Astro Component Starter";
const STARTER_LOGO = "astro-component-starter-logo";

// A missing file is tolerated; one that exists but can't be read or parsed must fail loudly.
function fatal(relativePath, reason) {
  console.error(`✖ Cannot read ${relativePath}: ${reason}`);
  console.error(
    "  Fix the file or remove it; a present-but-broken input is not a placeholder warning."
  );
  process.exit(1);
}

function read(relativePath) {
  try {
    return readFileSync(join(root, relativePath), "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return null;
    fatal(relativePath, error.message);
  }
}

function readJson(relativePath) {
  const raw = read(relativePath);

  if (raw === null) return null;
  try {
    return JSON.parse(raw);
  } catch (error) {
    fatal(relativePath, error.message);
  }
}

const breaking = [];
const branding = [];

const astroConfig = read("astro.config.mjs");

const configSite = astroConfig?.match(/site: "([^"]*)"/)?.[1];

if (STARTER_URLS.includes(configSite)) {
  breaking.push({
    file: "astro.config.mjs",
    detail: `site is still the starter's ${configSite}`,
    why: "every canonical, sitemap entry, RSS link and JSON-LD @id points at the starter's domain",
  });
}

const seo = readJson("src/data/seo.json");

if (STARTER_URLS.includes(seo?.url)) {
  breaking.push({
    file: "src/data/seo.json",
    detail: `url is still the starter's ${seo.url}`,
    why: "Organization and WebSite structured data advertise the wrong domain",
  });
}

const sitereadyConfig = read("siteready.config.js");

const sitereadySiteUrl = sitereadyConfig?.match(/siteUrl: "([^"]*)"/)?.[1];

if (STARTER_URLS.includes(sitereadySiteUrl)) {
  breaking.push({
    file: "siteready.config.js",
    detail: `siteUrl is still the starter's ${sitereadySiteUrl}`,
    why: "siteready grades the site's own absolute links as external and misses every internal check",
  });
}

if (seo?.name === STARTER_NAME) {
  branding.push({ file: "src/data/seo.json", detail: `name is still "${STARTER_NAME}"` });
}
if (typeof seo?.titleFormat === "string" && seo.titleFormat.includes(STARTER_NAME)) {
  branding.push({
    file: "src/data/seo.json",
    detail: `titleFormat still appends "${STARTER_NAME}" to every page title`,
  });
}
if (typeof seo?.logoSource === "string" && seo.logoSource.includes(STARTER_LOGO)) {
  branding.push({ file: "src/data/seo.json", detail: "logoSource is the starter logo" });
}

for (const file of ["src/data/mainNav.json", "src/data/footer.json"]) {
  const data = readJson(file);

  if (!data) continue;
  const logos = [data.logoSource, data.logoAlternateSource].filter(
    (value) => typeof value === "string" && value.includes(STARTER_LOGO)
  );

  if (logos.length) {
    branding.push({ file, detail: "logo still points at the starter logo" });
  }
  const stubSocials = (data.socials ?? []).filter((social) =>
    /^https:\/\/(www\.)?(github|x|twitter|linkedin|facebook|instagram)\.com\/?$/.test(
      social?.link ?? ""
    )
  );

  if (stubSocials.length) {
    branding.push({
      file,
      detail: `${stubSocials.length} social link${stubSocials.length === 1 ? "" : "s"} still point at a bare platform URL`,
    });
  }
}

if (!breaking.length && !branding.length) {
  console.log("✔ No starter placeholders found.");
  process.exit(0);
}

const label = strict ? "✖" : "!";

console.log("");
if (breaking.length) {
  console.log(`${label} Placeholders that break production URLs:`);
  for (const item of breaking) {
    console.log(`    ${item.file} — ${item.detail}`);
    console.log(`      ${item.why}`);
  }
  console.log("");
}
if (branding.length) {
  console.log(`${label} Starter branding still in place:`);
  for (const item of branding) {
    console.log(`    ${item.file} — ${item.detail}`);
  }
  console.log("");
}
console.log("  Run `npm run reset:starter` to set these, or edit the files directly.");
console.log("");

process.exit(strict && breaking.length ? 1 : 0);
