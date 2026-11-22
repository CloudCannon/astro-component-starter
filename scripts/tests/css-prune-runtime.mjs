/**
 * Proves no page lost a component block it needs at runtime. Per page, viewport and scheme it
 * records every class any element carries at any moment (from document start, through a scroll
 * to the bottom and the parity `drive()`), then re-runs the pruner's own `liveBlocks` over each
 * block of `components-full.<hash>.css` the page lacks. A block that turns live only because of
 * a runtime class is one `pruneCss` dropped wrongly; the fix is `pruneCss({ alwaysKeep })`.
 *
 *   node scripts/tests/css-prune-runtime.mjs [dist]
 *
 * CSS_PRUNE_WORKERS=n  browser contexts in parallel (default: CPU count - 1).
 */
import { availableParallelism } from "node:os";
import { readdir, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import postcss from "postcss";
import { classesFromMarkup, classesFromScript, liveBlocks } from "../build/pruneCss.mjs";
import { drive } from "./lib/drive.mjs";
import { landedOn } from "./lib/landedPage.mjs";
import { launchBrowser, serveDist } from "./lib/servedDist.mjs";

const PRUNABLE_LAYERS = new Set(["components", "page-sections"]);

const VIEWPORTS = [
  { name: "mobile", width: 390, height: 844 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1440, height: 900 },
];
const SCHEMES = ["light", "dark"];

const record = () => {
  window.__pruneClasses = new Set();
  const add = (el) => {
    if (el.classList) for (const c of el.classList) window.__pruneClasses.add(c);
  };

  new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === "attributes") add(m.target);
      for (const n of m.addedNodes) {
        if (n.nodeType !== 1) continue;
        add(n);
        n.querySelectorAll("[class]").forEach(add);
      }
    }
  }).observe(document, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["class"],
  });
};

const scrollThrough = async () => {
  const height = document.documentElement.scrollHeight;

  for (let y = 0; y < height; y += innerHeight * 0.8) {
    scrollTo(0, y);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }
  scrollTo(0, 0);
};

const collect = () => {
  document.querySelectorAll("[class]").forEach((el) => {
    for (const c of el.classList) window.__pruneClasses.add(c);
  });
  return [...window.__pruneClasses];
};

async function pagePaths(dir) {
  const out = [];

  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);

    if (entry.isDirectory()) out.push(...(await pagePaths(full)));
    else if (entry.name.endsWith(".html")) out.push(full);
  }
  return out;
}

const distDir = process.argv[2] ?? "dist";
const fullSheetFile = (await readdir(join(distDir, "_astro"))).find((name) =>
  /^components-full\.[0-9a-f]+\.css$/.test(name)
);

if (!fullSheetFile) {
  console.error(`no components-full.<hash>.css in ${distDir}/_astro - was the build pruned?`);
  process.exit(2);
}

const fullSheet = await readFile(join(distDir, "_astro", fullSheetFile), "utf8");
const fullBlocks = [];

postcss.parse(fullSheet).each((node) => {
  if (node.type === "atrule" && node.name === "layer" && PRUNABLE_LAYERS.has(node.params.trim()))
    fullBlocks.push({ node, text: node.toString() });
});

const scriptCache = new Map();

async function staticView(html) {
  const present = classesFromMarkup(html);
  let pageText = html;

  for (const m of html.matchAll(/<script[^>]*\ssrc="([^"]+)"[^>]*>/g)) {
    if (!m[1].startsWith("/")) continue;
    if (!scriptCache.has(m[1])) {
      scriptCache.set(
        m[1],
        await readFile(join(distDir, m[1].split("/").join(sep)), "utf8").catch(() => "")
      );
    }
    classesFromScript(scriptCache.get(m[1]), present);
    pageText += scriptCache.get(m[1]);
  }
  for (const m of html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)) {
    classesFromScript(m[1], present);
  }
  return { present, pageText };
}

const pages = [];

