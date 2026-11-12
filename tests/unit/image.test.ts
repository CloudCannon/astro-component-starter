import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import postcss, { type Rule } from "postcss";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getResponsiveWidths,
  heightForWidth,
  imageDisplayWidthStyle,
  prepareImageData,
  resolveImageSource,
  resolveShareImage,
} from "../../src/components/utils/image";

// Local-asset paths need Astro's image service (stubbed in vitest.config.ts); test only remote/public sources.

describe("resolveImageSource", () => {
  it("returns non-/src/ sources unchanged", () => {
    expect(resolveImageSource("https://example.com/pic.jpg")).toBe("https://example.com/pic.jpg");
    expect(resolveImageSource("/images/uploaded.png")).toBe("/images/uploaded.png");
  });

  it("returns a /src/ path unchanged when no matching asset exists", () => {
    expect(resolveImageSource("/src/assets/images/definitely-not-a-real-file-xyz.jpg")).toBe(
      "/src/assets/images/definitely-not-a-real-file-xyz.jpg"
    );
  });
});

describe("resolveShareImage", () => {
  it("returns remote and public paths with no dimensions", () => {
    expect(resolveShareImage("https://example.com/share.jpg")).toEqual({
      src: "https://example.com/share.jpg",
      isSvg: false,
    });
    expect(resolveShareImage("/images/uploaded.png")).toEqual({
      src: "/images/uploaded.png",
      isSvg: false,
    });
  });

  it("flags SVG sources so callers skip the 1200×630 raster crop", () => {
    expect(resolveShareImage("https://example.com/mark.svg").isSvg).toBe(true);
    expect(resolveShareImage("/brand.svg").isSvg).toBe(true);
  });
});

describe("heightForWidth", () => {
  it("scales native height to a srcset-cap width without stretching", () => {
    expect(heightForWidth(1707, 1280, 800)).toBe(600);
    expect(heightForWidth(1440, 1080, 800)).toBe(600);
  });

  it("never returns a zero height", () => {
    expect(heightForWidth(100, 1, 1)).toBe(1);
  });
});

describe("getResponsiveWidths", () => {
  const PRESETS = [640, 1280, 2560];

  it("returns every candidate when no max width is given", () => {
    expect(getResponsiveWidths(PRESETS)).toEqual([640, 1280, 2560]);
  });

  it("includes the native width when it falls between two steps", () => {
    expect(getResponsiveWidths(PRESETS, 1181)).toEqual([640, 1181]);
    expect(getResponsiveWidths(PRESETS, 1707)).toEqual([640, 1280, 1707]);
  });

  it("includes a cropped width, which rarely lands on a step", () => {
    expect(getResponsiveWidths(PRESETS, 960)).toEqual([640, 960]);
  });

  it("keeps the ceiling when the native width exceeds every step", () => {
    expect(getResponsiveWidths(PRESETS, 6000)).toEqual([640, 1280, 2560]);
    expect(getResponsiveWidths(PRESETS, 2560)).toEqual([640, 1280, 2560]);
  });

  it("skips a native width within the tolerance of the largest step", () => {
    expect(getResponsiveWidths(PRESETS, 1350)).toEqual([640, 1280]);
    expect(getResponsiveWidths(PRESETS, 1280)).toEqual([640, 1280]);
  });

  it("falls back to the native width when it is below every step", () => {
    expect(getResponsiveWidths(PRESETS, 400)).toEqual([400]);
    expect(getResponsiveWidths([], 400)).toEqual([400]);
  });

  it("normalizes before capping", () => {
    expect(getResponsiveWidths([2560, "640", 640, -5, 1280.4], 1181)).toEqual([640, 1181]);
  });
});

