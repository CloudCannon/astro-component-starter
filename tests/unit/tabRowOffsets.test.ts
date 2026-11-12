import { describe, expect, it } from "vitest";
import { tabRowOffsets } from "../../src/components/utils/tabRowOffsets";

const tab = (width: number, height = 40) => ({ width, height });

describe("tabRowOffsets", () => {
  it("keeps tabs on one line while they fit, advancing by width plus the column gap", () => {
    expect(tabRowOffsets([tab(100), tab(120), tab(80)], 400, 10, 8)).toEqual([
      { x: 0, y: 0 },
      { x: 110, y: 0 },
      { x: 240, y: 0 },
    ]);
  });

  it("starts a new line when the next tab would cross the available width", () => {
    expect(tabRowOffsets([tab(150), tab(150), tab(150)], 400, 20, 8)).toEqual([
      { x: 0, y: 0 },
      { x: 170, y: 0 },
      { x: 0, y: 48 },
    ]);
  });

  it("drops each line by the tallest tab on the line above plus the row gap", () => {
    expect(
      tabRowOffsets([tab(200, 40), tab(150, 64), tab(300, 40), tab(300, 40)], 400, 0, 12)
    ).toEqual([
      { x: 0, y: 0 },
      { x: 200, y: 0 },
      { x: 0, y: 76 },
      { x: 0, y: 128 },
    ]);
  });

  it("does not count the trailing column gap against the line", () => {
    expect(tabRowOffsets([tab(195), tab(200)], 400, 5, 0)).toEqual([
      { x: 0, y: 0 },
      { x: 200, y: 0 },
    ]);
  });

  it("tolerates sub-pixel overshoot from fractional widths", () => {
    expect(tabRowOffsets([tab(200), tab(200.4)], 400, 0, 0)?.[1]).toEqual({ x: 200, y: 0 });
    expect(tabRowOffsets([tab(200), tab(200.6)], 400, 0, 0)?.[1]).toEqual({ x: 0, y: 40 });
  });

  it("keeps a tab wider than the row on its own line instead of an empty one above it", () => {
    expect(tabRowOffsets([tab(500), tab(100)], 400, 0, 0)).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 40 },
    ]);
  });

  it("returns null until the row and every tab have been laid out", () => {
    expect(tabRowOffsets([], 400, 0, 0)).toBeNull();
    expect(tabRowOffsets([tab(100)], 0, 0, 0)).toBeNull();
    expect(tabRowOffsets([tab(100), tab(0, 0)], 400, 0, 0)).toBeNull();
  });
});
