/**
 * Liveness probes for MCP endpoints.
 *
 * A probe is deliberately cheap and side-effect free: one GET with a short
 * timeout. Any HTTP answer below 500 proves the server is reachable (401, 403,
 * 406 and 400 are normal for an MCP endpoint without a session), so it counts
 * as "up". Network errors, timeouts and 5xx count as "down".
 */

/**
 * Build the human root and MCP endpoint URLs for a machine/service pair.
 * @param {{address: string, path: string}} machine
 * @param {{id: string}} service
 */
export function serviceUrls(machine, service) {
  const segments = [machine.path, service.id].filter(Boolean).join('/');
  const root = `http://${machine.address}/${segments}`;
  return { root: `${root}/`, mcp: `${root}/mcp` };
}

function errorReason(error) {
  let current = error;
  for (let depth = 0; current && depth < 5; depth += 1) {
    if (current.name === 'TimeoutError') return 'timeout';
    if (typeof current.code === 'string' && current.code) return current.code;
    current = current.cause;
  }
  return error?.name ?? 'error';
}

/**
 * Probe one URL.
 * @returns {Promise<{state: 'up'|'down', httpStatus?: number, error?: string, latencyMs: number}>}
 */
export async function probe(url, { timeoutMs = 4000, fetchImpl = globalThis.fetch, method = 'GET' } = {}) {
  if (typeof fetchImpl !== 'function') throw new TypeError('fetch is not available in this runtime');
  const started = performance.now();
  try {
    const response = await fetchImpl(url, {
      method,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        accept: 'application/json, text/event-stream',
        'user-agent': 'mcp-kit-portal/0.1',
      },
    });
    // Drain the body so the socket is released.
    await response.arrayBuffer().catch(() => {});
    return {
      state: response.status >= 500 ? 'down' : 'up',
      httpStatus: response.status,
      latencyMs: Math.round(performance.now() - started),
    };
  } catch (error) {
    return { state: 'down', error: errorReason(error), latencyMs: Math.round(performance.now() - started) };
  }
}
