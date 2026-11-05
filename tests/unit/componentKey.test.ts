import { describe, expect, it } from "vitest";
import { componentKeyFromPath, pascalToKebab } from "../../src/components/utils/componentKey.mjs";

describe("pascalToKebab", () => {
  it("converts a single PascalCase word", () => {
    expect(pascalToKebab("Button")).toBe("button");
  });

  it("converts multi-word PascalCase names", () => {
    expect(pascalToKebab("HeroCenter")).toBe("hero-center");
    expect(pascalToKebab("ThemeToggleScript")).toBe("theme-toggle-script");
  });

  it("splits every capital, including consecutive capitals", () => {
    // Changing this changes every registry key derived from an acronym filename.
    expect(pascalToKebab("FAQList")).toBe("f-a-q-list");
    expect(pascalToKebab("CTABanner")).toBe("c-t-a-banner");
  });

  it("splits letter/digit boundaries so a digit never fuses two words", () => {
    expect(pascalToKebab("TextBlock2col")).toBe("text-block-2-col");
    expect(pascalToKebab("Hero2Col")).toBe("hero-2-col");
    expect(pascalToKebab("Faq2Col")).toBe("faq-2-col");
  });

  it("leaves already-kebab-case input unchanged", () => {
    expect(pascalToKebab("hero-center")).toBe("hero-center");
  });
});

describe("componentKeyFromPath", () => {
  it("collapses the filename into its directory when the kebab-cased name matches", () => {
    expect(componentKeyFromPath("building-blocks/core-elements/button/Button.astro")).toBe(
      "building-blocks/core-elements/button"
    );
    expect(componentKeyFromPath("page-sections/heroes/hero-center/HeroCenter.astro")).toBe(
      "page-sections/heroes/hero-center"
    );
  });

  it("keeps a child component whose name differs from its directory", () => {
    expect(componentKeyFromPath("building-blocks/wrappers/accordion/AccordionItem.astro")).toBe(
      "building-blocks/wrappers/accordion/accordion-item"
    );
    expect(componentKeyFromPath("navigation/theme-toggle/ThemeToggleScript.astro")).toBe(
      "navigation/theme-toggle/theme-toggle-script"
    );
  });

  it("strips .jsx extensions the same way as .astro", () => {
    expect(componentKeyFromPath("building-blocks/core-elements/button/Button.jsx")).toBe(
      "building-blocks/core-elements/button"
    );
  });

  it("collapses a digit-bearing filename into its matching directory", () => {
    expect(
      componentKeyFromPath("page-sections/explainers/text-block-2-col/TextBlock2col.astro")
    ).toBe("page-sections/explainers/text-block-2-col");
  });

  it("accepts extensionless paths", () => {
    expect(componentKeyFromPath("page-sections/heroes/hero-center/HeroCenter")).toBe(
      "page-sections/heroes/hero-center"
    );
  });

  it("handles a bare filename with no parent directory", () => {
    expect(componentKeyFromPath("Button.astro")).toBe("button");
  });
});
