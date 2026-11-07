import MarkdownIt from "markdown-it";

const md = new MarkdownIt({ html: true });

const HARD_BREAK_NEWLINE = /<br\s*\/?>\n/g;

function withoutBreakNewlines(html: string): string {
  return html.replace(HARD_BREAK_NEWLINE, "<br>");
}

export function renderMarkdown(text?: string | null): string {
  return text ? withoutBreakNewlines(md.render(text)) : "";
}

export function renderMarkdownInline(text?: string | null): string {
  return text ? withoutBreakNewlines(md.renderInline(text)) : "";
}

export function hasCodeFence(body?: string | null): boolean {
  return /^ {0,3}(```|~~~)/m.test(body ?? "");
}
