import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as core from '../../dist/server/core.mjs';
import { createStorage } from './storage.js';
import { createAuthManager } from './auth.js';
import { createEngineHost } from './engine-host.js';
import { createRouter } from './routes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number(process.env.PORT) || 11451;
const DATA_DIR = process.env.DATA_DIR || '/data';
const WEB_DIST_DIR = path.join(REPO_ROOT, 'dist/web');

async function main() {
  const storage = createStorage(DATA_DIR, core.fresh);
  const auth = createAuthManager(storage, process.env);
  storage.loadMcpConfig(); // Ensure MCP token exists on boot

  const engineHost = createEngineHost({ storage, core, repoRoot: REPO_ROOT });

  // Phase 3 attaches real MCP Streamable HTTP handler via src/server/mcp.js
  let mcpBundle = null;
  try {
    const mod = await import('./mcp.js');
    if (typeof mod.createMcpServer === 'function') {
      mcpBundle = mod.createMcpServer({ core, storage, auth, engineHost });
    }
  } catch (err) {
    if (err?.code !== 'ERR_MODULE_NOT_FOUND') throw err;
  }

  const router = createRouter({
    core,
    storage,
    auth,
    engineHost,
    webDistDir: WEB_DIST_DIR,
    mcpHandler: mcpBundle?.handleRequest || null,
    getMcpMeta: mcpBundle?.getMeta || null,
    onMcpConfigChange: mcpBundle?.onConfigChange || null
  });

  const server = http.createServer((req, res) => {
    void router(req, res);
  });

  server.listen(PORT, HOST, () => {
    console.log(`[autodl-helper] version=${core.SCRIPT_VERSION} channel=${core.CHANNEL}`);
    console.log(`[autodl-helper] Web UI listening on http://${HOST}:${PORT}/ (dataDir=${storage.dataDir})`);
    if (auth.authDisabled) {
      console.warn('[autodl-helper] WARNING: AUTH_DISABLED=1 — Web UI admin authentication is disabled!');
    } else if (auth.needsSetup()) {
      console.log('[autodl-helper] Admin account not configured yet; open the Web UI to complete first-time setup.');
    }
    console.log(`[autodl-helper] MCP endpoint: http://${HOST}:${PORT}/mcp (mandatory Bearer token stored in ${storage.files.mcp})`);
    engineHost.start();
  });

  const shutdown = async () => {
    console.log('[autodl-helper] Shutting down...');
    await engineHost.stop();
    server.closeAllConnections?.();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on('SIGINT', () => { void shutdown(); });
  process.on('SIGTERM', () => { void shutdown(); });
}

main().catch(err => {
  console.error('[autodl-helper] Fatal:', err);
  process.exit(1);
});