for (const file of (await pagePaths(distDir)).sort()) {
  const html = await readFile(file, "utf8");

  // A meta-refresh stub lands on another page, whose classes would be charged to the stub.
  if (/<meta http-equiv="refresh"/i.test(html)) continue;
  const url = `/${relative(distDir, file)
    .split(sep)
    .join("/")
    .replace(/index\.html$/, "")}`;

  pages.push({ url, html, ...(await staticView(html)) });
}

if (!pages.length) {
  console.error(`no pages to check in ${distDir}`);
  process.exit(2);
}

const passes = VIEWPORTS.flatMap((viewport) => SCHEMES.map((scheme) => ({ viewport, scheme })));
const jobs = passes.flatMap((pass) => pages.map((page) => ({ pass, page })));
const workers = Math.max(
  1,
  Number(process.env.CSS_PRUNE_WORKERS) || Math.max(1, availableParallelism() - 1)
);
const runtime = new Map(pages.map((page) => [page.url, new Set()]));
const remaining = new Map(passes.map((pass) => [pass, pages.length]));
const started = Date.now();

const server = await serveDist(distDir);
const browser = await launchBrowser();

async function work() {
  let context = null;
  let tab = null;
  let current = null;

  for (let job = jobs.shift(); job; job = jobs.shift()) {
    if (job.pass !== current) {
      await context?.close();
      current = job.pass;
      context = await browser.newContext({
        viewport: { width: current.viewport.width, height: current.viewport.height },
        colorScheme: current.scheme,
        reducedMotion: "reduce",
      });
      await context.addInitScript(record);
      tab = await context.newPage();
    }
    await tab.goto(server.baseUrl + job.page.url, { waitUntil: "networkidle" });
    await tab.evaluate(() => document.fonts.ready.then(() => true));
    await tab.evaluate(scrollThrough);
    await tab.evaluate(drive);
    await tab.waitForTimeout(100);
    if (!landedOn(server.baseUrl, job.page.url, tab.url())) {
      throw new Error(
        `${job.page.url} navigated to ${new URL(tab.url()).pathname}; its classes would be misattributed`
      );
    }
    const seen = runtime.get(job.page.url);

    for (const c of await tab.evaluate(collect)) seen.add(c);

    remaining.set(job.pass, remaining.get(job.pass) - 1);
    if (remaining.get(job.pass) === 0) {
      console.log(
        `  ${job.pass.viewport.name}/${job.pass.scheme}: ${pages.length} pages ` +
          `(${((Date.now() - started) / 1000).toFixed(0)}s)`
      );
    }
  }
  await context?.close();
}

try {
  await Promise.all(Array.from({ length: workers }, work));
} finally {
  await browser.close();
  server.server.close();
}

const failures = [];

for (const page of pages) {
  const absent = fullBlocks.filter((block) => !page.html.includes(block.text));
  const seen = new Set([...page.present, ...runtime.get(page.url)]);
  const pageText = page.pageText + absent.map((block) => block.text).join("\n");
  const before = liveBlocks({ blocks: absent, present: page.present, pageText });
  const after = liveBlocks({ blocks: absent, present: seen, pageText });
  const rows = [];

  after.forEach(({ live, matched }, i) => {
    if (!live || before[i].live) return;
    const layer = absent[i].node.params.trim();
    const key = matched ? matched.map((c) => `.${c}`).join("") : "(a name a revived block uses)";
    const added = (matched ?? []).filter((c) => !page.present.has(c));

    rows.push(
      `FAIL ${page.url}  ${layer} block keyed on ${key} — runtime class(es) ${added.join(", ") || "none"}; add to pruneCss({ alwaysKeep })`
    );
  });
  if (rows.length) failures.push(...rows);
  else console.log(`PASS ${page.url}`);
}

for (const row of failures) console.log(row);

console.log(
  `\nreplayed ${fullBlocks.length} component blocks against the classes seen on ${pages.length} pages x ` +
    `${VIEWPORTS.length} viewports x ${SCHEMES.length} schemes with ${workers} workers ` +
    `in ${((Date.now() - started) / 1000).toFixed(0)}s`
);
if (failures.length) {
  console.log(`${failures.length} block(s) pruned from a page that uses them at runtime.`);
  process.exit(1);
}
console.log("Every pruned block stays dead with every class the pages carry at runtime.");
