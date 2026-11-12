export interface TabSize {
  width: number;
  height: number;
}

export interface TabOffset {
  x: number;
  y: number;
}

const SUBPIXEL_TOLERANCE = 0.5;

/** Packs tabs left to right into lines of `available` width; null when any box is unmeasured. */
export function tabRowOffsets(
  sizes: TabSize[],
  available: number,
  columnGap: number,
  rowGap: number
): TabOffset[] | null {
  if (!sizes.length || !(available > 0) || sizes.some(({ width }) => !(width > 0))) return null;

  let x = 0;
  let y = 0;
  let lineHeight = 0;

  return sizes.map(({ width, height }) => {
    if (x > 0 && x + width > available + SUBPIXEL_TOLERANCE) {
      x = 0;
      y += lineHeight + rowGap;
      lineHeight = 0;
    }

    const offset = { x, y };

    x += width + columnGap;
    lineHeight = Math.max(lineHeight, height);

    return offset;
  });
}
