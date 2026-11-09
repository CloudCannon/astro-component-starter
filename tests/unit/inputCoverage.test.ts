import { existsSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildComponentIndex, loadYaml, NON_PROP_KEY } from "../../scripts/lib/componentModel.mjs";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));

const HTML_ATTRIBUTE_PROPS = new Set(["class", "id", "style", "role"]);
const isPassThrough = (prop: string) =>
  NON_PROP_KEY(prop) ||
  HTML_ATTRIBUTE_PROPS.has(prop) ||
  prop === "useDefaultEditableBinding" ||
  prop.startsWith("data-") ||
  prop.startsWith("aria-");

const inputKey = (key: string) => key.split(".")[0].replace(/\[\*\]$/, "");

function declaredInputs(inputsPath: string, structureValuePath: string | null) {
  const declared = new Set<string>();
  const addFile = (abs: string) => {
    if (!existsSync(abs)) return;
    for (const key of Object.keys(loadYaml(abs) || {})) declared.add(inputKey(key));
  };

  addFile(inputsPath);
  if (structureValuePath) {
    const structureValue: { _inputs?: Record<string, unknown>; _inputs_from_glob?: string[] } =
      loadYaml(structureValuePath) || {};

    for (const key of Object.keys(structureValue._inputs || {})) declared.add(inputKey(key));
    for (const pattern of structureValue._inputs_from_glob || []) {
      addFile(join(root, String(pattern).replace(/^\//, "")));
    }
  }

  return declared;
}

describe("CloudCannon input coverage", () => {
  it("declares an input, hidden when a parent sets it, for every prop a component reads", async () => {
    const { byKey } = await buildComponentIndex(root);
    const missing: string[] = [];

    for (const entry of byKey.values()) {
      if (!entry.isMain || !entry.inputsPath || !entry.parsed) continue;
      const declared = declaredInputs(entry.inputsPath, entry.structureValuePath);

      for (const prop of entry.parsed.props) {
        if (isPassThrough(prop) || declared.has(prop)) continue;
        missing.push(`${relative(root, entry.inputsPath)}: ${prop}`);
      }
    }

    expect(missing).toEqual([]);
  });
});
