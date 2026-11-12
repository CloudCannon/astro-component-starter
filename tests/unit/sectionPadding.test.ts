import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import postcss, { type AtRule, type Container, type Rule } from "postcss";
import { describe, expect, it } from "vitest";
import { loadYaml } from "../../scripts/lib/componentModel.mjs";

const fromRoot = (path: string) => fileURLToPath(new URL(`../../${path}`, import.meta.url));
const SECTION_DIR = "src/components/page-sections/builders/custom-section";

const css = postcss.parse(
  readFileSync(fromRoot("src/styles/utils/_spacing-utilities.css"), "utf8")
);
const inputs = loadYaml(fromRoot(`${SECTION_DIR}/custom-section.cloudcannon.inputs.yml`)) as Record<
  string,
  { options: { values: { id: string }[] } }
>;
const optionIds = (prop: string) => inputs[prop].options.values.map((value) => value.id);

type PaddingRule = { kind: string; step: string; prop: string; value: string; index: number };

function paddingRules(container: Container): PaddingRule[] {
  const rules: PaddingRule[] = [];

  container.each((node, index) => {
    if (node.type !== "rule") return;
    const match = /^\.uses-spacing-utils\.pad-([ytb])-([\w-]+)$/.exec((node as Rule).selector);

    if (!match) return;
    (node as Rule).walkDecls((decl) => {
      rules.push({ kind: match[1], step: match[2], prop: decl.prop, value: decl.value, index });
    });
  });

  return rules;
}

const layer = css.nodes.find((node) => node.type === "atrule" && node.name === "layer") as AtRule;
let mobile: AtRule | undefined;

layer.walkAtRules("media", (rule) => {
  mobile = rule;
});

const blocks = { desktop: layer, mobile: mobile! };

describe("Custom Section top and bottom padding utilities", () => {
  it("offers the same steps as vertical padding", () => {
    const vertical = optionIds("paddingVertical");

    expect(optionIds("paddingTop")).toEqual(vertical);
    expect(optionIds("paddingBottom")).toEqual(vertical);
  });

  for (const [name, block] of Object.entries(blocks)) {
    describe(`${name} rules`, () => {
      const rules = paddingRules(block);
      const vertical = new Map(rules.filter((r) => r.kind === "y").map((r) => [r.step, r.value]));
      const lastVertical = Math.max(...rules.filter((r) => r.kind === "y").map((r) => r.index));

      for (const [kind, prop, input] of [
        ["t", "padding-block-start", "paddingTop"],
        ["b", "padding-block-end", "paddingBottom"],
      ] as const) {
        it(`has a pad-${kind}-* rule for every ${input} step, on the pad-y-* scale`, () => {
          for (const step of optionIds(input)) {
            const rule = rules.find((r) => r.kind === kind && r.step === step);

            expect(rule, `pad-${kind}-${step}`).toBeDefined();
            expect(rule!.prop).toBe(prop);
            expect(rule!.value).toBe(step === "none" ? "0" : vertical.get(step));
          }
        });

        it(`places every pad-${kind}-* rule after the pad-y-* rules it overrides`, () => {
          for (const rule of rules.filter((r) => r.kind === kind)) {
            expect(rule.index, `pad-${kind}-${rule.step}`).toBeGreaterThan(lastVertical);
          }
        });
      }
    });
  }

  it("adds the side classes to the section content only when a side is set", () => {
    const source = readFileSync(fromRoot(`${SECTION_DIR}/CustomSection.astro`), "utf8");

    expect(source).toContain("paddingTop && `pad-t-${paddingTop}`");
    expect(source).toContain("paddingBottom && `pad-b-${paddingBottom}`");
  });
});
