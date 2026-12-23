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
    const reason = error?.name === 'TimeoutError' ? 'timeout' : String(error?.cause?.code ?? error?.code ?? error?.name ?? 'error');
    return { state: 'down', error: reason, latencyMs: Math.round(performance.now() - started) };
  }
}
