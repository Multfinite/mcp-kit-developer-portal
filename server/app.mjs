import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { createDocs } from './docs.mjs';
import { createRenderer } from './render.mjs';
import { createStatusService } from './status.mjs';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

/** Top-level asset URLs served from public/ for the generated pages. */
const ASSETS = {
  '/styles.css': 'styles.css',
  '/app.js': 'app.js',
};

function isInside(child, parent) {
  return child === parent || child.startsWith(parent + path.sep);
}

function sendJson(res, statusCode, payload, { head = false } = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(head ? undefined : body);
}

function sendHtml(res, html, { statusCode = 200, head = false } = {}) {
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': Buffer.byteLength(html),
    'Cache-Control': 'no-cache',
  });
  res.end(head ? undefined : html);
}

/**
 * Build the portal HTTP server: generated pages for every configured
 * machine/service, JSON APIs and static assets.
 * @param {{root: string, config: object, logger?: {info?: Function, error?: Function}, statusService?: {get: Function}, renderer?: Function}} options
 */
export function createApp({ root, config, logger = console, statusService, renderer } = {}) {
  if (!root) throw new TypeError('root is required');
  if (!config) throw new TypeError('config is required');
  if (!fs.existsSync(root)) throw new TypeError(`root does not exist: ${root}`);

  const siteRoot = fs.realpathSync(path.resolve(root));
  const publicDir = fs.realpathSync(path.join(siteRoot, 'public'));
  const render = renderer ?? createRenderer({ publicDir, basePath: config.basePath ?? '' });
  const status = statusService ?? createStatusService(config);
  const docs = createDocs({ docsDir: path.join(siteRoot, 'docs') });
  const machines = config.machines;

  function bootstrap(extra = {}) {
    return { config: { linkMode: 'path' }, machines, ...extra };
  }

  async function statusMap() {
    try {
      const result = await status.get();
      const map = {};
      for (const service of result.services) map[service.id] = service.state;
      return map;
    } catch (error) {
      logger?.error?.(`status probe failed: ${error?.stack ?? error}`);
      return null;
    }
  }

  function matchMachine(segments) {
    let best = null;
    for (const machine of machines) {
      const parts = machine.path ? machine.path.split('/') : [];
      if (parts.length > segments.length) continue;
      if (!parts.every((part, index) => segments[index] === part)) continue;
      if (!best || parts.length > best.parts.length) best = { machine, parts };
    }
    return best;
  }

  async function serveFile(req, res, filePath, head) {
    const realFile = await fsp.realpath(filePath).catch(() => null);
    if (!realFile || !isInside(realFile, publicDir)) {
      res.writeHead(404, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found\n');
      return;
    }
    const stat = await fsp.stat(realFile).catch(() => null);
    if (!stat?.isFile()) {
      res.writeHead(404, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found\n');
      return;
    }
    const type = MIME[path.extname(realFile).toLowerCase()] ?? 'application/octet-stream';
    const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
    // No-cache + ETag: cheap revalidation, never a stale app.js after an update.
    const cacheControl = 'no-cache';
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, { ...SECURITY_HEADERS, ETag: etag, 'Cache-Control': cacheControl });
      res.end();
      return;
    }
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': type,
      'Content-Length': stat.size,
      ETag: etag,
      'Cache-Control': cacheControl,
    });
    if (head) {
      res.end();
      return;
    }
    fs.createReadStream(realFile).on('error', () => res.destroy()).pipe(res);
  }

  /**
   * Proxy /doctor/<rest> to the Doctor web trigger (P:\scripts\doctor-web.py,
   * 127.0.0.1:19090), stripping the /doctor prefix like the nginx location.
   */
  function proxyDoctor(req, res, targetPath, head) {
    return new Promise((resolve, reject) => {
      const upstream = http.request({
        host: '127.0.0.1',
        port: 19090,
        path: targetPath,
        method: req.method,
        headers: { ...req.headers, host: 'doctor-web' },
      }, (upstreamRes) => {
        res.writeHead(upstreamRes.statusCode ?? 502, upstreamRes.headers);
        if (!head) upstreamRes.pipe(res);
        upstreamRes.on('end', resolve);
        upstreamRes.on('error', reject);
      });
      upstream.on('error', reject);
      req.pipe(upstream);
    });
  }

  async function handle(req, res) {
    const head = req.method === 'HEAD';

    let url;
    try {
      url = new URL(req.url, 'http://portal.local');
    } catch {
      sendJson(res, 400, { error: 'bad_request' }, { head });
      return;
    }

    // Doctor web trigger: /doctor/<rest> -> /<rest> on the doctor web (127.0.0.1:19090).
    if (url.pathname === '/doctor' || url.pathname.startsWith('/doctor/')) {
      let targetPath;
      if (url.pathname.startsWith('/doctor/')) {
        const rest = url.pathname.slice('/doctor/'.length);
        targetPath = rest ? '/' + rest : '/';
      } else {
        targetPath = '/';
      }
      targetPath += url.search;
      proxyDoctor(req, res, targetPath, head).catch((error) => {
        logger?.error?.(`doctor proxy failed: ${error?.stack ?? error}`);
        if (!res.headersSent) {
          res.writeHead(502, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('doctor upstream unavailable\n');
        } else {
          res.destroy();
        }
      });
      return;
    }

    if (req.method !== 'GET' && !head) {
      res.writeHead(405, { ...SECURITY_HEADERS, Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed\n');
      return;
    }

    if (url.pathname === '/portal/api/health') {
      sendJson(res, 200, { status: 'ok', uptimeSec: Math.round(process.uptime()), now: new Date().toISOString() }, { head });
      return;
    }

    if (url.pathname === '/portal/api/catalog') {
      sendJson(res, 200, { machines, basePath: config.basePath ?? '' }, { head });
      return;
    }

    if (url.pathname === '/portal/api/status') {
      try {
        const payload = await status.get({ refresh: url.searchParams.get('refresh') === '1' });
        sendJson(res, 200, payload, { head });
      } catch (error) {
        logger?.error?.(`status probe failed: ${error?.stack ?? error}`);
        sendJson(res, 502, { error: 'probe_failed' }, { head });
      }
      return;
    }

    if (url.pathname.startsWith('/portal/api/')) {
      sendJson(res, 404, { error: 'not_found' }, { head });
      return;
    }

    // Static assets used by the generated pages.
    if (ASSETS[url.pathname]) {
      await serveFile(req, res, path.join(publicDir, ASSETS[url.pathname]), head);
      return;
    }

    // The static design gallery stays available under /public/.
    if (url.pathname.startsWith('/public/')) {
      const candidate = path.resolve(siteRoot, `.${url.pathname}`);
      if (!isInside(candidate, publicDir)) {
        res.writeHead(404, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found\n');
        return;
      }
      await serveFile(req, res, candidate, head);
      return;
    }

    let segments;
    try {
      segments = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    } catch {
      sendHtml(res, render('notFound', { bootstrap: bootstrap() }), { statusCode: 404, head });
      return;
    }

    if (segments.length === 0) {
      sendHtml(res, render('home', { bootstrap: bootstrap() }), { head });
      return;
    }
    if (segments.length === 1 && segments[0] === 'status') {
      const map = await statusMap();
      sendHtml(res, render('status', { bootstrap: bootstrap(map ? { status: map } : {}) }), { head });
      return;
    }
    if (segments[0] === 'docs') {
      const prefix = config.basePath ?? '';
      if (url.pathname === '/docs') {
        res.writeHead(302, { ...SECURITY_HEADERS, Location: `${prefix}/docs/` });
        res.end();
        return;
      }
      const slug = segments.length === 1 ? 'index' : (segments.length === 2 ? segments[1] : null);
      const doc = slug ? docs.read(slug) : null;
      if (!doc) {
        sendHtml(res, render('notFound', { bootstrap: bootstrap() }), { statusCode: 404, head });
        return;
      }
      const nav = docs.list().map((item) => {
        const current = item.slug === slug ? ' aria-current="page"' : '';
        return `<a class="docs-nav__link" href="${prefix}/docs/${item.slug}/"${current}>${item.title}</a>`;
      }).join('');
      const content = `<div class="docs-layout"><nav class="docs-nav" aria-label="Документация">${nav}</nav>` +
        `<article class="doc">${doc.html}</article></div>`;
      sendHtml(res, render('docs', { bootstrap: bootstrap(), content, title: `${doc.title} · MCP Kit` }), { head });
      return;
    }
    if (segments.length === 2 && segments[0] === 'oauth2' && segments[1] === 'sign_in') {
      sendHtml(res, render('signin', { bootstrap: bootstrap() }), { head });
      return;
    }
    if (segments.length === 2 && segments[0] === 'oauth2' && segments[1] === 'error') {
      sendHtml(res, render('authError', { bootstrap: bootstrap() }), { head });
      return;
    }
    if (segments.length === 1 && segments[0] === 'oidc') {
      sendHtml(res, render('oidc', { bootstrap: bootstrap() }), { head });
      return;
    }

    const match = matchMachine(segments);
    if (!match) {
      sendHtml(res, render('notFound', { bootstrap: bootstrap() }), { statusCode: 404, head });
      return;
    }
    const { machine, parts } = match;
    const rest = segments.slice(parts.length);

    if (rest.length === 0) {
      sendHtml(res, render('machine', { machine: machine.id, bootstrap: bootstrap() }), { head });
      return;
    }

    const service = machine.services.find((entry) => entry.id === rest[0]);
    if (!service || rest.length > 2) {
      sendHtml(res, render('notFound', { bootstrap: bootstrap() }), { statusCode: 404, head });
      return;
    }

    sendHtml(res, render('service', {
      machine: machine.id,
      service: service.id,
      child: rest[1],
      bootstrap: bootstrap(),
    }), { head });
  }

  return http.createServer((req, res) => {
    const started = performance.now();
    res.on('finish', () => {
      logger?.info?.(`${req.method} ${req.url} ${res.statusCode} ${Math.round(performance.now() - started)}ms`);
    });
    handle(req, res).catch((error) => {
      logger?.error?.(`request failed: ${error?.stack ?? error}`);
      if (!res.headersSent) sendJson(res, 500, { error: 'internal_error' });
      else res.destroy();
    });
  });
}

