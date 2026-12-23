import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { probe, serviceUrls } from '../probe.mjs';

async function withServer(handler, run) {
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    return await run(base);
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
}

test('serviceUrls joins the machine path and the service id', () => {
  const urls = serviceUrls({ address: '192.168.100.10', path: 'wsl/debian' }, { id: 'cognee' });
  assert.equal(urls.root, 'http://192.168.100.10/wsl/debian/cognee/');
  assert.equal(urls.mcp, 'http://192.168.100.10/wsl/debian/cognee/mcp');
});

test('serviceUrls keeps host-only machines at the root', () => {
  const urls = serviceUrls({ address: '10.0.0.5', path: '' }, { id: 'git' });
  assert.equal(urls.mcp, 'http://10.0.0.5/git/mcp');
});

test('probe treats any sub-500 HTTP answer as up', async () => {
  for (const statusCode of [200, 400, 401, 406]) {
    await withServer((req, res) => {
      res.writeHead(statusCode, { 'Content-Type': 'text/plain' });
      res.end('answer');
    }, async (base) => {
      const result = await probe(`${base}/mcp`);
      assert.equal(result.state, 'up');
      assert.equal(result.httpStatus, statusCode);
      assert.ok(result.latencyMs >= 0);
    });
  }
});

test('probe marks 5xx as down', async () => {
  await withServer((req, res) => {
    res.writeHead(503);
    res.end('unavailable');
  }, async (base) => {
    const result = await probe(`${base}/mcp`);
    assert.equal(result.state, 'down');
    assert.equal(result.httpStatus, 503);
  });
});

test('probe marks a refused connection as down', async () => {
  const server = http.createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));

  const result = await probe(`http://127.0.0.1:${port}/mcp`, { timeoutMs: 1000 });
  assert.equal(result.state, 'down');
  assert.equal(result.error, 'ECONNREFUSED');
});

test('probe times out on a silent server', async () => {
  await withServer(() => {
    // never answer
  }, async (base) => {
    const result = await probe(`${base}/mcp`, { timeoutMs: 150 });
    assert.equal(result.state, 'down');
    assert.equal(result.error, 'timeout');
  });
});
