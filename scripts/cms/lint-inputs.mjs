import { dirname, join, relative } from "node:path";
import { buildComponentIndex, missingInputs } from "../lib/componentModel.mjs";

const root = join(dirname(new URL(import.meta.url).pathname), "..", "..");
const rel = (abs) => relative(root, abs);

const { byKey } = await buildComponentIndex(root);
const fails = [];
let checked = 0;

for (const entry of byKey.values()) {
  if (!entry.isMain || !entry.inputsPath || !entry.parsed) continue;
  checked += 1;
  const missing = missingInputs(root, entry);

  if (!missing.length) {
    console.log(`OK   ${rel(entry.inputsPath)}`);
    continue;
  }
  for (const prop of missing) {
    fails.push(
      `FAIL ${rel(entry.inputsPath)}  ${prop}: read by ${rel(entry.astroAbs)} but no input declares it (hidden: true when a parent sets it)`
    );
  }
}

for (const line of fails) console.error(line);

if (fails.length) {
  console.error(
    `\nlint:inputs: ${fails.length} prop(s) with no input across ${checked} components.`
  );
  process.exit(1);
}

console.log(`\nlint:inputs: ${checked} components, every prop they read has an input.`);
