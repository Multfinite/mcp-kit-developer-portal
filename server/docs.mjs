import fs from 'node:fs';
import path from 'node:path';
import { renderMarkdown } from './markdown.mjs';

const SLUG = /^[a-z0-9][a-z0-9-]*$/;

/**
 * Loads Markdown pages from the docs/ directory of the repository.
 * Files are read on demand and cached by mtime, so editing a doc and
 * reloading the page shows the change without a restart.
 */
export function createDocs({ docsDir }) {
  const cache = new Map();

  function files() {
    if (!fs.existsSync(docsDir)) return [];
    return fs.readdirSync(docsDir).filter((name) => name.endsWith('.md')).sort();
  }

  function read(slug) {
    if (!SLUG.test(slug)) return null;
    const file = path.join(docsDir, `${slug}.md`);
    if (!fs.existsSync(file)) return null;
    const stat = fs.statSync(file);
    const cached = cache.get(slug);
    if (cached && cached.mtimeMs === stat.mtimeMs) return cached.doc;
    const source = fs.readFileSync(file, 'utf8');
    const titleMatch = source.match(/^#\s+(.+)$/m);
    const doc = {
      slug,
      title: titleMatch ? titleMatch[1].trim() : slug,
      html: renderMarkdown(source),
    };
    cache.set(slug, { mtimeMs: stat.mtimeMs, doc });
    return doc;
  }

  function list() {
    return files()
      .map((name) => read(name.replace(/\.md$/, '')))
      .filter(Boolean)
      .map(({ slug, title }) => ({ slug, title }))
      .sort((a, b) => (a.slug === 'index' ? -1 : b.slug === 'index' ? 1 : a.slug.localeCompare(b.slug)));
  }

  return { list, read };
}
