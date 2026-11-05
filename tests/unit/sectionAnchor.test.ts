import { describe, expect, it } from "vitest";
import {
  claimSectionId,
  firstHeadingSlug,
  firstHeadingSlugFromBlocks,
} from "../../src/components/utils/sectionAnchor";

describe("claimSectionId", () => {
  it("returns the base when nothing on the page has claimed it", () => {
    const registry = new Set<string>();

    expect(claimSectionId(registry, "about-us")).toBe("about-us");
    expect(registry.has("about-us")).toBe(true);
  });

  it("suffixes every later claim of the same base", () => {
    const registry = new Set<string>(["about-us"]);

    expect(claimSectionId(registry, "about-us")).toBe("about-us-2");
    expect(claimSectionId(registry, "about-us")).toBe("about-us-3");
  });

  it("skips a suffix a heading already took", () => {
    const registry = new Set<string>(["faq", "faq-2"]);

    expect(claimSectionId(registry, "faq")).toBe("faq-3");
  });
});

describe("firstHeadingSlug", () => {
  it("slugs the text of the first heading, ignoring inner markup and entities", () => {
    const html =
      '<p>intro</p><h2 id="x"><span class="heading-inner">Our <em>Team</em> &amp; Partners</span></h2><h3>Later</h3>';

    expect(firstHeadingSlug(html)).toBe("our-team-partners");
  });

  it("decodes numeric entities", () => {
    expect(firstHeadingSlug("<h2>Caf&#233; &#x26; Bar</h2>")).toBe("caf-bar");
  });

  it("returns an empty string without a heading", () => {
    expect(firstHeadingSlug("<p>No heading here</p>")).toBe("");
  });
});

describe("firstHeadingSlugFromBlocks", () => {
  it("finds the first heading block at any depth", () => {
    const blocks = [
      { _component: "building-blocks/core-elements/simple-text", text: "Eyebrow" },
      {
        _component: "building-blocks/wrappers/split",
        leftSections: [
          { _component: "building-blocks/core-elements/heading", text: "Why Choose Us" },
        ],
      },
    ];

    expect(firstHeadingSlugFromBlocks(blocks)).toBe("why-choose-us");
  });

  it("ignores a heading block whose text is blank", () => {
    const blocks = [
      { _component: "building-blocks/core-elements/heading", text: "  " },
      { _component: "building-blocks/core-elements/heading", text: "Second" },
    ];

    expect(firstHeadingSlugFromBlocks(blocks)).toBe("second");
  });

  it("returns an empty string when no heading block exists", () => {
    expect(firstHeadingSlugFromBlocks([{ _component: "building-blocks/core-elements/text" }])).toBe(
      ""
    );
    expect(firstHeadingSlugFromBlocks(undefined)).toBe("");
  });
});
