import postcss, { type AtRule } from "postcss";
import { describe, expect, it } from "vitest";
import { classesFromMarkup, classesFromScript, liveBlocks } from "../../scripts/build/pruneCss.mjs";

function blocksOf(css: string) {
  const blocks: { node: AtRule; text: string }[] = [];

  postcss.parse(css).each((node) => {
    if (node.type === "atrule" && node.name === "layer")
      blocks.push({ node, text: node.toString() });
  });
  return blocks;
}

const decide = (css: string, present: string[], pageText = "") =>
  liveBlocks({ blocks: blocksOf(css), present: new Set(present), pageText });

describe("liveBlocks", () => {
  it("keeps a block when every class of a selector is present", () => {
    expect(decide("@layer components { .a .b { color: red; } }", ["a", "b"])).toEqual([
      { live: true, matched: ["a", "b"] },
    ]);
  });

  it("drops a block when a required class is missing", () => {
    expect(decide("@layer components { .a .b { color: red; } }", ["a"])).toEqual([
      { live: false, matched: null },
    ]);
  });

  it("keeps a block whose only classes sit under a functional pseudo", () => {
    expect(decide("@layer components { :is(.x) { color: red; } }", [])).toEqual([
      { live: true, matched: [] },
    ]);
  });

  it("revives a dead block whose keyframes a live block names", () => {
    const css =
      "@layer components { @keyframes spin { to { rotate: 1turn; } } }\n" +
      "@layer components { .loader { animation: spin 1s; } }";
    const blocks = blocksOf(css);
    const pageText = blocks.map((b) => b.text).join("\n");

    expect(liveBlocks({ blocks, present: new Set(["loader"]), pageText })).toEqual([
      { live: true, matched: null },
      { live: true, matched: ["loader"] },
    ]);
    expect(liveBlocks({ blocks, present: new Set(), pageText })).toEqual([
      { live: false, matched: null },
      { live: false, matched: null },
    ]);
  });
});

describe("class sources", () => {
  it("reads class attributes and script string literals", () => {
    expect([...classesFromMarkup(`<div class="a b"><p class='c'></p></div>`)]).toEqual([
      "a",
      "b",
      "c",
    ]);
    const fromScript = new Set<string>();

    classesFromScript(`el.classList.add("is-open"); const k = \`card-\${variant}\`;`, fromScript);
    expect(fromScript.has("is-open")).toBe(true);
    expect([...fromScript].some((c) => c.startsWith("card-") && c.length > 5)).toBe(false);
  });
});
