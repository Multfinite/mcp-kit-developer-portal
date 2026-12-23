import assert from 'node:assert/strict';
import test from 'node:test';
import { createStatusService } from '../status.mjs';

function config(overrides = {}) {
  return {
    probeTimeoutMs: 1000,
    cacheTtlMs: 1000,
    machines: [
      {
        id: 'host',
        address: '127.0.0.1',
        path: 'host',
        services: [
          { id: 'git', mcp: true },
          { id: 'ui', mcp: false },
        ],
      },
    ],
    ...overrides,
  };
}

test('creates one target per MCP-enabled service', () => {
  const service = createStatusService(config());
  assert.deepEqual(service.targets, [
    { id: 'host/git', machine: 'host', service: 'git', url: 'http://127.0.0.1/host/git/mcp' },
  ]);
});

test('summarizes probe results', async () => {
  const service = createStatusService(config(), {
    probeImpl: async () => ({ state: 'up', httpStatus: 200, latencyMs: 3 }),
  });
  const result = await service.get();
  assert.equal(result.cached, false);
  assert.deepEqual(result.summary, { up: 1, down: 0 });
  assert.equal(result.services[0].id, 'host/git');
  assert.equal(result.services[0].checkedAt, result.checkedAt);
});

test('counts failures as down', async () => {
  const service = createStatusService(config(), {
    probeImpl: async () => ({ state: 'down', error: 'timeout', latencyMs: 1000 }),
  });
  const result = await service.get();
  assert.deepEqual(result.summary, { up: 0, down: 1 });
});

test('caches results until the ttl expires and honors refresh', async () => {
  let calls = 0;
  let clock = 0;
  const service = createStatusService(config(), {
    now: () => clock,
    probeImpl: async () => {
      calls += 1;
      return { state: 'up', httpStatus: 200, latencyMs: 1 };
    },
  });

  const first = await service.get();
  assert.equal(first.cached, false);
  assert.equal(calls, 1);

  const second = await service.get();
  assert.equal(second.cached, true);
  assert.equal(calls, 1);

  clock += 999;
  await service.get();
  assert.equal(calls, 1);

  clock += 1;
  const third = await service.get();
  assert.equal(third.cached, false);
  assert.equal(calls, 2);

  const forced = await service.get({ refresh: true });
  assert.equal(forced.cached, false);
  assert.equal(calls, 3);
});

test('de-duplicates concurrent checks', async () => {
  let calls = 0;
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const service = createStatusService(config(), {
    probeImpl: async () => {
      calls += 1;
      await gate;
      return { state: 'up', httpStatus: 200, latencyMs: 1 };
    },
  });

  const pending = Promise.all([service.get(), service.get()]);
  release();
  const [a, b] = await pending;
  assert.equal(calls, 1);
  assert.equal(a.services.length, 1);
  assert.equal(b.services.length, 1);
});
