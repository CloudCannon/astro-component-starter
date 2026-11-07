import { describe, expect, it } from "vitest";
import { renderMarkdown, renderMarkdownInline } from "../../src/components/utils/markdown";

describe("renderMarkdown", () => {
  it("renders block-level HTML with wrapping paragraphs", () => {
    expect(renderMarkdown("**bold**")).toBe("<p><strong>bold</strong></p>");
  });

  it("renders block structures such as lists", () => {
    const html = renderMarkdown("- one\n- two");

    expect(html).toContain("<ul>");
    expect(html).toContain("<li>one</li>");
    expect(html).toContain("<li>two</li>");
  });

  it("renders a hard line break as a bare <br> with no newline after it, so white-space: pre-wrap on the body shows one break", () => {
    expect(renderMarkdown("a  \nb")).toBe("<p>a<br>b</p>");
    expect(renderMarkdown("c\\\nd")).toBe("<p>c<br>d</p>");
  });

  it("writes no newline between block elements, so a pre-wrap body shows no blank line between them", () => {
    expect(renderMarkdown("a\n\nb")).toBe("<p>a</p><p>b</p>");
    expect(renderMarkdown("- x\n\n- y")).toBe("<ul><li><p>x</p></li><li><p>y</p></li></ul>");
    expect(renderMarkdown("# T\n\ntext")).toBe("<h1>T</h1><p>text</p>");
  });

  it("keeps the newlines inside a fenced code block", () => {
    expect(renderMarkdown("```\nl1\nl2\n```")).toBe("<pre><code>l1\nl2\n</code></pre>");
  });

  it("passes raw HTML through (parser is configured with html: true)", () => {
    expect(renderMarkdown('<div class="raw">kept</div>')).toContain('<div class="raw">kept</div>');
  });

  it("returns an empty string for empty, null, and undefined input", () => {
    expect(renderMarkdown("")).toBe("");
    expect(renderMarkdown(null)).toBe("");
    expect(renderMarkdown(undefined)).toBe("");
  });
});

describe("renderMarkdownInline", () => {
  it("renders inline HTML without block wrappers", () => {
    expect(renderMarkdownInline("**bold**")).toBe("<strong>bold</strong>");
    expect(renderMarkdownInline("a *b* c")).toBe("a <em>b</em> c");
  });

  it("renders an inline hard line break as a bare <br>", () => {
    expect(renderMarkdownInline("a  \nb")).toBe("a<br>b");
  });

  it("passes raw inline HTML through", () => {
    expect(renderMarkdownInline('see <a href="/x">here</a>')).toContain('<a href="/x">here</a>');
  });

  it("returns an empty string for empty, null, and undefined input", () => {
    expect(renderMarkdownInline("")).toBe("");
    expect(renderMarkdownInline(null)).toBe("");
    expect(renderMarkdownInline(undefined)).toBe("");
  });
});
