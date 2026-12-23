#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.mjs';
import { loadConfig } from './config.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const configPath = process.env.MCPKIT_PORTAL_CONFIG ?? path.join(root, 'server.config.json');
const config = loadConfig(configPath);

if (process.env.PORT) config.port = Number(process.env.PORT);
if (process.env.HOST) config.host = process.env.HOST;
if (process.env.MCPKIT_PORTAL_BASE !== undefined) config.basePath = process.env.MCPKIT_PORTAL_BASE;

const app = createApp({ root, config });

app.listen(config.port, config.host, () => {
  const { address, port } = app.address();
  console.log(`[portal] listening on http://${address}:${port}/ (root: ${root})`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    console.log(`[portal] ${signal} received, shutting down`);
    app.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 5000).unref();
  });
}
