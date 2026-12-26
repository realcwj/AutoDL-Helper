const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { pathToFileURL } = require('node:url');

async function loadServerModules() {
  const root = path.resolve(__dirname, '..');
  const core = await import(pathToFileURL(path.join(root, 'dist/server/core.mjs')).href);
  const { createStorage } = await import(pathToFileURL(path.join(root, 'src/server/storage.js')).href);
  const { createAuthManager } = await import(pathToFileURL(path.join(root, 'src/server/auth.js')).href);
  const { isAllowedAutoDlPath } = await import(pathToFileURL(path.join(root, 'src/server/autodl-session.js')).href);
  const { isAllowedRemoteUrl, createEngineHost } = await import(pathToFileURL(path.join(root, 'src/server/engine-host.js')).href);
  const { createMcpServer } = await import(pathToFileURL(path.join(root, 'src/server/mcp.js')).href);
  const { createRouter } = await import(pathToFileURL(path.join(root, 'src/server/routes.js')).href);
  return { root, core, createStorage, createAuthManager, isAllowedAutoDlPath, isAllowedRemoteUrl, createEngineHost, createMcpServer, createRouter };
}

test('server storage, path/URL allowlists, and admin auth work safely', async () => {
  const { core, createStorage, createAuthManager, isAllowedAutoDlPath, isAllowedRemoteUrl } = await loadServerModules();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'adlh-srv-test-'));
  try {
    const storage = createStorage(dir, core.fresh);
    const mcp = storage.loadMcpConfig();
    assert.equal(mcp.enabled, true);
    assert.equal(mcp.allowMutations, false);
    assert.ok(mcp.token.length >= 32);

    assert.equal(isAllowedAutoDlPath('/api/v1/instance'), true);
    assert.equal(isAllowedAutoDlPath('/api/v1/user/pub_key?uid=123'), true);
    assert.equal(isAllowedAutoDlPath('/api/v1/../admin'), false);
    assert.equal(isAllowedAutoDlPath('https://evil.com/api/v1/instance'), false);
    assert.equal(isAllowedAutoDlPath('//evil.com/api/v1/instance'), false);

    assert.equal(isAllowedRemoteUrl('https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/data/gpu-ranking.json'), true);
    assert.equal(isAllowedRemoteUrl('http://cdn.jsdelivr.net/a'), false);
    assert.equal(isAllowedRemoteUrl('https://169.254.169.254/latest/meta-data'), false);

    const auth = createAuthManager(storage, {});
    assert.equal(auth.needsSetup(), true);
    const tok = auth.setup({ username: 'admin', password: 'StrongPassword1!' });
    assert.ok(tok);
    assert.equal(auth.needsSetup(), false);
    assert.throws(() => auth.setup({ username: 'admin2', password: 'StrongPassword2!' }));
    assert.throws(() => auth.login({ username: 'admin', password: 'wrong', ip: '1.2.3.4' }));
    assert.ok(auth.login({ username: 'admin', password: 'StrongPassword1!', ip: '1.2.3.4' }));
    assert.equal(auth.verifyMcpBearer({ headers: { authorization: `Bearer ${mcp.token}` } }), true);
    assert.equal(auth.verifyMcpBearer({ headers: { authorization: 'Bearer wrong' } }), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('MCP Streamable HTTP enforces Bearer auth, two-switch model, token rotation, and debugMode safety', async () => {
  const { root, core, createStorage, createAuthManager, createEngineHost, createMcpServer, createRouter } = await loadServerModules();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'adlh-mcp-test-'));
  const storage = createStorage(dir, core.fresh);
  const auth = createAuthManager(storage, { AUTH_DISABLED: '1' });
  const engineHost = createEngineHost({ storage, core, repoRoot: root });
  engineHost.sessionMgr.setSession({ token: 'mock-jwt-token', user: { id: 42, nickname: 'tester' } });
  await engineHost.update(s => { s.settings.debugMode = true; });

  const mcpBundle = createMcpServer({ core, storage, auth, engineHost });
  const router = createRouter({
    core, storage, auth, engineHost,
    webDistDir: path.join(root, 'dist/web'),
    mcpHandler: mcpBundle.handleRequest,
    getMcpMeta: mcpBundle.getMeta,
    onMcpConfigChange: mcpBundle.onConfigChange
  });
  const srv = http.createServer((req, res) => { void router(req, res); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const callMcp = (token, body) => fetch(`${base}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body)
  });

  try {
    const initialToken = storage.loadMcpConfig().token;

    // 1. Mandatory Bearer Token even when AUTH_DISABLED=1
    assert.equal((await callMcp('', { jsonrpc: '2.0', id: 1, method: 'ping' })).status, 401);
    assert.equal((await callMcp('bad-token', { jsonrpc: '2.0', id: 1, method: 'ping' })).status, 401);

    // 2. Initialize & read-only tools/list
    const initRes = await callMcp(initialToken, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } });
    assert.equal(initRes.status, 200);
    assert.ok(initRes.headers.get('mcp-session-id'));
    const initJson = await initRes.json();
    assert.equal(initJson.result.serverInfo.name, 'autodl-helper-mcp');

    const listRead = await (await callMcp(initialToken, { jsonrpc: '2.0', id: 2, method: 'tools/list' })).json();
    const readNames = listRead.result.tools.map(t => t.name);
    assert.ok(readNames.includes('autodl_status'));
    assert.ok(readNames.includes('autodl_ranking'));
    assert.ok(!readNames.includes('autodl_release_instance'));
    assert.ok(!readNames.includes('autodl_stop_instance'));

    // 3. Read-only tool works
    const statusRes = await (await callMcp(initialToken, { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'autodl_status', arguments: {} } })).json();
    assert.equal(statusRes.result.isError, false);
    const parsedStatus = JSON.parse(statusRes.result.content[0].text);
    assert.equal(parsedStatus.debugMode, true);
    assert.equal(parsedStatus.mcp.allowMutations, false);

    // 4. Write tool BLOCKED when allowMutations=false
    const blocked = await (await callMcp(initialToken, { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'autodl_stop_instance', arguments: { instanceUuid: 'i-1' } } })).json();
    assert.equal(blocked.result.isError, true);
    assert.match(blocked.result.content[0].text, /disabled/i);

    // 5. Enable allowMutations=true via /api/mcp/config -> write tools appear & debugMode simulates
    await fetch(`${base}/api/mcp/config`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ allowMutations: true })
    });
    const listFull = await (await callMcp(initialToken, { jsonrpc: '2.0', id: 5, method: 'tools/list' })).json();
    assert.ok(listFull.result.tools.some(t => t.name === 'autodl_release_instance'));

    const simStop = await (await callMcp(initialToken, { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'autodl_stop_instance', arguments: { instanceUuid: 'i-1' } } })).json();
    assert.equal(simStop.result.isError, false);
    assert.equal(JSON.parse(simStop.result.content[0].text).simulated, true);

    // 5b. Task queue CRUD tools match core signatures
    const created = await (await callMcp(initialToken, {
      jsonrpc: '2.0', id: 61, method: 'tools/call',
      params: {
        name: 'autodl_create_task',
        arguments: {
          regions: [{ id: 'west-B', name: '西北B区', signs: ['west-B'] }],
          gpus: ['RTX 4090'],
          gpuCount: 2,
          image: { type: 'base', uuid: 'img-1', name: 'PyTorch' }
        }
      }
    })).json();
    assert.equal(created.result.isError, false);
    const createdTask = JSON.parse(created.result.content[0].text).task;
    assert.equal(createdTask.name, 'RTX 4090×2 · 西北B区');
    const started = await (await callMcp(initialToken, { jsonrpc: '2.0', id: 62, method: 'tools/call', params: { name: 'autodl_run_task', arguments: { taskId: createdTask.id, repeatCount: 3 } } })).json();
    assert.equal(started.result.isError, false);
    const paused = await (await callMcp(initialToken, { jsonrpc: '2.0', id: 63, method: 'tools/call', params: { name: 'autodl_pause_task', arguments: { taskId: createdTask.id } } })).json();
    assert.equal(paused.result.isError, false);
    const deleted = await (await callMcp(initialToken, { jsonrpc: '2.0', id: 64, method: 'tools/call', params: { name: 'autodl_delete_task', arguments: { taskId: createdTask.id } } })).json();
    assert.equal(deleted.result.isError, false);

    // 6. Token rotation immediately invalidates old token
    const rotRes = await (await fetch(`${base}/api/mcp/config`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rotateToken: true })
    })).json();
    assert.notEqual(rotRes.token, initialToken);
    assert.equal((await callMcp(initialToken, { jsonrpc: '2.0', id: 7, method: 'ping' })).status, 401);
    assert.equal((await callMcp(rotRes.token, { jsonrpc: '2.0', id: 8, method: 'ping' })).status, 200);

    // 7. Regression tests: autodl_login_qr blocked while logged in & allowMutations=false
    await fetch(`${base}/api/mcp/config`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ allowMutations: false })
    });
    const qrBlocked = await (await callMcp(rotRes.token, { jsonrpc: '2.0', id: 90, method: 'tools/call', params: { name: 'autodl_login_qr', arguments: {} } })).json();
    assert.equal(qrBlocked.result.isError, true);
    assert.match(qrBlocked.result.content[0].text, /Already logged in/i);

    // 8. Regression tests: validation, clone marker, dedup, and restart lastAction
    await fetch(`${base}/api/mcp/config`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ allowMutations: true })
    });
    const badCreate = await (await callMcp(rotRes.token, {
      jsonrpc: '2.0', id: 91, method: 'tools/call',
      params: { name: 'autodl_create_task', arguments: { regions: [], gpus: [], image: {} } }
    })).json();
    assert.equal(badCreate.result.isError, true);

    const start1 = await (await callMcp(rotRes.token, { jsonrpc: '2.0', id: 92, method: 'tools/call', params: { name: 'autodl_start_instance', arguments: { instanceUuid: 'dup-i1', name: 'box' } } })).json();
    const start2 = await (await callMcp(rotRes.token, { jsonrpc: '2.0', id: 93, method: 'tools/call', params: { name: 'autodl_start_instance', arguments: { instanceUuid: 'dup-i1', name: 'box' } } })).json();
    assert.equal(JSON.parse(start1.result.content[0].text).duplicate, false);
    assert.equal(JSON.parse(start2.result.content[0].text).duplicate, true);
    assert.equal(JSON.parse(start2.result.content[0].text).queuedTaskId, JSON.parse(start1.result.content[0].text).queuedTaskId);

    const clone1 = await (await callMcp(rotRes.token, { jsonrpc: '2.0', id: 94, method: 'tools/call', params: { name: 'autodl_clone_instance', arguments: { sourceUuid: 'src-c1' } } })).json();
    const clone2 = await (await callMcp(rotRes.token, { jsonrpc: '2.0', id: 95, method: 'tools/call', params: { name: 'autodl_clone_instance', arguments: { sourceUuid: 'src-c1' } } })).json();
    assert.equal(JSON.parse(clone1.result.content[0].text).duplicate, false);
    assert.equal(JSON.parse(clone2.result.content[0].text).duplicate, true);
    const cloneTask = engineHost.read().tasks.find(t => t.id === JSON.parse(clone1.result.content[0].text).queuedTaskId);
    assert.match(cloneTask.marker, /^ADLH-/);
    assert.equal('autoRemoveOnSuccess' in cloneTask, false);

    // 9. Regression tests: patch merge preserves server intent, blocks cross-origin POST, sets security headers, syncs language
    const intentTaskId = 'intent-keep-1';
    await engineHost.update(s => {
      s.tasks.unshift({ id: intentTaskId, name: 'protected', marker: 'ADLH-KEEP', kind: 'new', account: '42:', status: 'active', intent: { at: Date.now(), marker: 'ADLH-KEEP' } });
    });
    const patchRes = await fetch(`${base}/api/state`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        patch: {
          settings: { intervalSeconds: 12, sound: false, desktop: true, language: 'en', theme: 'dark', debugMode: true, debugMockStock: false, debugMockInstances: false },
          removeTaskIds: [intentTaskId],
          upsertTasks: [{ id: intentTaskId, name: 'protected-edited', kind: 'new', account: '42:', status: 'idle' }]
        }
      })
    });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(patchRes.headers.get('x-frame-options'), 'DENY');
    assert.equal(patchRes.headers.get('referrer-policy'), 'no-referrer');
    const keptTask = engineHost.read().tasks.find(t => t.id === intentTaskId);
    assert.ok(keptTask && keptTask.intent && keptTask.intent.marker === 'ADLH-KEEP');
    assert.equal(core.tr('tabTasks'), 'My tasks');

    const csrfRes = await fetch(`${base}/api/state`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
      body: JSON.stringify({ patch: { clearLogs: true } })
    });
    assert.equal(csrfRes.status, 403);

    // 10. Master disable returns 503
    await fetch(`${base}/api/mcp/config`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: false })
    });
    assert.equal((await callMcp(rotRes.token, { jsonrpc: '2.0', id: 9, method: 'ping' })).status, 503);
  } finally {
    await engineHost.stop();
    srv.closeAllConnections?.();
    srv.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
