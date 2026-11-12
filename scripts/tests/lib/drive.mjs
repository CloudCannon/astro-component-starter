// Passed to `page.evaluate`, which serializes the function source: it must not close over
// anything in this module.
export const drive = () => {
  for (const sel of [
    "details > summary",
    "[aria-expanded]",
    "[popovertarget]",
    ".accordion-item button",
    "[role='tab']",
    ".theme-toggle",
  ]) {
    for (const el of document.querySelectorAll(sel)) {
      try {
        el.click();
      } catch {
        /* inert control */
      }
    }
  }
  for (const el of document.querySelectorAll("details")) el.open = true;
  return document.querySelectorAll("[aria-expanded='true'], details[open], :popover-open").length;
};
