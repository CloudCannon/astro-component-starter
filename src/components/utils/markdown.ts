import MarkdownIt from "markdown-it";

const md = new MarkdownIt({ html: true });

const HARD_BREAK_NEWLINE = /<br\s*\/?>\n/g;
const BLOCK_BOUNDARY_NEWLINES =
  /(<\/(?:p|h[1-6]|ul|ol|li|dl|dt|dd|blockquote|pre|table|thead|tbody|tfoot|tr|th|td|div|figure)>|<(?:ul|ol|li|dl|blockquote|table|thead|tbody|tfoot|tr)>|<hr\s*\/?>)\n+/g;

function withoutBreakNewlines(html: string): string {
  return html.replace(HARD_BREAK_NEWLINE, "<br>");
}

function withoutBlockNewlines(html: string): string {
  return withoutBreakNewlines(html).replace(BLOCK_BOUNDARY_NEWLINES, "$1").trimEnd();
}

export function renderMarkdown(text?: string | null): string {
  return text ? withoutBlockNewlines(md.render(text)) : "";
}

export function renderMarkdownInline(text?: string | null): string {
  return text ? withoutBreakNewlines(md.renderInline(text)) : "";
}

export function hasCodeFence(body?: string | null): boolean {
  return /^ {0,3}(```|~~~)/m.test(body ?? "");
}
