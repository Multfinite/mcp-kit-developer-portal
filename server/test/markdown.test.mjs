// Тесты: markdown-рендер документации
import assert from 'node:assert/strict';
import test from 'node:test';
import { escapeHtml, renderMarkdown } from '../markdown.mjs';

test('escapes raw HTML', () => {
  assert.equal(escapeHtml('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
  assert.equal(renderMarkdown('<img src=x onerror=alert(1)>'), '<p>&lt;img src=x onerror=alert(1)&gt;</p>');
});

test('renders headings, paragraphs and emphasis', () => {
  const html = renderMarkdown('# Title\n\nSome **bold** and *italic* text.');
  assert.match(html, /<h1>Title<\/h1>/);
  assert.match(html, /<p>Some <strong>bold<\/strong> and <em>italic<\/em> text.<\/p>/);
});

test('renders fenced code without interpreting it', () => {
  const html = renderMarkdown('```sh\nnpm start # <b>\n```');
  assert.match(html, /<pre><code class="language-sh">npm start # &lt;b&gt;<\/code><\/pre>/);
});

test('renders lists and tables', () => {
  const html = renderMarkdown('- one\n- two\n\n| A | B |\n| --- | --- |\n| 1 | 2 |');
  assert.match(html, /<ul><li>one<\/li><li>two<\/li><\/ul>/);
  assert.match(html, /<table><thead><tr><th>A<\/th><th>B<\/th><\/tr><\/thead><tbody><tr><td>1<\/td><td>2<\/td><\/tr><\/tbody><\/table>/);
});

test('allows safe links and rejects javascript:', () => {
  assert.match(renderMarkdown('[docs](/docs/)'), /<a href="\/docs\/">docs<\/a>/);
  assert.match(renderMarkdown('[site](https://example.com/)'), /<a href="https:\/\/example.com\/">site<\/a>/);
  assert.doesNotMatch(renderMarkdown('[x](javascript:alert(1))'), /<a /);
});

test('renders inline code and blockquotes', () => {
  const html = renderMarkdown('Use `npm start`.\n\n> quoted');
  assert.match(html, /<code>npm start<\/code>/);
  assert.match(html, /<blockquote><p>quoted<\/p><\/blockquote>/);
});
