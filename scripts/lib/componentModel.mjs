// Component-key derivation is imported, never reimplemented: componentKey.mjs is
// shared with the render registry and the Visual Editor.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { glob } from "glob";
import * as yaml from "js-yaml";
import { componentKeyFromPath, pascalToKebab } from "../../src/components/utils/componentKey.mjs";

/**
 * @returns {{ props: Set<string>, hasRest: boolean, defaults: Map<string, string> } | null}
 *   `defaults` holds raw default expressions; null if there is no `Astro.props` destructure.
 */
export function parseDestructure(source) {
  const marker = "= Astro.props";
  const markerIdx = source.indexOf(marker);

  if (markerIdx === -1) return null;

  const closeIdx = source.lastIndexOf("}", markerIdx);

  if (closeIdx === -1) return null;

  let depth = 0;
  let openIdx = -1;

  for (let i = closeIdx; i >= 0; i--) {
    const ch = source[i];

    if (ch === "}") depth += 1;
    else if (ch === "{") {
      depth -= 1;
      if (depth === 0) {
        openIdx = i;
        break;
      }
    }
  }
  if (openIdx === -1) return null;

  const inner = stripComments(source.slice(openIdx + 1, closeIdx));
  const parts = splitTopLevel(inner);

  const props = new Set();
  const defaults = new Map();
  let hasRest = false;

  for (const raw of parts) {
    const part = raw.trim();

    if (!part) continue;
    if (part.startsWith("...")) {
      hasRest = true;
      continue;
    }
    let key = part;
    const cut = firstTopLevel(part, ":=");

    if (cut !== -1) key = part.slice(0, cut);
    key = key.trim().replace(/^['"]|['"]$/g, "");
    if (!key) continue;
    props.add(key);

    // A rename (`class: className = "x"`) puts the default after a second `=`.
    const rest = cut === -1 ? "" : part.slice(cut);
    const eq = rest.startsWith("=") ? 0 : firstTopLevel(rest.slice(1), ":=") + 1;
    const value = rest.startsWith("=")
      ? rest.slice(1)
      : eq > 0 && rest[eq] === "="
        ? rest.slice(eq + 1)
        : "";

    if (value.trim()) defaults.set(key, value.trim());
  }

  return { props, hasRest, defaults };
}

/** Split on top-level `sep`, ignoring nested brackets/strings. A .ts copy lives in
 *  `src/component-docs/shared/slotDerivation.ts` — keep the two in step. */
export function splitTopLevel(text, sep = ",") {
  const out = [];
  let depth = 0;
  let quote = null;
  let start = 0;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (quote) {
      if (ch === quote && text[i - 1] !== "\\") quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") quote = ch;
    else if (ch === "{" || ch === "[" || ch === "(") depth += 1;
    else if (ch === "}" || ch === "]" || ch === ")") depth -= 1;
    else if (ch === sep && depth === 0) {
      out.push(text.slice(start, i));
      start = i + 1;
    }
  }
  out.push(text.slice(start));
  return out;
}

/** Index of the first top-level character from `chars`, or -1. */
export function firstTopLevel(text, chars) {
  let depth = 0;
  let quote = null;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (quote) {
      if (ch === quote && text[i - 1] !== "\\") quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") quote = ch;
    else if (ch === "{" || ch === "[" || ch === "(") depth += 1;
    else if (ch === "}" || ch === "]" || ch === ")") depth -= 1;
    else if (depth === 0 && chars.includes(ch)) return i;
  }
  return -1;
}

/** Run before splitting: an apostrophe in a comment would open a never-closed
 *  string and swallow every prop after it. Mirrored in `slotDerivation.ts`. */
export function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
}

export function loadYaml(absPath) {
  return yaml.load(readFileSync(absPath, "utf8"));
}

/** Collect every value stored under a `_component` key, recursively. */
export function collectComponentRefs(node, out = []) {
  if (Array.isArray(node)) {
    for (const item of node) collectComponentRefs(item, out);
  } else if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) {
      if (key === "_component" && typeof value === "string" && value) out.push(value);
      else collectComponentRefs(value, out);
    }
  }
  return out;
}

/** Extract the YAML frontmatter block from a .md/.mdx file, or null. */
export function frontmatter(source) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(source);

  if (!match) return null;
  try {
    return yaml.load(match[1]);
  } catch {
    return null;
  }
}

/** Is this .astro a component's own main file (kebab filename === dir name)? */
export function isMainComponentFile(astroAbsPath) {
  const dir = dirname(astroAbsPath);
  const base = astroAbsPath.slice(dir.length + 1).replace(/\.astro$/, "");

  return pascalToKebab(base) === dir.split("/").pop();
}

export const NON_PROP_KEY = (key) => key.startsWith("_");

/**
 * @param {string} root repo root (the directory containing `src/`).
 * @returns {Promise<{
 *   componentKeys: Set<string>,
 *   byKey: Map<string, {
 *     key: string,
 *     dirAbs: string,
 *     astroAbs: string,
 *     parsed: { props: Set<string>, hasRest: boolean } | null,
 *     isMain: boolean,
 *     structureValuePath: string | null,
 *     inputsPath: string | null,
 *   }>,
 * }>}
 */
