/** Also run by `editor-live-sync.js`, where inline scripts don't run. */

import { tabRowOffsets } from "../../../utils/tabRowOffsets";

const ROW_SELECTOR = ".content-selector-items.nav-top.nav-align-start";
const observers = new WeakMap<HTMLElement, ResizeObserver>();

function tablistsOf(row: HTMLElement): HTMLElement[] {
  return Array.from(
    row.querySelectorAll<HTMLElement>(":scope > .content-selector-item > .content-selector-tablist")
  );
}

function layoutRow(row: HTMLElement): void {
  const tablists = tablistsOf(row);
  const rowStyle = getComputedStyle(row);
  const available =
    row.clientWidth -
    (parseFloat(rowStyle.paddingInlineStart) || 0) -
    (parseFloat(rowStyle.paddingInlineEnd) || 0);
  const tablistStyle = tablists[0] ? getComputedStyle(tablists[0]) : null;
  const offsets = tabRowOffsets(
    tablists.map((tablist) => tablist.getBoundingClientRect()),
    available,
    parseFloat(tablistStyle?.columnGap ?? "") || 0,
    parseFloat(tablistStyle?.rowGap ?? "") || 0
  );

  // Without offsets the wrapped layout stacks every tab at one spot; the unwrapped row scrolls.
  if (!offsets) return;

  offsets.forEach(({ x, y }, index) => {
    tablists[index].style.setProperty("--content-selector-tab-offset-x", `${x}px`);
    tablists[index].style.setProperty("--content-selector-tab-offset-y", `${y}px`);
  });
  row.setAttribute("data-tabs-wrapped", "");
}

function observeRow(row: HTMLElement): void {
  if (typeof ResizeObserver === "undefined") return;

  let observer = observers.get(row);

  if (!observer) {
    let frame = 0;

    observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => layoutRow(row));
    });
    observers.set(row, observer);
    observer.observe(row);
  }

  tablistsOf(row).forEach((tablist) => observer.observe(tablist));
}

export function setupWrappedTabRows(root: ParentNode = document): void {
  const rows = new Set(root.querySelectorAll<HTMLElement>(ROW_SELECTOR));
  const enclosing = root instanceof Element ? root.closest<HTMLElement>(ROW_SELECTOR) : null;

  if (enclosing) rows.add(enclosing);

  rows.forEach((row) => {
    layoutRow(row);
    observeRow(row);
  });
}
