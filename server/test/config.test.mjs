import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeConfig } from '../config.mjs';

function base(overrides = {}) {
  return {
    machines: [
      {
        id: 'host',
        address: '192.168.100.1',
        path: 'host',
        services: ['git', { id: 'opencode', mcp: false }],
      },
    ],
    ...overrides,
  };
}

test('fills defaults and normalizes services', () => {
  const config = normalizeConfig(base());
  assert.equal(config.host, '127.0.0.1');
  assert.equal(config.port, 8130);
  assert.equal(config.probeTimeoutMs, 4000);
  assert.equal(config.cacheTtlMs, 15000);
  assert.deepEqual(config.machines[0].services, [
    { id: 'git', mcp: true },
    { id: 'opencode', mcp: false },
  ]);
});

test('defaults machine path to its id and trims slashes', () => {
  const config = normalizeConfig(base({
    machines: [{ id: 'lab', address: '10.0.0.5', services: ['git'] }],
  }));
  assert.equal(config.machines[0].path, 'lab');

  const trimmed = normalizeConfig(base({
    machines: [{ id: 'lab', address: '10.0.0.5', path: '/lab/vm/', services: ['git'] }],
  }));
  assert.equal(trimmed.machines[0].path, 'lab/vm');
});

test('accepts host:port addresses', () => {
  const config = normalizeConfig(base({
    machines: [{ id: 'lab', address: 'example.local:12080', services: ['git'] }],
  }));
  assert.equal(config.machines[0].address, 'example.local:12080');
});

test('rejects an invalid port', () => {
  assert.throws(() => normalizeConfig(base({ port: 70000 })), /port/);
  assert.throws(() => normalizeConfig(base({ port: '8130' })), /port/);
});

test('rejects a bad host', () => {
  assert.throws(() => normalizeConfig(base({ host: '' })), /host/);
});

test('rejects bad timeouts', () => {
  assert.throws(() => normalizeConfig(base({ probeTimeoutMs: 10 })), /probeTimeoutMs/);
  assert.throws(() => normalizeConfig(base({ cacheTtlMs: -1 })), /cacheTtlMs/);
});

test('rejects an empty machine list', () => {
  assert.throws(() => normalizeConfig({ machines: [] }), /machines/);
});

test('rejects an address with a scheme or path', () => {
  assert.throws(() => normalizeConfig(base({ machines: [{ id: 'lab', address: 'http://10.0.0.5', services: ['git'] }] })), /address/);
  assert.throws(() => normalizeConfig(base({ machines: [{ id: 'lab', address: '10.0.0.5/x', services: ['git'] }] })), /address/);
});

test('rejects duplicate machine and service ids', () => {
  assert.throws(
    () => normalizeConfig(base({
      machines: [
        { id: 'lab', address: '10.0.0.5', services: ['git'] },
        { id: 'lab', address: '10.0.0.6', services: ['git'] },
      ],
    })),
    /duplicate machine id/,
  );
  assert.throws(
    () => normalizeConfig(base({ machines: [{ id: 'lab', address: '10.0.0.5', services: ['git', 'git'] }] })),
    /duplicate service id/,
  );
});

test('accepts external urls and root-relative paths for services', () => {
  const external = normalizeConfig(base({
    machines: [{ id: 'lab', address: '10.0.0.5', services: [{ id: 'ui', url: 'https://example.com/ui/' }] }],
  }));
  assert.equal(external.machines[0].services[0].url, 'https://example.com/ui/');

  const relative = normalizeConfig(base({
    machines: [{ id: 'lab', address: '10.0.0.5', services: [{ id: 'ui', url: '/opencode/' }] }],
  }));
  assert.equal(relative.machines[0].services[0].url, '/opencode/');

  assert.throws(
    () => normalizeConfig(base({ machines: [{ id: 'lab', address: '10.0.0.5', services: [{ id: 'ui', url: 'javascript:alert(1)' }] }] })),
    /url/,
  );
});

test('rejects malformed services', () => {
  assert.throws(() => normalizeConfig(base({ machines: [{ id: 'lab', address: '10.0.0.5', services: [42] }] })), /services/);
  assert.throws(() => normalizeConfig(base({ machines: [{ id: 'lab', address: '10.0.0.5', services: ['Git'] }] })), /slug/);
  assert.throws(() => normalizeConfig(base({ machines: [{ id: 'Lab', address: '10.0.0.5', services: ['git'] }] })), /slug/);
});
