import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { allMissingInputs } from "../../scripts/lib/componentModel.mjs";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));

describe("CloudCannon input coverage", () => {
  it("declares an input, hidden when a parent sets it, for every prop a component reads", async () => {
    expect(await allMissingInputs(root)).toEqual([]);
  });
});