export async function buildComponentIndex(root) {
  const componentsDir = join(root, "src", "components");
  const astroPaths = (await glob("**/*.astro", { cwd: componentsDir })).sort();

  const componentKeys = new Set();
  const byKey = new Map();

  for (const relToComponents of astroPaths) {
    const astroAbs = join(componentsDir, relToComponents);
    const key = componentKeyFromPath(relToComponents);
    const dirAbs = dirname(astroAbs);
    const slug = dirAbs.split("/").pop();
    const inputsAbs = join(dirAbs, `${slug}.cloudcannon.inputs.yml`);
    const structureValueAbs = join(dirAbs, `${slug}.cloudcannon.structure-value.yml`);

    componentKeys.add(key);
    byKey.set(key, {
      key,
      dirAbs,
      astroAbs,
      parsed: parseDestructure(readFileSync(astroAbs, "utf8")),
      isMain: isMainComponentFile(astroAbs),
      structureValuePath: existsSync(structureValueAbs) ? structureValueAbs : null,
      inputsPath: existsSync(inputsAbs) ? inputsAbs : null,
    });
  }

  return { componentKeys, byKey };
}

/**
 * Destructured props, `inputs.yml` keys (dotted ones cut to the first segment), `value:` keys.
 *
 * @param {{
 *   parsed: { props: Set<string>, hasRest: boolean } | null,
 *   inputsPath: string | null,
 *   structureValuePath: string | null,
 * }} entry a `byKey` entry from {@link buildComponentIndex}.
 * @returns {{ keys: Set<string>, hasRest: boolean }}
 */
export function allowedPropKeys(entry) {
  const keys = new Set();
  let hasRest = false;

  if (entry.parsed) {
    for (const prop of entry.parsed.props) keys.add(prop);
    hasRest = entry.parsed.hasRest;
  }

  if (entry.inputsPath) {
    const inputs = loadYaml(entry.inputsPath) || {};

    for (const key of Object.keys(inputs)) {
      if (NON_PROP_KEY(key)) continue;
      keys.add(key.split(".")[0]);
    }
  }

  if (entry.structureValuePath) {
    const value = (loadYaml(entry.structureValuePath) || {}).value || {};

    for (const key of Object.keys(value)) {
      if (key === "_component" || NON_PROP_KEY(key)) continue;
      keys.add(key);
    }
  }

  return { keys, hasRest };
}

const HTML_ATTRIBUTE_PROPS = new Set(["class", "id", "style", "role"]);

const isPassThrough = (prop) =>
  NON_PROP_KEY(prop) ||
  HTML_ATTRIBUTE_PROPS.has(prop) ||
  prop === "useDefaultEditableBinding" ||
  prop.startsWith("data-") ||
  prop.startsWith("aria-");

const inputKey = (key) => key.split(".")[0].replace(/\[\*\]$/, "");

function declaredInputs(root, inputsPath, structureValuePath) {
  const declared = new Set();
  const addFile = (abs) => {
    if (!existsSync(abs)) return;
    for (const key of Object.keys(loadYaml(abs) || {})) declared.add(inputKey(key));
  };

  addFile(inputsPath);
  if (structureValuePath) {
    const structureValue = loadYaml(structureValuePath) || {};

    for (const key of Object.keys(structureValue._inputs || {})) declared.add(inputKey(key));
    for (const pattern of structureValue._inputs_from_glob || []) {
      addFile(join(root, String(pattern).replace(/^\//, "")));
    }
  }

  return declared;
}

/**
 * Props a main component destructures that no input declares (`inputs.yml`, the structure
 * value's `_inputs`, or a file its `_inputs_from_glob` loads). HTML attributes, `data-*`,
 * `aria-*` and `useDefaultEditableBinding` are pass-through and never need one.
 *
 * @param {string} root repo root.
 * @param {{
 *   parsed: { props: Set<string> } | null,
 *   isMain: boolean,
 *   inputsPath: string | null,
 *   structureValuePath: string | null,
 * }} entry a `byKey` entry from {@link buildComponentIndex}.
 * @returns {string[]}
 */
export function missingInputs(root, entry) {
  if (!entry.isMain || !entry.inputsPath || !entry.parsed) return [];
  const declared = declaredInputs(root, entry.inputsPath, entry.structureValuePath);

  return [...entry.parsed.props].filter((prop) => !isPassThrough(prop) && !declared.has(prop));
}

/**
 * {@link missingInputs} over every component, paths relative to `root`.
 *
 * @param {string} root repo root.
 * @returns {Promise<{ inputs: string, astro: string, prop: string }[]>}
 */
export async function allMissingInputs(root) {
  const { byKey } = await buildComponentIndex(root);
  const rows = [];

  for (const entry of byKey.values()) {
    for (const prop of missingInputs(root, entry)) {
      rows.push({
        inputs: relative(root, /** @type {string} */ (entry.inputsPath)),
        astro: relative(root, entry.astroAbs),
        prop,
      });
    }
  }

  return rows;
}
