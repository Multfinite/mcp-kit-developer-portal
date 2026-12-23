import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createApp } from '../app.mjs';

const TEMPLATE = (page) => `<!doctype html>
<html lang="ru">
  <head>
    <meta charset="utf-8" />
    <title>${page}</title>
    <meta name="description" content="template ${page}" />
    <link rel="stylesheet" href="styles.css" />
    <script src="app.js"></script>
  </head>
  <body data-page="${page}">
    <main><h1>${page}</h1></main>
  </body>
</html>
`;

function makeRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mcp-portal-'));
  fs.mkdirSync(path.join(root, 'public'));
  for (const page of ['home', 'machine', 'service', 'status', 'signin', 'authError', 'oidc', 'notFound']) {
    const file = { home: 'index', signin: 'auth-signin', authError: 'auth-error', notFound: 'error-404' }[page] ?? page;
    fs.writeFileSync(path.join(root, 'public', `${file}.html`), TEMPLATE(page));
  }
  fs.writeFileSync(path.join(root, 'public', 'styles.css'), 'body{}');
  fs.writeFileSync(path.join(root, 'public', 'app.js'), '/* app */');
  fs.writeFileSync(
    path.join(root, 'public', 'docs.html'),
    TEMPLATE('docs').replace('<main><h1>docs</h1></main>', '<main><!-- docs-content --></main>'),
  );
  fs.mkdirSync(path.join(root, 'docs'));
  fs.writeFileSync(path.join(root, 'docs', 'index.md'), '# Docs\n\n- [Install](install/)\n');
  fs.writeFileSync(path.join(root, 'docs', 'install.md'), '# Install\n\nRun `npm start`.\n');
  fs.writeFileSync(path.join(root, 'secret.txt'), 'nope');
  fs.mkdirSync(path.join(root, '.git'));
  fs.writeFileSync(path.join(root, '.git', 'config'), 'nope');
  return root;
}

const silentLogger = { info() {}, error() {} };

function baseConfig(overrides = {}) {
  return {
    machines: [
      {
        id: 'host',
        address: '127.0.0.1:9',
        path: 'host',
        icon: 'windows',
        platform: 'Windows · хост',
        desc: 'Хост.',
        services: [{ id: 'git', mcp: true }, { id: 'opencode', mcp: false }],
      },
    ],
    ...overrides,
  };
}

