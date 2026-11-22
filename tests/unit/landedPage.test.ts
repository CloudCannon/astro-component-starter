import { describe, expect, it } from "vitest";
import { landedOn, servedPath } from "../../scripts/tests/lib/landedPage.mjs";

const base = "http://127.0.0.1:4173";

describe("landedOn", () => {
  it("matches a plain page to the address the browser reports", () => {
    expect(landedOn(base, "/about/", `${base}/about/`)).toBe(true);
  });

  it("matches a page whose file name has an accented letter to its percent-encoded address", () => {
    expect(landedOn(base, "/people/josé-álvarez/", `${base}/people/jos%C3%A9-%C3%A1lvarez/`)).toBe(
      true
    );
  });

  it("matches a page whose file name has a space", () => {
    expect(landedOn(base, "/our team/", `${base}/our%20team/`)).toBe(true);
  });

  it("reports a page that navigated somewhere else", () => {
    expect(landedOn(base, "/people/josé-álvarez/", `${base}/people/`)).toBe(false);
    expect(landedOn(base, "/about/", `${base}/contact/`)).toBe(false);
  });

  it("ignores the query and fragment of the landed address", () => {
    expect(landedOn(base, "/about/", `${base}/about/?ref=1#top`)).toBe(true);
  });

  it("gives the path the browser will ask for", () => {
    expect(servedPath(base, "/people/josé-álvarez/")).toBe("/people/jos%C3%A9-%C3%A1lvarez/");
  });
});
