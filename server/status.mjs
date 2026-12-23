import { probe, serviceUrls } from './probe.mjs';

/**
 * Status service: probes every MCP-enabled service of the configured
 * machines, caches the result for cacheTtlMs and de-duplicates concurrent
 * checks. Pure in-process state; no timers, so it is easy to test.
 */
export function createStatusService(config, { probeImpl = probe, now = () => Date.now() } = {}) {
  /** @type {Array<{id: string, machine: string, service: string, url: string}>} */
  const targets = [];
  for (const machine of config.machines) {
    for (const service of machine.services) {
      if (!service.mcp) continue;
      targets.push({
        id: `${machine.id}/${service.id}`,
        machine: machine.id,
        service: service.id,
        url: serviceUrls(machine, service).mcp,
      });
    }
  }

  let cached = null;
  let cachedAt = 0;
  let pending = null;

  async function collect() {
    const checkedAt = new Date(now()).toISOString();
    const services = await Promise.all(
      targets.map(async (target) => ({
        id: target.id,
        machine: target.machine,
        service: target.service,
        url: target.url,
        checkedAt,
        ...(await probeImpl(target.url, { timeoutMs: config.probeTimeoutMs })),
      })),
    );
    const summary = { up: 0, down: 0 };
    for (const service of services) {
      if (service.state === 'up') summary.up += 1;
      else summary.down += 1;
    }
    return { checkedAt, ttlMs: config.cacheTtlMs, summary, services };
  }

  return {
    targets,
    async get({ refresh = false } = {}) {
      if (!refresh && cached && now() - cachedAt < config.cacheTtlMs) {
        return { ...cached, cached: true };
      }
      if (!pending) {
        pending = collect()
          .then((result) => {
            cached = result;
            cachedAt = now();
            return result;
          })
          .finally(() => {
            pending = null;
          });
      }
      return { ...(await pending), cached: false };
    },
  };
}