describe("prepareImageData (non-local sources)", () => {
  it("passes a remote source through without optimization", () => {
    const data = prepareImageData({
      source: "https://example.com/pic.jpg",
      width: 800,
      height: 600,
    });

    expect(data.shouldRenderOptimizedPicture).toBe(false);
    expect(data.imageSrc).toBe("https://example.com/pic.jpg");
    expect(data.imageWidth).toBe(800);
    expect(data.imageHeight).toBe(600);
    expect(data.finalWidth).toBe(800);
    expect(data.finalHeight).toBe(600);
    expect(data.useFit).toBeUndefined();
    expect(data.usePosition).toBeUndefined();
  });

  it("normalizes widths: coerces, drops non-positive values, dedupes, and sorts", () => {
    const data = prepareImageData({
      source: "https://example.com/pic.jpg",
      width: 800,
      widths: [1200, "400", 400, -5, 0, "not-a-number", 800.4],
    });

    expect(data.filteredWidths).toEqual([400, 800, 1200]);
  });

  it("returns an empty widths list when widths is not an array", () => {
    const data = prepareImageData({ source: "https://example.com/pic.jpg", widths: "800" });

    expect(data.filteredWidths).toEqual([]);
  });

  it("ignores aspectRatio for sources that are not optimized local assets", () => {
    const data = prepareImageData({
      source: "/images/uploaded.png",
      width: 1000,
      height: 500,
      aspectRatio: "square",
    });

    expect(data.shouldRenderOptimizedPicture).toBe(false);
    expect(data.finalWidth).toBe(1000);
    expect(data.finalHeight).toBe(500);
    expect(data.useFit).toBeUndefined();
  });
});

describe("prepareImageData source warnings", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("warns when the source is a bare or page-relative path", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    prepareImageData({ source: "images/hero.jpg" });
    prepareImageData({ source: "./hero.jpg" });

    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn.mock.calls[0][0]).toContain('"images/hero.jpg"');
  });

  it("stays quiet for absolute, root-relative, fragment and data sources", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    prepareImageData({ source: "https://example.com/pic.jpg" });
    prepareImageData({ source: "/images/uploaded.png" });
    prepareImageData({ source: "#sprite" });
    prepareImageData({ source: "data:image/png;base64,AAAA" });
    prepareImageData({ source: "" });

    expect(warn).not.toHaveBeenCalled();
  });
});

describe("imageDisplayWidthStyle", () => {
  it("writes a positive width as the display-width custom property", () => {
    expect(imageDisplayWidthStyle(320)).toBe("--image-display-width: 320px");
    expect(imageDisplayWidthStyle("240")).toBe("--image-display-width: 240px");
  });

  it("writes nothing when the width is empty, zero, negative or not a number", () => {
    for (const value of [undefined, null, "", 0, -10, "wide", Number.NaN]) {
      expect(imageDisplayWidthStyle(value)).toBeUndefined();
    }
  });
});

describe("Image inner sizing", () => {
  const source = readFileSync(
    fileURLToPath(
      new URL(
        "../../src/components/building-blocks/core-elements/image/Image.astro",
        import.meta.url
      )
    ),
    "utf8"
  );
  const css = source.slice(source.indexOf("<style is:global>") + 17, source.indexOf("</style>"));
  const declarations = (selector: RegExp) => {
    const found: Record<string, string> = {};

    postcss.parse(css).walkRules((rule: Rule) => {
      if (!selector.test(rule.selector)) return;
      rule.each((node) => {
        if (node.type === "decl") found[node.prop] = node.value;
      });
    });

    return found;
  };

  it("fills the column by default and caps a display width at the column", () => {
    const inner = declarations(/^> \.image-inner$/);

    expect(inner["inline-size"]).toBe("var(--image-display-width, 100%)");
    expect(inner["max-inline-size"]).toBe("100%");
    expect(inner.width).toBeUndefined();
  });

  it("sets the display width on the inner element, not the region root", () => {
    expect(source).toMatch(/class:list=\{\[\s*"image-inner"[\s\S]*?style=\{displayWidthStyle\}/);
    expect(source).toMatch(/displayWidth,\n/);
  });
});