async function withApp({ statusService, config = baseConfig(), root: customRoot } = {}, run) {
  const root = customRoot ?? makeRoot();
  const app = createApp({ root, config, logger: silentLogger, statusService });
  await new Promise((resolve) => app.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${app.address().port}`;
  try {
    return await run(base, root);
  } finally {
    app.closeIdleConnections?.();
    await new Promise((resolve) => app.close(resolve));
    if (!customRoot) fs.rmSync(root, { recursive: true, force: true });
  }
}

test('generates the home page', async () => {
  await withApp({}, async (base) => {
    const response = await fetch(`${base}/`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /text\/html/);
    const html = await response.text();
    assert.match(html, /data-page="home"/);
    assert.match(html, /data-root="\/"/);
    assert.match(html, /__MCPKIT_BOOTSTRAP__/);
    assert.match(html, /href="\/styles.css"/);
    assert.match(html, /src="\/app.js"/);
  });
});

test('generates machine, service and nested pages from the config', async () => {
  await withApp({}, async (base) => {
    const machine = await fetch(`${base}/host/`);
    assert.equal(machine.status, 200);
    assert.match(await machine.text(), /data-machine="host"/);

    const service = await fetch(`${base}/host/git/`);
    assert.equal(service.status, 200);
    assert.match(await service.text(), /data-service="git"/);

    const child = await fetch(`${base}/host/opencode/ensamble/`);
    assert.equal(child.status, 200);
    const html = await child.text();
    assert.match(html, /data-service="opencode"/);
    assert.match(html, /data-child="ensamble"/);
  });
});

test('returns the 404 template for unknown routes', async () => {
  await withApp({}, async (base) => {
    for (const url of ['/nope/', '/host/nope/', '/host/git/extra/deep/']) {
      const response = await fetch(`${base}${url}`);
      assert.equal(response.status, 404, url);
      assert.match(await response.text(), /data-page="notFound"/, url);
    }
  });
});

test('renders the auth and status routes', async () => {
  const statusService = {
    async get() {
      return { services: [{ id: 'host/git', state: 'down' }] };
    },
  };
  await withApp({ statusService }, async (base) => {
    for (const [url, page] of [['/oauth2/sign_in', 'signin'], ['/oauth2/error', 'authError'], ['/oidc/', 'oidc']]) {
      const response = await fetch(`${base}${url}`);
      assert.equal(response.status, 200, url);
      assert.match(await response.text(), new RegExp(`data-page="${page}"`), url);
    }
    const status = await fetch(`${base}/status/`);
    assert.equal(status.status, 200);
    const html = await status.text();
    assert.match(html, /data-page="status"/);
    assert.match(html, /"host\/git":"down"/);
  });
});

test('honors a deployment base path', async () => {
  await withApp({ config: baseConfig({ basePath: '/portal' }) }, async (base) => {
    const html = await (await fetch(`${base}/host/git/`)).text();
    assert.match(html, /data-root="\/portal\/"/);
    assert.match(html, /href="\/portal\/styles.css"/);
    assert.match(html, /src="\/portal\/app.js"/);
  });
});

test('generates documentation pages from docs/*.md', async () => {
  await withApp({}, async (base) => {
    const index = await fetch(`${base}/docs/`);
    assert.equal(index.status, 200);
    const indexHtml = await index.text();
    assert.match(indexHtml, /<h1>Docs<\/h1>/);
    assert.match(indexHtml, /href="\/docs\/install\/"/);

    const page = await fetch(`${base}/docs/install/`);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /<h1>Install<\/h1>/);
    assert.match(html, /<code>npm start<\/code>/);
    assert.match(html, /aria-current="page"/);

    const missing = await fetch(`${base}/docs/nope/`);
    assert.equal(missing.status, 404);
  });
});

test('redirects /docs to /docs/', async () => {
  await withApp({}, async (base) => {
    const response = await fetch(`${base}/docs`, { redirect: 'manual' });
    assert.equal(response.status, 302);
    assert.equal(response.headers.get('location'), '/docs/');
  });
});

test('serves the assets and the static gallery', async () => {
  await withApp({}, async (base) => {
    const css = await fetch(`${base}/public/styles.css`);
    assert.equal(css.status, 200);
    assert.match(css.headers.get('content-type'), /text\/css/);
    assert.equal(await css.text(), 'body{}');

    const mapped = await fetch(`${base}/styles.css`);
    assert.equal(mapped.status, 200);
    assert.equal(await mapped.text(), 'body{}');

    const galleryPage = await fetch(`${base}/public/machine.html?m=host`);
    assert.equal(galleryPage.status, 200);
  });
});

test('does not serve files outside public/', async () => {
  await withApp({}, async (base) => {
    for (const url of ['/secret.txt', '/package.json', '/.git/config', '/public/../secret.txt', '/public/%2e%2e/secret.txt']) {
      const response = await fetch(`${base}${url}`);
      assert.equal(response.status, 404, url);
    }
  });
});

test('returns JSON health and catalog information', async () => {
  await withApp({}, async (base) => {
    const health = await fetch(`${base}/portal/api/health`);
    assert.equal(health.status, 200);
    assert.equal(health.headers.get('cache-control'), 'no-store');
    const healthBody = await health.json();
    assert.equal(healthBody.status, 'ok');
    assert.ok(!Number.isNaN(Date.parse(healthBody.now)));

    const catalog = await (await fetch(`${base}/portal/api/catalog`)).json();
    assert.equal(catalog.machines[0].id, 'host');
    assert.equal(catalog.machines[0].services[0].id, 'git');
  });
});

test('serves status from the injected status service', async () => {
  const statusService = {
    async get({ refresh } = {}) {
      return { cached: false, refreshRequested: refresh === true, services: [{ id: 'host/git', state: 'up' }] };
    },
  };
  await withApp({ statusService }, async (base) => {
    const response = await fetch(`${base}/portal/api/status?refresh=1`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.refreshRequested, true);
    assert.equal(body.services[0].id, 'host/git');
  });
});

test('maps status service failures to 502', async () => {
  const statusService = { async get() { throw new Error('boom'); } };
  await withApp({ statusService }, async (base) => {
    const response = await fetch(`${base}/portal/api/status`);
    assert.equal(response.status, 502);
    assert.deepEqual(await response.json(), { error: 'probe_failed' });
  });
});

test('returns JSON 404 for unknown API routes', async () => {
  await withApp({}, async (base) => {
    const response = await fetch(`${base}/portal/api/unknown`);
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: 'not_found' });
  });
});

test('rejects non-GET methods with 405', async () => {
  await withApp({}, async (base) => {
    const response = await fetch(`${base}/portal/api/health`, { method: 'POST' });
    assert.equal(response.status, 405);
    assert.equal(response.headers.get('allow'), 'GET, HEAD');
  });
});

test('supports HEAD without a body', async () => {
  await withApp({}, async (base) => {
    const response = await fetch(`${base}/`, { method: 'HEAD' });
    assert.equal(response.status, 200);
    assert.ok(Number(response.headers.get('content-length')) > 0);
    assert.equal(await response.text(), '');
  });
});

test('answers conditional requests with 304', async () => {
  await withApp({}, async (base) => {
    const first = await fetch(`${base}/styles.css`);
    const etag = first.headers.get('etag');
    assert.ok(etag);
    const second = await fetch(`${base}/styles.css`, { headers: { 'if-none-match': etag } });
    assert.equal(second.status, 304);
  });
});

