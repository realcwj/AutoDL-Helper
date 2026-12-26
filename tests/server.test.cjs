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

test('MCP matches Web UI parity for instance KPI/guards, change_image+init, task edit, images, settings, config, logs, and prompts', async () => {
  const { root, core, createStorage, createAuthManager, createEngineHost, createMcpServer, createRouter } = await loadServerModules();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'adlh-mcp-parity-'));
  const storage = createStorage(dir, core.fresh);
  const auth = createAuthManager(storage, { AUTH_DISABLED: '1' });
  const engineHost = createEngineHost({ storage, core, repoRoot: root });
  engineHost.sessionMgr.setSession({ token: 'mock-jwt-token', user: { id: 99, nickname: 'parity' } });
  storage.saveMcpConfig({ enabled: true, allowMutations: true, token: storage.loadMcpConfig().token });

  const calls = [];
  const fakeInstances = [
    {
      uuid: 'inst-run', name: 'trainer-run', machine_id: 'm-1', region_sign: 'west-B', region_name: '西北B区',
      status: 'running', start_mode: 'gpu', charge_type: 'payg', snapshot_gpu_alias_name: 'RTX 4090',
      req_gpu_amount: 1, payg_price: 2180, cpu_limit: 16, mem_limit_in_byte: 64 * core.GiB,
      expand_data_disk_size: 20 * core.GiB, proxy_host: 'connect.westb.seetacloud.com', ssh_port: 31234,
      root_password: 'SECRET_PASSWORD', jupyter_token: 'SECRET_JUPYTER_TOKEN',
      has_auto_panel: true, service_6006_domain: 'u99.westb.gpuhub.com:8443',
      timed_shutdown_at: { Valid: true, Time: '2026-12-31 23:00:00' }
    },
    {
      uuid: 'inst-stop', name: 'trainer-stop', machine_id: 'm-2', region_sign: 'west-B', region_name: '西北B区',
      status: 'shutdown', start_mode: 'gpu', charge_type: 'payg', snapshot_gpu_alias_name: 'RTX 4090',
      req_gpu_amount: 2, payg_price: 4360, cpu_limit: 32, mem_limit_in_byte: 128 * core.GiB,
      expand_data_disk_size: 50 * core.GiB, timed_shutdown_at: { Valid: false, Time: '' }
    }
  ];
  const api = engineHost.sessionMgr.api;
  api.instances = async () => fakeInstances;
  api.regions = async () => [{ data_center: 'west', region_name: '西北B区', region_sign: 'west-B', visible: 'all', used_for: 'all' }];
  api.machineTags = async () => [{ name: '高速硬盘' }];
  api.regionGpuTypes = async () => [{ 'RTX 4090': 1 }];
  api.call = async pathStr => {
    if (pathStr === '/api/v1/machine/gpu_type') return [{ gpu_name: 'RTX 4090', chip_corp: 'nvidia', cpu_arch: 'x86' }];
    if (pathStr === '/api/v1/image/all') return [{ label_name: 'PyTorch', children: [{ label_name: { uuid: 'img-base-1', v: '12.1', chip_corp: 'nvidia', cpu_arch: 'x86' } }] }];
    return [];
  };
  api.snapshot = async () => ({
    machine_info_snapshot: { gpu_name: 'RTX 4090', max_instance_disk_size: 50 * core.GiB },
    expand_data_disk_size: 20 * core.GiB,
    image: { image_type: 'public', image_name: 'img-base-1', chip_corp: 'nvidia', cpu_arch: 'x86', cuda_version: '12.1' }
  });
  api.marketMachines = async () => ([{
    machine_id: 'm-1', region_sign: 'west-B', gpu_name: 'RTX 4090', gpu_idle_num: 2,
    cpu_per_gpu: 16, mem_per_gpu: 64 * core.GiB, max_data_disk_expand_size: 200 * core.GiB,
    driver_version: '535.129.03', highest_cuda_version: '12.4', on_line: 1,
    max_instance_num: 4, binding_instance_num: 1, health_status: 0, heart_status: 0,
    chip_corp: 'nvidia', cpu_arch: 'x86', payg: true, payg_price: 2180, origin_price: 2180
  }]);
  api.quote = async () => ({ gpuHourlyMilli: 2180, diskDailyMilli: 500 });
  api.popularCgImages = async () => ({ list: [{ uuid: 'cg-img-1', image_id: 11, name: 'vLLM', version_info: [{ id: 1, chip_corp: 'nvidia', cpu_arch: 'x86', version: '0.6' }] }] });
  api.searchCgApps = async () => ({ list: [{ uuid: 'cg-app-1', id: 22, name: 'ComfyUI', version_info: [{ id: 9, chip_corp: 'nvidia', cpu_arch: 'x86', image_version: '1.0' }] }] });
  api.checkPrivateImageName = async nm => ({ existed: nm === 'dup-img' });
  api.saveInstanceImage = async (uuid, nm) => { calls.push(['saveImage', uuid, nm]); return {}; };
  api.changeInstanceImage = async payload => { calls.push(['changeImage', payload]); return { ok: true }; };
  api.init = async uuid => { calls.push(['init', uuid]); return { ok: true }; };
  api.previewDataDiskChange = async body => { calls.push(['previewDisk', body]); return { data_disk_deal_daily_price: 1500 }; };
  api.changeDataDisk = async body => { calls.push(['resizeDisk', body]); return { ok: true }; };
  api.changeInstanceConfig = async body => { calls.push(['changeConfig', body]); return { ok: true }; };
  api.setInstanceSshPwd = async (uuid, pwd) => { calls.push(['sshPwd', uuid, pwd]); return { ok: true }; };
  api.setTimedShutdown = async (uuid, at) => { calls.push(['timedShutdown', uuid, at]); return { ok: true }; };
  api.checkChangeToPayg = async uuid => { calls.push(['checkPayg', uuid]); return {}; };
  api.previewChangeToPayg = async () => ({ refund_list: [{ refund_asset: 12000 }], total_pay_by_voucher: 3000 });
  api.listFileTransferTargets = async () => ([{ uuid: 'inst-run', name: 'trainer-run' }, { uuid: 'inst-stop', name: 'trainer-stop' }]);
  api.startFileTransfer = async body => { calls.push(['copyStart', body]); return { ok: true }; };
  api.cancelFileTransfer = async (src, dst) => { calls.push(['copyCancel', src, dst]); return { ok: true }; };
  api.listSshKeys = async () => ({ list: [{ id: 1 }] });
  api.addSshKey = async (k, note) => { calls.push(['addKey', note]); return { ok: true }; };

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
  const tok = storage.loadMcpConfig().token;
  let seq = 0;
  const rpc = async (method, params = {}) => (await (await fetch(`${base}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++seq, method, params })
  })).json());
  const callTool = async (name, argumentsObj = {}) => {
    const res = await rpc('tools/call', { name, arguments: argumentsObj });
    assert.ok(res.result, `missing result for ${name}: ${JSON.stringify(res)}`);
    return { isError: res.result.isError, text: res.result.content[0].text, data: res.result.isError ? null : JSON.parse(res.result.content[0].text) };
  };

  try {
    const meta = mcpBundle.getMeta();
    assert.equal(meta.readTools.length, 26);
    assert.equal(meta.writeTools.length, 30);
    assert.equal(meta.readToolSpecs.length, 26);
    assert.equal(meta.writeToolSpecs.length, 30);
    assert.match(meta.instructions, /autodl_task_wizard/);
    assert.match(meta.instructions, /autodl_wait_for_task/);
    assert.match(meta.instructions, /autodl_get_instance_access/);
    assert.match(meta.instructions, /Do NOT proactively generate or upload an SSH public key/i);
    assert.equal(meta.prompts.length, 4);
    assert.equal(meta.promptSpecs.length, 4);
    assert.ok(meta.promptSpecs[0].samplePrompt.length > 20);
    const cfgApi = await (await fetch(`${base}/api/mcp/config`)).json();
    assert.equal(cfgApi.readToolSpecs.length, 26);
    assert.equal(cfgApi.writeToolSpecs.length, 30);
    assert.equal(cfgApi.promptSpecs.length, 4);
    assert.match(cfgApi.instructions, /autodl_status/);

    // Initialize instructions + prompts + no legacy payload property on typed tools
    const init = await rpc('initialize', { protocolVersion: '2025-03-26' });
    assert.match(init.result.instructions, /autodl_status/);
    assert.ok(init.result.capabilities.prompts);
    const tList = await rpc('tools/list');
    const byName = new Map(tList.result.tools.map(t => [t.name, t]));
    for (const nm of ['autodl_change_image', 'autodl_resize_disk', 'autodl_change_config']) {
      assert.equal('payload' in (byName.get(nm)?.inputSchema?.properties || {}), false, `${nm} should not expose legacy payload`);
    }
    const relTool = byName.get('autodl_release_instance');
    assert.ok(relTool.inputSchema.required.includes('confirmUuid'));

    // Status reconciling count + ranking limit/truncation
    await engineHost.update(s => { s.tasks.push({ id: 'rec-1', name: 'rec', kind: 'new', account: '99:', status: 'active', intent: { at: Date.now() } }); });
    const stCheck = (await callTool('autodl_status')).data;
    assert.equal(stCheck.tasks.reconciling, 1);
    await engineHost.update(s => { s.tasks = s.tasks.filter(t => t.id !== 'rec-1'); });

    const origGetRanking = engineHost.getRanking;
    engineHost.getRanking = async () => ({ items: Array.from({ length: 20 }, (_, i) => ({ model: `GPU-${i}` })), total: 20 });
    try {
      const rDefault = (await callTool('autodl_ranking', {})).data;
      assert.equal(rDefault.returned, 15);
      assert.equal(rDefault.truncated, true);
      assert.equal(rDefault.items.length, 15);
      const rLimit = (await callTool('autodl_ranking', { limit: 3 })).data;
      assert.equal(rLimit.returned, 3);
      assert.equal(rLimit.truncated, true);
      assert.equal(rLimit.items.length, 3);
    } finally {
      engineHost.getRanking = origGetRanking;
    }

    // login_qr waitSeconds polls until ticket arrives
    const origSess = engineHost.sessionMgr.getSession();
    const origPoll = api.wxLoginPoll;
    const origPassport = api.wxPassport;
    let pollN = 0;
    api.wxLoginPoll = async () => (++pollN >= 2 ? { ticket: 'tk-1', user: { id: 99, nickname: 'parity' } } : {});
    api.wxPassport = async () => ({ token: 'mock-jwt-token' });
    engineHost.sessionMgr.setSession({ token: '', user: null });
    try {
      const qrRes = (await callTool('autodl_login_qr', { uuid: 'wx-1', waitSeconds: 5 })).data;
      assert.equal(qrRes.status, 'logged_in');
      assert.equal(pollN, 2);
    } finally {
      api.wxLoginPoll = origPoll;
      api.wxPassport = origPassport;
      engineHost.sessionMgr.setSession({ token: 'mock-jwt-token', user: { id: 99, nickname: 'parity' } });
    }
    const pList = await rpc('prompts/list');
    assert.equal(pList.result.prompts.length, 4);
    const pGet = await rpc('prompts/get', { name: 'create_and_run_gpu', arguments: { gpu_model: 'RTX 4090', gpu_count: '2' } });
    assert.match(pGet.result.messages[0].content.text, /autodl_task_wizard/);
    assert.match(pGet.result.messages[0].content.text, /autodl_get_instance_access/);
    assert.match(pGet.result.messages[0].content.text, /2× RTX 4090/);
    const pBad = await rpc('prompts/get', { name: 'nope' });
    assert.equal(pBad.error.code, -32602);

    // Regions, GPUs, 4-type images
    const regs = await callTool('autodl_list_regions');
    assert.equal(regs.data.regions[0].name, '西北B区');
    assert.equal(regs.data.tags[0].name, '高速硬盘');
    const gpus = await callTool('autodl_list_gpus', { regionSigns: ['west-B'] });
    assert.equal(gpus.data.gpus[0].id, 'RTX 4090');
    const cgImg = await callTool('autodl_list_images', { type: 'community' });
    assert.equal(cgImg.data.images[0].image_id, 11);
    const cgApp = await callTool('autodl_list_images', { type: 'app', keyword: 'comfy' });
    assert.equal(cgApp.data.images[0].image_id, 22);

    // Instances KPI + status filter + secret omission
    const allInst = await callTool('autodl_list_instances');
    assert.equal(allInst.data.kpi.total, 2);
    assert.equal(allInst.data.kpi.running, 1);
    assert.equal(allInst.data.kpi.shutdown, 1);
    assert.equal(allInst.data.kpi.runningPaygMilli, 2180);
    assert.equal(JSON.stringify(allInst.data).includes('SECRET_PASSWORD'), false);
    assert.equal(JSON.stringify(allInst.data).includes('SECRET_JUPYTER_TOKEN'), false);
    const runOnly = await callTool('autodl_list_instances', { status: 'running' });
    assert.equal(runOnly.data.instances.length, 1);
    assert.equal(runOnly.data.instances[0].uuid, 'inst-run');
    assert.equal(runOnly.data.instances[0].ssh_command_no_pwd, 'ssh -p 31234 root@connect.westb.seetacloud.com');
    assert.equal(runOnly.data.instances[0].has_ssh_password, true);
    assert.ok(runOnly.data.instances[0].available_actions.includes('get_instance_access'));

    // Progressive wizards: task_wizard (1->2->3->4), clone_options, instance_image_options
    const w1 = (await callTool('autodl_task_wizard', {})).data;
    assert.equal(w1.step, 1);
    assert.equal(w1.regions[0].name, '西北B区');
    const w2 = (await callTool('autodl_task_wizard', { regions: ['西北B区'] })).data;
    assert.equal(w2.step, 2);
    assert.equal(w2.gpus[0].name, 'RTX 4090');
    const w3 = (await callTool('autodl_task_wizard', { regions: ['西北B区'], gpus: ['RTX 4090'] })).data;
    assert.equal(w3.step, 3);
    assert.equal(w3.images[0].imageArg.uuid, 'img-base-1');
    const w4 = (await callTool('autodl_task_wizard', { regions: ['西北B区'], gpus: ['RTX 4090'], image: w3.images[0].imageArg, gpuCount: 1 })).data;
    assert.equal(w4.step, 4);
    assert.equal(w4.inStock, true);
    assert.equal(w4.stockStatus, 'in_stock');
    assert.equal(w4.readyToCreate, true);
    assert.equal(w4.quoteError, null);
    assert.equal(w4.suggestedMaxGpuPriceYuan, 2.18);
    assert.equal(w4.quote.gpuHourlyYuan, 2.18);
    assert.ok(w4.createTaskArgs.regions[0].signs.includes('west-B'));
    const origQuote = api.quote;
    api.quote = async () => { throw new Error('insufficient balance'); };
    try {
      const w4Err = (await callTool('autodl_task_wizard', { regions: ['西北B区'], gpus: ['RTX 4090'], image: w3.images[0].imageArg, gpuCount: 1 })).data;
      assert.equal(w4Err.readyToCreate, false);
      assert.match(w4Err.quoteError, /insufficient balance/);
      assert.equal(w4Err.nextRequired, 'fix_quote_error');
    } finally {
      api.quote = origQuote;
    }
    const cloneOpt = (await callTool('autodl_clone_options', { sourceUuid: 'inst-run' })).data;
    assert.equal(cloneOpt.source.isRunning, true);
    assert.equal(cloneOpt.willPowerOffSource, true);
    assert.match(cloneOpt.warning, /AUTOMATICALLY POWER OFF/i);
    assert.equal(cloneOpt.keepSourceArgs.sourceUuid, 'inst-run');
    assert.equal(cloneOpt.compatibleGpus[0].name, 'RTX 4090');
    const imgOptRun = (await callTool('autodl_instance_image_options', { instanceUuid: 'inst-run', type: 'base' })).data;
    assert.equal(imgOptRun.canChangeImageNow, false);
    const imgOptStop = (await callTool('autodl_instance_image_options', { instanceUuid: 'inst-stop', type: 'base' })).data;
    assert.equal(imgOptStop.canChangeImageNow, true);
    assert.equal(imgOptStop.images[0].exampleChangeImageArgs.instanceUuid, 'inst-stop');

    // Direct SSH command + root password via autodl_get_instance_access (without logging secrets)
    const access = (await callTool('autodl_get_instance_access', { instanceUuid: 'inst-run' })).data;
    assert.equal(access.ready, true);
    assert.equal(access.root_password, 'SECRET_PASSWORD');
    assert.equal(access.ssh_command, 'ssh -p 31234 root@connect.westb.seetacloud.com');
    assert.match(access.usage_note, /Do NOT generate/i);
    const logsAfterAccess = await callTool('autodl_logs', { limit: 20 });
    assert.equal(JSON.stringify(logsAfterAccess.data).includes('SECRET_PASSWORD'), false);

    // Confirm autodl_get_instance_access is blocked when allowMutations=false
    storage.saveMcpConfig({ enabled: true, allowMutations: false, token: tok });
    assert.equal((await callTool('autodl_get_instance_access', { instanceUuid: 'inst-run' })).isError, true);
    storage.saveMcpConfig({ enabled: true, allowMutations: true, token: tok });

    // Previews & guards
    assert.equal((await callTool('autodl_check_private_image_name', { imageName: 'dup-img' })).data.existed, true);
    assert.equal((await callTool('autodl_save_image', { instanceUuid: 'inst-run', imageName: 'ok-img' })).isError, true);
    assert.equal((await callTool('autodl_save_image', { instanceUuid: 'inst-stop', imageName: 'dup-img' })).isError, true);
    assert.equal((await callTool('autodl_save_image', { instanceUuid: 'inst-stop', imageName: 'fresh-img' })).isError, false);

    // change_image enforces shutdown and runs init right afterward
    assert.equal((await callTool('autodl_change_image', { instanceUuid: 'inst-run', image: { type: 'base', uuid: 'img-b1' } })).isError, true);
    calls.length = 0;
    const chImg = await callTool('autodl_change_image', { instanceUuid: 'inst-stop', image: { type: 'app', uuid: 'cg-app-1', image_id: 22, app_name: 'ComfyUI', version_id: 9, version: '1.0' } });
    assert.equal(chImg.isError, false);
    assert.equal(calls[0][0], 'changeImage');
    assert.equal(calls[0][1].cg_application_uuid, 'cg-app-1');
    assert.equal(calls[1][0], 'init');
    assert.equal(calls[1][1], 'inst-stop');

    // Disk preview (target total expand bytes) vs disk change (delta bytes)
    const dPrev = await callTool('autodl_preview_disk_change', { instanceUuid: 'inst-stop', mode: 'expand', sizeGb: 10 });
    assert.equal(dPrev.data.targetExpandGb, 60);
    assert.equal(dPrev.data.dailyPriceYuan, 1.5);
    calls.length = 0;
    const dRes = await callTool('autodl_resize_disk', { instanceUuid: 'inst-stop', mode: 'expand', sizeGb: 10 });
    assert.equal(dRes.isError, false);
    assert.equal(calls[0][1].change_size, 10 * core.GiB);
    assert.equal(calls[0][1].data_disk_expand_size, 10 * core.GiB);
    assert.equal(calls[0][1].machine_id, 'm-2');

    // Config change derives operate_type & enforces shutdown
    assert.equal((await callTool('autodl_change_config', { instanceUuid: 'inst-run', targetGpuCount: 2 })).isError, true);
    calls.length = 0;
    assert.equal((await callTool('autodl_change_config', { instanceUuid: 'inst-stop', targetGpuCount: 4 })).isError, false);
    assert.equal(calls[0][1].operate_type, 'improve_configuration');
    assert.equal(calls[0][1].gpu_num, 4);

    // Billing preview & prepay timed shutdown guard
    const bPrev = await callTool('autodl_preview_billing_payg', { instanceUuid: 'inst-run' });
    assert.equal(bPrev.data.refundBalanceYuan, 12);
    assert.equal(bPrev.data.refundVoucherYuan, 3);
    assert.equal((await callTool('autodl_switch_billing', { instanceUuid: 'inst-run', mode: 'prepay', targetChargeType: 'daily', duration: 1 })).isError, true);

    // SSH pwd, timed shutdown, file transfer, release confirmUuid
    assert.equal((await callTool('autodl_set_ssh_pwd', { instanceUuid: 'inst-run', mode: 'custom', newPassword: 'weak' })).isError, true);
    assert.equal((await callTool('autodl_set_ssh_pwd', { instanceUuid: 'inst-run', mode: 'custom', newPassword: 'StrongPassword!1' })).isError, false);
    assert.equal((await callTool('autodl_set_ssh_pwd', { instanceUuid: 'inst-run', mode: 'auto' })).isError, false);
    assert.equal((await callTool('autodl_set_timed_shutdown', { instanceUuid: 'inst-run', shutdownAt: 'bad-date' })).isError, true);
    assert.equal((await callTool('autodl_set_timed_shutdown', { instanceUuid: 'inst-run', shutdownAt: '2026-12-31T23:30' })).data.shutdownAt, '2026-12-31 23:30');
    const cTargets = await callTool('autodl_list_copy_targets', { instanceUuid: 'inst-run' });
    assert.equal(cTargets.data.targets.length, 1);
    assert.equal(cTargets.data.targets[0].uuid, 'inst-stop');
    assert.equal((await callTool('autodl_start_file_transfer', { srcInstanceUuid: 'inst-run', dstInstanceUuid: 'inst-run', srcPath: '/root/a' })).isError, true);
    assert.equal((await callTool('autodl_start_file_transfer', { srcInstanceUuid: 'inst-run', dstInstanceUuid: 'no-such-uuid', srcPath: '/root/a' })).isError, true);
    fakeInstances.push({
      uuid: 'inst-other-region', name: 'east-box', machine_id: 'm-9', region_sign: 'east-A', region_name: '华东A区',
      status: 'shutdown', start_mode: 'gpu', charge_type: 'payg', snapshot_gpu_alias_name: 'RTX 4090', req_gpu_amount: 1
    });
    try {
      const xReg = await callTool('autodl_start_file_transfer', { srcInstanceUuid: 'inst-run', dstInstanceUuid: 'inst-other-region', srcPath: '/root/a' });
      assert.equal(xReg.isError, true);
      assert.match(xReg.text, /Cross-region/);
    } finally {
      fakeInstances.pop();
    }
    assert.equal((await callTool('autodl_start_file_transfer', { srcInstanceUuid: 'inst-run', dstInstanceUuid: 'inst-stop', srcPath: '/root/autodl-tmp/data' })).data.dstPath, '/root/autodl-tmp');
    assert.equal((await callTool('autodl_cancel_file_transfer', { srcInstanceUuid: 'inst-run', dstInstanceUuid: 'inst-stop' })).isError, false);
    assert.equal((await callTool('autodl_stop_instance', { instanceUuid: 'inst-stop' })).data.alreadyShutdown, true);
    assert.equal((await callTool('autodl_start_instance', { instanceUuid: 'missing-uuid' })).isError, true);
    assert.equal((await callTool('autodl_clone_instance', { sourceUuid: 'missing-uuid' })).isError, true);
    assert.equal((await callTool('autodl_release_instance', { instanceUuid: 'inst-stop' })).isError, true);
    assert.equal((await callTool('autodl_release_instance', { instanceUuid: 'inst-stop', confirmUuid: 'wrong' })).isError, true);

    // Task create (full filters + dedup), list scoping, edit task, run_task nextStep, edit active guard
    await engineHost.update(s => { s.tasks.push({ id: 'other-acct', name: 'foreign', kind: 'existing', instanceUuid: 'x', account: 'other:', status: 'idle' }); });
    const created = await callTool('autodl_create_task', {
      regions: ['西北B区'], gpus: ['RTX 4090'], gpuCount: 1,
      image: { type: 'base', uuid: 'img-1', name: 'PyTorch' },
      driver: { mode: 'minimum', value: '535' }, minCpuPerGpu: 8, minGpuPriceYuan: 1.5, maxGpuPriceYuan: 3, repeatCount: 2
    });
    const tid = created.data.task.id;
    assert.equal(created.data.duplicate, false);
    assert.equal(created.data.task.config.minCpuPerGpu, 8);
    assert.equal(created.data.task.config.driver.mode, 'minimum');
    const dupRes = (await callTool('autodl_create_task', {
      regions: ['西北B区'], gpus: ['RTX 4090'], gpuCount: 1,
      image: { type: 'base', uuid: 'img-1', name: 'PyTorch' },
      driver: { mode: 'minimum', value: '535' }, minCpuPerGpu: 8, minGpuPriceYuan: 1.5, maxGpuPriceYuan: 3, repeatCount: 2
    })).data;
    assert.equal(dupRes.duplicate, true);
    assert.equal(dupRes.taskId, tid);
    const allowDup = (await callTool('autodl_create_task', {
      regions: ['西北B区'], gpus: ['RTX 4090'], gpuCount: 1,
      image: { type: 'base', uuid: 'img-1', name: 'PyTorch' },
      driver: { mode: 'minimum', value: '535' }, minCpuPerGpu: 8, minGpuPriceYuan: 1.5, maxGpuPriceYuan: 3, repeatCount: 2,
      allowDuplicate: true
    })).data;
    assert.equal(allowDup.duplicate, false);
    assert.notEqual(allowDup.taskId, tid);
    await callTool('autodl_delete_task', { taskId: allowDup.taskId });
    const myTasks = await callTool('autodl_list_tasks');
    assert.equal(myTasks.data.count, 1);
    assert.equal(myTasks.data.tasks[0].canEdit, true);
    const allTasks = await callTool('autodl_list_tasks', { includeAllAccounts: true });
    assert.equal(allTasks.data.count, 2);
    const edited = await callTool('autodl_edit_task', { taskId: tid, name: 'Renamed Task', config: { maxGpuPriceYuan: 2.8 } });
    assert.equal(edited.data.result.name, 'Renamed Task');
    assert.equal(edited.data.result.specChanged, true);
    assert.equal((await callTool('autodl_edit_task', { taskId: 'other-acct', name: 'hack' })).isError, true);
    const runRes = (await callTool('autodl_run_task', { taskId: tid })).data;
    assert.equal(runRes.monitoring, true);
    assert.match(runRes.nextStep, /autodl_wait_for_task/);
    const editActive = await callTool('autodl_edit_task', { taskId: tid, name: 'While Running' });
    assert.equal(editActive.isError, true);
    assert.match(editActive.text, /autodl_pause_task/);
    await callTool('autodl_pause_task', { taskId: tid });

    // Settings, export/import/reset config (preserves intent), logs export/clear
    const updSet = await callTool('autodl_update_settings', { intervalSeconds: 15, language: 'en', debugMode: true, debugMockInstances: true });
    assert.equal(updSet.data.settings.intervalSeconds, 15);
    assert.equal((await callTool('autodl_get_settings')).data.settings.language, 'en');
    const withMock = await callTool('autodl_list_instances');
    assert.ok(withMock.data.instances.some(i => i.is_mock));
    const exportedCfg = (await callTool('autodl_export_config')).data;
    assert.equal(exportedCfg.format, 'autodl-helper-config');
    const exportedLogs = (await callTool('autodl_export_logs')).data;
    assert.ok(Array.isArray(exportedLogs.logs));
    await engineHost.update(s => { s.tasks.push({ id: 'keep-intent', name: 'keep', kind: 'new', account: '99:', status: 'active', intent: { at: Date.now() } }); });
    const resetRes = await callTool('autodl_reset_config');
    assert.equal(resetRes.data.kept, 1);
    const impRes = await callTool('autodl_import_config', { config: exportedCfg });
    assert.ok(impRes.data.added >= 1);
    await callTool('autodl_clear_logs');
    const afterClear = (await callTool('autodl_logs')).data;
    assert.equal(afterClear.count, 1);
    assert.match(afterClear.logs[0].text, /autodl_clear_logs/);

    // autodl_wait_for_task: instant event-driven wakeup for new task, auto-removed clone/existing event, and timeout
    const waitCreate = (await callTool('autodl_create_task', {
      regions: ['西北B区'], gpus: ['RTX 4090'], gpuCount: 1,
      image: { type: 'base', uuid: 'img-w', name: 'PyTorch' },
      startImmediately: true
    })).data;
    assert.equal(waitCreate.monitoring, true);
    assert.match(waitCreate.nextStep, /autodl_wait_for_task/);
    const wId = waitCreate.taskId;
    const wStartTs = Date.now();
    setTimeout(() => {
      void engineHost.update(st => {
        const t = st.tasks.find(x => x.id === wId);
        if (t) { t.status = 'success'; t.instanceUuid = 'inst-caught-1'; t.message = 'OK'; }
      });
    }, 60);
    const wDone = (await callTool('autodl_wait_for_task', { taskId: wId, timeoutSeconds: 5 })).data;
    assert.equal(wDone.status, 'completed');
    assert.equal(wDone.instanceUuid, 'inst-caught-1');
    assert.match(wDone.nextStep, /autodl_get_instance_access/);
    assert.ok(Date.now() - wStartTs < 2000);

    // Auto-removed existing/clone task resolved via st.events
    const rmId = 'auto-removed-1';
    await engineHost.update(st => {
      st.tasks.push({ id: rmId, name: 'start-box', kind: 'existing', instanceUuid: 'inst-boot', account: '99:', status: 'active' });
    });
    setTimeout(() => {
      void engineHost.update(st => {
        st.tasks = st.tasks.filter(x => x.id !== rmId);
        st.events.push({ eventId: 'ev-rm-1', id: rmId, taskId: rmId, taskName: 'start-box', instanceUuid: 'inst-boot', createdAt: Date.now() });
      });
    }, 50);
    const rmDone = (await callTool('autodl_wait_for_task', { taskId: rmId, timeoutSeconds: 5 })).data;
    assert.equal(rmDone.status, 'completed');
    assert.equal(rmDone.autoRemovedFromQueue, true);
    assert.equal(rmDone.instanceUuid, 'inst-boot');

    // Multi-run task emits round_completed immediately when round 1 succeeds
    const mrId = 'multi-run-1';
    await engineHost.update(st => {
      st.tasks.push({ id: mrId, name: 'batch-2x', kind: 'new', account: '99:', status: 'active', completedRuns: 0, targetRuns: 2 });
    });
    setTimeout(() => {
      void engineHost.update(st => {
        const t = st.tasks.find(x => x.id === mrId);
        if (t) { t.completedRuns = 1; t.instanceUuid = ''; t.message = 'round 1 done'; }
        st.events.push({ eventId: 'ev-mr-1', id: mrId, taskId: mrId, taskName: 'batch-2x', instanceUuid: 'inst-r1', createdAt: Date.now() });
      });
    }, 50);
    const mrDone = (await callTool('autodl_wait_for_task', { taskId: mrId, timeoutSeconds: 5 })).data;
    assert.equal(mrDone.status, 'round_completed');
    assert.equal(mrDone.completedRuns, 1);
    assert.equal(mrDone.targetRuns, 2);
    assert.equal(mrDone.remainingRuns, 1);
    assert.equal(mrDone.instanceUuid, 'inst-r1');

    // Timeout returns waiting cleanly with retryable: true
    await engineHost.update(st => {
      st.tasks.push({ id: 'slow-1', name: 'slow', kind: 'new', account: '99:', status: 'active', message: 'no free gpu' });
    });
    const wTimeout = (await callTool('autodl_wait_for_task', { taskId: 'slow-1', timeoutSeconds: 1 })).data;
    assert.equal(wTimeout.status, 'waiting');
    assert.equal(wTimeout.retryable, true);
    assert.equal(wTimeout.lastMessage, 'no free gpu');
  } finally {
    await engineHost.stop();
    srv.closeAllConnections?.();
    srv.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
