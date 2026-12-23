import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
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

function sendNotFound(res) {
  res.writeHead(404, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not Found\n');
}

/**
 * Build the portal HTTP server.
 * @param {{root: string, config: object, logger?: {info?: Function, error?: Function}, statusService?: {get: Function}}} options
 */
export function createApp({ root, config, logger = console, statusService } = {}) {
  if (!root) throw new TypeError('root is required');
  if (!config) throw new TypeError('config is required');
  if (!fs.existsSync(root)) throw new TypeError(`root does not exist: ${root}`);

  const siteRoot = fs.realpathSync(path.resolve(root));
  const allowedRoots = [path.join(siteRoot, 'dist'), path.join(siteRoot, 'public')];
  const rootIndex = path.join(siteRoot, 'index.html');
  const status = statusService ?? createStatusService(config);

  async function serveStatic(req, res, pathname, head) {
    let rel;
    try {
      rel = decodeURIComponent(pathname);
    } catch {
      return sendNotFound(res);
    }
    if (rel.includes('\0')) return sendNotFound(res);

    if (rel === '/') {
      rel = fs.existsSync(path.join(siteRoot, 'dist', 'index.html')) ? '/dist/index.html' : '/index.html';
    }
    if (rel.endsWith('/')) rel += 'index.html';

    const candidate = path.resolve(siteRoot, `.${rel}`);
    if (!isInside(candidate, siteRoot)) return sendNotFound(res);

    const realFile = await fsp.realpath(candidate).catch(() => null);
    if (!realFile) return sendNotFound(res);

    const isRootIndex = realFile === rootIndex;
    const allowedRoot = allowedRoots.find((dir) => isInside(realFile, dir));
    if (!isRootIndex && !allowedRoot) return sendNotFound(res);

    const relSegments = path.relative(isRootIndex ? siteRoot : allowedRoot, realFile).split(path.sep);
    if (relSegments.some((segment) => segment.startsWith('.'))) return sendNotFound(res);

    const stat = await fsp.stat(realFile).catch(() => null);
    if (!stat?.isFile()) return sendNotFound(res);

    const type = MIME[path.extname(realFile).toLowerCase()] ?? 'application/octet-stream';
    const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
    const cacheControl = type.startsWith('text/html') ? 'no-cache' : 'public, max-age=300';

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
    fs.createReadStream(realFile)
      .on('error', () => res.destroy())
      .pipe(res);
  }

  async function handle(req, res) {
    const head = req.method === 'HEAD';
    if (req.method !== 'GET' && !head) {
      res.writeHead(405, { ...SECURITY_HEADERS, Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed\n');
      return;
    }

    let url;
    try {
      url = new URL(req.url, 'http://portal.local');
    } catch {
      sendJson(res, 400, { error: 'bad_request' }, { head });
      return;
    }

    if (url.pathname === '/api/health') {
      sendJson(res, 200, { status: 'ok', uptimeSec: Math.round(process.uptime()), now: new Date().toISOString() }, { head });
      return;
    }

    if (url.pathname === '/api/status') {
      try {
        const payload = await status.get({ refresh: url.searchParams.get('refresh') === '1' });
        sendJson(res, 200, payload, { head });
      } catch (error) {
        logger?.error?.(`status probe failed: ${error?.stack ?? error}`);
        sendJson(res, 502, { error: 'probe_failed' }, { head });
      }
      return;
    }

    if (url.pathname.startsWith('/api/')) {
      sendJson(res, 404, { error: 'not_found' }, { head });
      return;
    }

    await serveStatic(req, res, url.pathname, head);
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
