import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createApp } from '../app.mjs';

function makeRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mcp-portal-'));
  fs.mkdirSync(path.join(root, 'dist'));
  fs.mkdirSync(path.join(root, 'public'));
  fs.writeFileSync(path.join(root, 'dist', 'index.html'), '<h1>home</h1>');
  fs.writeFileSync(path.join(root, 'public', 'machine.html'), '<h1>machine</h1>');
  fs.writeFileSync(path.join(root, 'public', 'styles.css'), 'body{}');
  fs.writeFileSync(path.join(root, 'secret.txt'), 'nope');
  fs.mkdirSync(path.join(root, '.git'));
  fs.writeFileSync(path.join(root, '.git', 'config'), 'nope');
  fs.mkdirSync(path.join(root, 'node_modules'));
  fs.writeFileSync(path.join(root, 'node_modules', 'x.js'), 'nope');
  return root;
}

const silentLogger = { info() {}, error() {} };

async function withApp({ statusService, root: customRoot } = {}, run) {
  const root = customRoot ?? makeRoot();
  const app = createApp({ root, config: { machines: [] }, logger: silentLogger, statusService });
  await new Promise((resolve) => app.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${app.address().port}`;
  try {
    return await run(base, root);
  } finally {
    await new Promise((resolve) => app.close(resolve));
    if (!customRoot) fs.rmSync(root, { recursive: true, force: true });
  }
}

test('serves the home page from dist', async () => {
  await withApp({}, async (base) => {
    const response = await fetch(`${base}/`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /text\/html/);
    assert.equal(await response.text(), '<h1>home</h1>');
  });
});

test('serves public assets with the right content type', async () => {
  await withApp({}, async (base) => {
    const css = await fetch(`${base}/public/styles.css`);
    assert.equal(css.status, 200);
    assert.match(css.headers.get('content-type'), /text\/css/);
    assert.equal(await css.text(), 'body{}');

    const page = await fetch(`${base}/public/machine.html?m=host`);
    assert.equal(page.status, 200);
    assert.equal(await page.text(), '<h1>machine</h1>');
  });
});

test('does not serve files outside dist/ and public/', async () => {
  await withApp({}, async (base) => {
    for (const url of ['/secret.txt', '/package.json', '/.git/config', '/node_modules/x.js']) {
      const response = await fetch(`${base}${url}`);
      assert.equal(response.status, 404, url);
    }
  });
});

test('blocks path traversal, including percent-encoded segments', async () => {
  await withApp({}, async (base) => {
    for (const url of ['/public/../secret.txt', '/public/%2e%2e/secret.txt', '/dist/%2e%2e/%2e%2e/secret.txt']) {
      const response = await fetch(`${base}${url}`);
      assert.equal(response.status, 404, url);
    }
  });
});

test('returns JSON health information', async () => {
  await withApp({}, async (base) => {
    const response = await fetch(`${base}/api/health`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const body = await response.json();
    assert.equal(body.status, 'ok');
    assert.equal(typeof body.uptimeSec, 'number');
    assert.ok(!Number.isNaN(Date.parse(body.now)));
  });
});

test('serves status from the injected status service', async () => {
  const statusService = {
    async get({ refresh } = {}) {
      return { cached: false, refreshRequested: refresh === true, services: [{ id: 'host/git', state: 'up' }] };
    },
  };
  await withApp({ statusService }, async (base) => {
    const response = await fetch(`${base}/api/status?refresh=1`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.refreshRequested, true);
    assert.equal(body.services[0].id, 'host/git');
  });
});

test('maps status service failures to 502', async () => {
  const statusService = { async get() { throw new Error('boom'); } };
  await withApp({ statusService }, async (base) => {
    const response = await fetch(`${base}/api/status`);
    assert.equal(response.status, 502);
    assert.deepEqual(await response.json(), { error: 'probe_failed' });
  });
});

test('returns JSON 404 for unknown API routes', async () => {
  await withApp({}, async (base) => {
    const response = await fetch(`${base}/api/unknown`);
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: 'not_found' });
  });
});

test('rejects non-GET methods with 405', async () => {
  await withApp({}, async (base) => {
    const response = await fetch(`${base}/api/health`, { method: 'POST' });
    assert.equal(response.status, 405);
    assert.equal(response.headers.get('allow'), 'GET, HEAD');
  });
});

test('supports HEAD without a body', async () => {
  await withApp({}, async (base) => {
    const response = await fetch(`${base}/`, { method: 'HEAD' });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-length'), String(Buffer.byteLength('<h1>home</h1>')));
    assert.equal(await response.text(), '');
  });
});

test('answers conditional requests with 304', async () => {
  await withApp({}, async (base) => {
    const first = await fetch(`${base}/public/styles.css`);
    const etag = first.headers.get('etag');
    assert.ok(etag);
    const second = await fetch(`${base}/public/styles.css`, { headers: { 'if-none-match': etag } });
    assert.equal(second.status, 304);
  });
});
