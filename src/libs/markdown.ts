import { marked } from 'marked';
import sanitizeHtml from 'sanitize-html';

// Server-only: the pages' HTML is rendered here and sent ready to the browser.

/**
 * Renders the author's Markdown to HTML and keeps only headings, paragraphs,
 * lists, links and emphasis. Raw HTML in the Markdown never reaches the page:
 * a tag outside the allowlist is dropped, a `<script>` or `<style>` with its
 * content. The page title is the only `h1`, so `#` becomes an `h2`. A single
 * line break stays one, as the author typed it (an address in the Impressum).
 */
export function renderMarkdown(markdown: string): string {
  const html = marked.parse(markdown, { async: false, gfm: true, breaks: true });
  return sanitizeHtml(html, {
    allowedTags: ['h2', 'h3', 'h4', 'p', 'br', 'ul', 'ol', 'li', 'a', 'strong', 'em'],
    allowedAttributes: { a: ['href'] },
    allowedSchemes: ['http', 'https', 'mailto'],
    transformTags: { h1: 'h2', h5: 'h4', h6: 'h4' },
  });
}
