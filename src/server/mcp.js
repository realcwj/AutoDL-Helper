import crypto from 'node:crypto';

const SUPPORTED_PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const MAX_BODY_BYTES = 1024 * 1024;

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', chunk => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8').trim();
      if (!text) { resolve(null); return; }
      try { resolve(JSON.parse(text)); }
      catch { reject(new Error('Parse error')); }
    });
    req.on('error', reject);
  });
}

function sendRpc(res, status, payload, extraHeaders = {}) {
  const body = payload === null ? '' : JSON.stringify(payload);
  res.writeHead(status, {
    ...(payload === null ? {} : { 'Content-Type': 'application/json; charset=utf-8' }),
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(body);
}

function okResult(data) {
  return {
    content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
    isError: false
  };
}

function errResult(message) {
  return {
    content: [{ type: 'text', text: String(message || 'Tool execution failed') }],
    isError: true
  };
}

function sanitizeInstance(row) {
  if (!row || typeof row !== 'object') return row;
  return {
    uuid: row.uuid,
    name: row.name,
    status: row.status,
    start_mode: row.start_mode,
    charge_type: row.charge_type,
    region_name: row.region_name,
    region_sign: row.region_sign,
    gpu_name: row.gpu_name || row.snapshot_gpu_alias_name,
    gpu_amount: row.req_gpu_amount,
    cpu_num: row.cpu_num,
    mem_gb: row.mem_size ? Math.round(row.mem_size / (1024 ** 3)) : 0,
    data_disk_gb: row.data_disk_size ? Math.round(row.data_disk_size / (1024 ** 3)) : 0,
    payg_price_yuan: row.payg_price ? Number((row.payg_price / 1000).toFixed(3)) : null,
    member_payg_price_yuan: row.member_payg_price ? Number((row.member_payg_price / 1000).toFixed(3)) : null,
    proxy_host: row.proxy_host || '',
    ssh_port: row.ssh_port || 0,
    has_auto_panel: Boolean(row.has_auto_panel),
    driver_version: row.driver_version || '',
    cuda_version: row.cuda_version || '',
    timed_shutdown_at: row.timed_shutdown_at || null
  };
}

export function createMcpServer({ core, storage, auth, engineHost }) {
  const sessions = new Map();
  const SESSION_TTL_MS = 2 * 60 * 60_000;
  const MAX_SESSIONS = 256;
  const wxUsersByUuid = new Map();
  const WX_TTL_MS = 10 * 60_000;

  function pruneMap(map, ttlMs, maxSize) {
    const now = Date.now();
    for (const [k, v] of map.entries()) {
      const ts = v?.at ?? v?.createdAt ?? 0;
      if (now - ts > ttlMs) map.delete(k);
    }
    while (map.size > maxSize) {
      const oldest = map.keys().next().value;
      if (oldest === undefined) break;
      map.delete(oldest);
    }
  }

  function requireLogin() {
    const s = engineHost.sessionMgr.getSession();
    if (!s.token || !s.account) throw new Error('AutoDL account is not logged in. Call autodl_login_qr or sign in via the Web UI.');
    return s;
  }

  function isDebug() {
    return Boolean(engineHost.read().settings?.debugMode);
  }

  const readTools = [
    {
      name: 'autodl_status',
      description: 'Get AutoDL Helper server status, version, AutoDL login state, debug mode, MCP access level, and task queue counts.',
      inputSchema: { type: 'object', properties: {} },
      async run() {
        const s = engineHost.sessionMgr.getPublicSession();
        const st = engineHost.read();
        const cfg = storage.loadMcpConfig();
        const tasks = Array.isArray(st.tasks) ? st.tasks : [];
        return {
          version: core.SCRIPT_VERSION,
          channel: core.CHANNEL,
          loggedIn: s.loggedIn,
          account: s.account,
          debugMode: Boolean(st.settings?.debugMode),
          mcp: { enabled: cfg.enabled, allowMutations: cfg.allowMutations },
          tasks: {
            total: tasks.length,
            active: tasks.filter(t => ['active', 'starting'].includes(t?.status)).length,
            idle: tasks.filter(t => t?.status === 'idle').length,
            success: tasks.filter(t => t?.status === 'success').length
          }
        };
      }
    },
    {
      name: 'autodl_profile',
      description: 'Get the logged-in AutoDL user profile, wallet balance, coupons, membership level, and quotas.',
      inputSchema: { type: 'object', properties: {} },
      async run() {
        const s = requireLogin();
        const [user, member, wallet] = await Promise.all([
          engineHost.sessionMgr.api.userDetail(s.account),
          engineHost.sessionMgr.api.memberDetail(s.account).catch(() => null),
          engineHost.sessionMgr.api.wallet(s.account).catch(() => null)
        ]);
        return core.formatProfileData(user, member, wallet);
      }
    },
    {
      name: 'autodl_ranking',
      description: 'Query live GPU performance ranking merged with AutoDL market stock and hourly pay-as-you-go pricing.',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Optional model/region/arch filter keyword' },
          onlyInStock: { type: 'boolean', description: 'Only return models with idle bookable GPUs' },
          vram: { type: 'string', enum: ['all', 'gte48', '20to32', 'lte16'] },
          region: { type: 'string', description: 'Region display name or "all"' },
          tag: { type: 'string', description: 'Machine tag or "all"' },
          priceMode: { type: 'string', enum: ['normal', 'member'] }
        }
      },
      async run(args = {}) {
        return engineHost.getRanking(args);
      }
    },
    {
      name: 'autodl_market_specs',
      description: 'Inspect live host specs (GPU counts, RAM, CPU, prices, drivers, max data disk expansion) for given region signs and GPU names.',
      inputSchema: {
        type: 'object',
        properties: {
          regionSigns: { type: 'array', items: { type: 'string' } },
          gpuNames: { type: 'array', items: { type: 'string' } },
          gpuCount: { type: 'number', minimum: 1 },
          priceMode: { type: 'string', enum: ['normal', 'member'] }
        },
        required: ['regionSigns', 'gpuNames']
      },
      async run(args = {}) {
        const s = requireLogin();
        const rows = await engineHost.sessionMgr.api.marketMachines(args.regionSigns || [], s.account, 500, 4, args.gpuNames || []);
        return {
          hostCount: rows.length,
          specs: core.extractSpecOptions(rows, { gpuCount: args.gpuCount || 1, priceMode: args.priceMode || 'normal' })
        };
      }
    },
    {
      name: 'autodl_list_instances',
      description: 'List AutoDL container instances (secrets like SSH password and Jupyter token are omitted).',
      inputSchema: {
        type: 'object',
        properties: {
          status: { type: 'string', enum: ['all', 'running', 'shutdown'] },
          query: { type: 'string' }
        }
      },
      async run(args = {}) {
        const s = requireLogin();
        const rows = await engineHost.sessionMgr.api.instances(s.account);
        const filtered = core.filterManagedInstances(rows, { status: args.status || 'all', query: args.query || '' });
        return { kpi: core.summarizeInstancesKpi(rows), instances: filtered.map(sanitizeInstance) };
      }
    },
    {
      name: 'autodl_instance_monitor',
      description: 'Fetch real-time GPU, VRAM, CPU, and RAM utilization metrics for an instance.',
      inputSchema: {
        type: 'object',
        properties: { instanceUuid: { type: 'string' } },
        required: ['instanceUuid']
      },
      async run({ instanceUuid }) {
        const s = requireLogin();
        return engineHost.sessionMgr.api.instanceMonitor(instanceUuid, s.account);
      }
    },
    {
      name: 'autodl_list_tasks',
      description: 'List tasks currently stored in the AutoDL Helper task queue.',
      inputSchema: { type: 'object', properties: {} },
      async run() {
        const st = engineHost.read();
        return { tasks: st.tasks || [] };
      }
    },
    {
      name: 'autodl_list_ssh_keys',
      description: 'List SSH public keys configured on the logged-in AutoDL account.',
      inputSchema: { type: 'object', properties: {} },
      async run() {
        const s = requireLogin();
        const data = await engineHost.sessionMgr.api.listSshKeys(s.uid, s.account);
        const list = Array.isArray(data?.list) ? data.list : (Array.isArray(data) ? data : []);
        return { count: list.length, max: 10, keys: list };
      }
    },
    {
      name: 'autodl_list_images',
      description: 'List official base images or private images compatible with the specified chip_corp and cpu_arch (defaults to nvidia / x86).',
      inputSchema: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: ['base', 'private'] },
          chipCorp: { type: 'string' },
          cpuArch: { type: 'string' }
        }
      },
      async run(args = {}) {
        const s = requireLogin();
        const apiPath = args.type === 'private' ? '/api/v1/image/private/get' : '/api/v1/image/all';
        const body = { chip_corp: [args.chipCorp || 'nvidia'], cpu_arch: [args.cpuArch || 'x86'] };
        const data = await engineHost.sessionMgr.api.call(apiPath, body, s.account);
        return args.type === 'private'
          ? { images: Array.isArray(data) ? data : [] }
          : { images: core.flattenImages(Array.isArray(data) ? data : []).slice(0, 80) };
      }
    },
    {
      name: 'autodl_quote_instance',
      description: 'Preview hourly GPU and daily data-disk price quote for a matching region/GPU without creating an instance.',
      inputSchema: {
        type: 'object',
        properties: {
          regionSigns: { type: 'array', items: { type: 'string' } },
          gpuName: { type: 'string' },
          gpuCount: { type: 'number', minimum: 1 },
          imageUuid: { type: 'string' },
          expandGb: { type: 'number', minimum: 0 }
        },
        required: ['regionSigns', 'gpuName', 'imageUuid']
      },
      async run(args = {}) {
        const s = requireLogin();
        const count = Math.max(1, Math.floor(Number(args.gpuCount) || 1));
        const rows = await engineHost.sessionMgr.api.marketMachines(args.regionSigns, s.account, 200, 2, [args.gpuName]);
        const target = rows.find(m => Number(m.gpu_idle_num) >= count) || rows[0];
        if (!target) throw new Error('No matching machine found for quote preview.');
        const taskLike = {
          account: s.account,
          marker: 'ADLH-QUOTE',
          config: {
            gpuCount: count,
            expandGb: Math.max(0, Number(args.expandGb) || 0),
            image: { type: 'base', uuid: args.imageUuid, name: args.imageUuid }
          }
        };
        const quote = await engineHost.sessionMgr.api.quote(taskLike, target);
        return { regionSign: target.region_sign, gpuName: target.gpu_name, quote };
      }
    },
    {
      name: 'autodl_logs',
      description: 'Read recent redacted diagnostic logs from AutoDL Helper.',
      inputSchema: {
        type: 'object',
        properties: {
          limit: { type: 'number', minimum: 1, maximum: 200 },
          scope: { type: 'string' },
          query: { type: 'string' }
        }
      },
      async run(args = {}) {
        const limit = Math.min(200, Math.max(1, Math.floor(Number(args.limit) || 40)));
        const q = String(args.query || '').trim().toLowerCase();
        const scope = String(args.scope || '').trim();
        const logs = (engineHost.read().logs || []).filter(l => {
          if (scope && (l.scope || 'sys') !== scope) return false;
          if (q && !JSON.stringify(l).toLowerCase().includes(q)) return false;
          return true;
        }).slice(0, limit);
        return { count: logs.length, logs };
      }
    },
    {
      name: 'autodl_login_qr',
      description: 'Start WeChat QR login (returns qrContent URL like http://weixin.qq.com/q/...) or poll an existing uuid to complete login.',
      inputSchema: {
        type: 'object',
        properties: {
          uuid: { type: 'string', description: 'Optional uuid returned by a previous autodl_login_qr call to poll login completion' }
        }
      },
      async run(args = {}) {
        const curSess = engineHost.sessionMgr.getSession();
        const cfg = storage.loadMcpConfig();
        if (curSess.token && curSess.account && !cfg.allowMutations) {
          throw new Error('Already logged in to AutoDL. Enable "Allow mutations & destructive ops" in the Web UI MCP tab before switching accounts.');
        }
        pruneMap(wxUsersByUuid, WX_TTL_MS, 64);
        if (args.uuid) {
          const uuid = String(args.uuid).trim();
          const res = await engineHost.sessionMgr.api.wxLoginPoll(uuid, '');
          if (res?.user) wxUsersByUuid.set(uuid, { user: res.user, at: Date.now() });
          if (res && typeof res.ticket === 'string' && res.ticket.trim()) {
            const { token } = await engineHost.sessionMgr.api.wxPassport(res.ticket.trim(), {});
            let userObj = wxUsersByUuid.get(uuid)?.user || null;
            wxUsersByUuid.delete(uuid);
            if (!userObj || !(userObj.id || userObj.uuid)) {
              try {
                const r = await globalThis.fetch('https://www.autodl.com/api/v1/user/detail', {
                  headers: { Authorization: token, 'Content-Type': 'application/json' },
                  signal: AbortSignal.timeout(10_000)
                });
                const j = await r.json();
                if (j?.code === 'Success') userObj = j.data;
              } catch {}
            }
            engineHost.sessionMgr.setSession({ token, user: userObj });
            return { status: 'logged_in', session: engineHost.sessionMgr.getPublicSession() };
          }
          return { status: 'waiting', uuid };
        }
        const qr = await engineHost.sessionMgr.api.wxLoginStart();
        return { status: 'waiting', ...qr };
      }
    }
  ];

  const writeTools = [
    {
      name: 'autodl_create_task',
      description: 'Queue a new pay-as-you-go instance creation task (optionally starts monitoring immediately).',
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          regions: { type: 'array', items: { type: 'object' } },
          gpus: { type: 'array', items: { type: 'string' } },
          gpuCount: { type: 'number', minimum: 1 },
          image: { type: 'object' },
          expandGb: { type: 'number', minimum: 0 },
          minExpandGb: { type: 'number', minimum: 0 },
          minMemoryGb: { type: 'number', minimum: 0 },
          minCpuCores: { type: 'number', minimum: 0 },
          maxGpuPriceYuan: { type: 'number', minimum: 0 },
          startImmediately: { type: 'boolean' }
        },
        required: ['regions', 'gpus', 'image']
      },
      async run(args = {}) {
        const s = requireLogin();
        const cfg = {
          regions: args.regions,
          gpus: args.gpus,
          gpuCount: Math.max(1, Math.floor(Number(args.gpuCount) || 1)),
          image: args.image,
          expandGb: Math.max(0, Number(args.expandGb) || 0),
          minExpandGb: Math.max(0, Number(args.minExpandGb) || 0),
          minMemoryGb: Math.max(0, Number(args.minMemoryGb) || 0),
          minCpuCores: Math.max(0, Number(args.minCpuCores) || 0),
          minCpuPerGpu: 0,
          minGpuPriceYuan: 0,
          maxGpuPriceYuan: Math.max(0, Number(args.maxGpuPriceYuan) || 0),
          driver: { mode: 'any', value: '' }
        };
        core.validateNew(cfg);
        const id = crypto.randomUUID();
        const task = {
          id,
          name: args.name || core.autoTaskName(cfg.gpus, cfg.gpuCount, cfg.regions) || `MCP-${id.slice(0, 6)}`,
          marker: `ADLH-${id.slice(0, 8).toUpperCase()}`,
          kind: 'new',
          account: s.account,
          status: args.startImmediately ? 'active' : 'idle',
          config: cfg,
          createdAt: Date.now()
        };
        await engineHost.update(st => { st.tasks.unshift(task); });
        return { ok: true, simulated: isDebug(), task };
      }
    },
    {
      name: 'autodl_run_task',
      description: 'Start or resume a task in the queue.',
      inputSchema: { type: 'object', properties: { taskId: { type: 'string' }, repeatCount: { type: 'number', minimum: 1, maximum: 99 } }, required: ['taskId'] },
      async run({ taskId, repeatCount }) {
        requireLogin();
        const times = repeatCount === undefined ? null : repeatCount;
        const res = await engineHost.update(st => core.startTask(st, taskId, undefined, Date.now(), times));
        return { ok: true, simulated: isDebug(), result: res };
      }
    },
    {
      name: 'autodl_pause_task',
      description: 'Pause an active task (does not stop already created instances).',
      inputSchema: { type: 'object', properties: { taskId: { type: 'string' } }, required: ['taskId'] },
      async run({ taskId }) {
        await engineHost.update(st => core.pauseTask(st, taskId));
        return { ok: true };
      }
    },
    {
      name: 'autodl_delete_task',
      description: 'Remove a non-reconciling task from the queue.',
      inputSchema: { type: 'object', properties: { taskId: { type: 'string' } }, required: ['taskId'] },
      async run({ taskId }) {
        await engineHost.update(st => core.removeTask(st, taskId));
        return { ok: true };
      }
    },
    {
      name: 'autodl_start_instance',
      description: 'Queue a GPU power-on task for an existing instance (auto-removed from My Tasks once running).',
      inputSchema: { type: 'object', properties: { instanceUuid: { type: 'string' }, name: { type: 'string' } }, required: ['instanceUuid'] },
      async run({ instanceUuid, name }) {
        const s = requireLogin();
        const uuid = String(instanceUuid || '').trim();
        if (!uuid) throw new Error('instanceUuid is required');
        let queuedTaskId = '';
        let duplicate = false;
        await engineHost.update(st => {
          const existing = st.tasks.find(t => t.account === s.account && t.kind === 'existing' && t.instanceUuid === uuid);
          if (existing) {
            queuedTaskId = existing.id;
            duplicate = true;
            if (existing.status !== 'active') {
              existing.status = 'active';
              existing.nextAt = 0;
            }
            return;
          }
          const task = {
            id: crypto.randomUUID(),
            name: name || uuid,
            kind: 'existing',
            instanceUuid: uuid,
            account: s.account,
            status: 'active',
            targetRuns: 1,
            completedRuns: 0,
            createdAt: Date.now()
          };
          queuedTaskId = task.id;
          st.tasks.unshift(task);
        });
        return { ok: true, simulated: isDebug(), duplicate, queuedTaskId };
      }
    },
    {
      name: 'autodl_stop_instance',
      description: 'Shut down a running instance immediately.',
      inputSchema: { type: 'object', properties: { instanceUuid: { type: 'string' } }, required: ['instanceUuid'] },
      async run({ instanceUuid }) {
        const s = requireLogin();
        if (isDebug()) return { ok: true, simulated: true, instanceUuid };
        await engineHost.sessionMgr.api.powerOff(instanceUuid, s.account);
        return { ok: true, instanceUuid };
      }
    },
    {
      name: 'autodl_start_non_gpu',
      description: 'Power on an instance in No-GPU (CPU-only) mode.',
      inputSchema: { type: 'object', properties: { instanceUuid: { type: 'string' } }, required: ['instanceUuid'] },
      async run({ instanceUuid }) {
        const s = requireLogin();
        if (isDebug()) return { ok: true, simulated: true, instanceUuid };
        await engineHost.sessionMgr.api.powerOnNonGpu(instanceUuid, s.account);
        return { ok: true, instanceUuid };
      }
    },
    {
      name: 'autodl_restart_instance',
      description: 'Power off an instance and queue GPU power-on after shutdown completes.',
      inputSchema: { type: 'object', properties: { instanceUuid: { type: 'string' }, name: { type: 'string' } }, required: ['instanceUuid'] },
      async run({ instanceUuid, name }) {
        const s = requireLogin();
        const uuid = String(instanceUuid || '').trim();
        if (!uuid) throw new Error('instanceUuid is required');
        const debugNow = isDebug();
        if (!debugNow) await engineHost.sessionMgr.api.powerOff(uuid, s.account);
        const now = Date.now();
        let queuedTaskId = '';
        let updatedExisting = false;
        await engineHost.update(st => {
          const existing = st.tasks.find(t => t.account === s.account && t.kind === 'existing' && t.instanceUuid === uuid);
          if (existing) {
            queuedTaskId = existing.id;
            updatedExisting = true;
            existing.status = 'active';
            existing.waitShutdownFirst = true;
            existing.nextAt = 0;
            if (!debugNow) existing.lastAction = { type: 'off', at: now };
            return;
          }
          const task = {
            id: crypto.randomUUID(),
            name: name || uuid,
            kind: 'existing',
            instanceUuid: uuid,
            account: s.account,
            status: 'active',
            targetRuns: 1,
            completedRuns: 0,
            waitShutdownFirst: true,
            ...(!debugNow ? { lastAction: { type: 'off', at: now } } : {}),
            createdAt: now
          };
          queuedTaskId = task.id;
          st.tasks.unshift(task);
        });
        return { ok: true, simulated: debugNow, updatedExisting, queuedTaskId };
      }
    },
    {
      name: 'autodl_clone_instance',
      description: 'Queue a clone-and-start task from an existing source instance.',
      inputSchema: {
        type: 'object',
        properties: {
          sourceUuid: { type: 'string' },
          name: { type: 'string' },
          targetFilters: { type: 'object' }
        },
        required: ['sourceUuid']
      },
      async run({ sourceUuid, name, targetFilters }) {
        const s = requireLogin();
        const uuid = String(sourceUuid || '').trim();
        if (!uuid) throw new Error('sourceUuid is required');
        if (targetFilters !== undefined && targetFilters !== null) {
          if (typeof targetFilters !== 'object') throw new Error('targetFilters must be an object or null');
          core.validateNew({ ...targetFilters, regions: [{ id: 'src', name: 'src', signs: ['src'] }], image: { uuid: 'source-instance' } });
        }
        let queuedTaskId = '';
        let duplicate = false;
        await engineHost.update(st => {
          const existing = st.tasks.find(t => t.account === s.account && t.kind === 'clone' && t.sourceUuid === uuid);
          if (existing) {
            queuedTaskId = existing.id;
            duplicate = true;
            return;
          }
          const id = crypto.randomUUID();
          const task = {
            id,
            name: name || `${uuid}-clone`,
            marker: `ADLH-${id.slice(0, 8).toUpperCase()}`,
            kind: 'clone',
            sourceUuid: uuid,
            targetFilters: targetFilters || null,
            account: s.account,
            status: 'active',
            targetRuns: 1,
            completedRuns: 0,
            createdAt: Date.now()
          };
          queuedTaskId = task.id;
          st.tasks.unshift(task);
        });
        return { ok: true, simulated: isDebug(), duplicate, queuedTaskId };
      }
    },
    {
      name: 'autodl_rename_instance',
      description: 'Rename an existing instance.',
      inputSchema: { type: 'object', properties: { instanceUuid: { type: 'string' }, name: { type: 'string' } }, required: ['instanceUuid', 'name'] },
      async run({ instanceUuid, name }) {
        const s = requireLogin();
        if (isDebug()) return { ok: true, simulated: true, instanceUuid, name };
        await engineHost.sessionMgr.api.renameInstance(instanceUuid, name, s.account);
        return { ok: true, instanceUuid, name };
      }
    },
    {
      name: 'autodl_set_timed_shutdown',
      description: 'Set or clear (pass null) the scheduled shutdown timestamp for an instance.',
      inputSchema: { type: 'object', properties: { instanceUuid: { type: 'string' }, shutdownAt: { type: ['string', 'null'] } }, required: ['instanceUuid', 'shutdownAt'] },
      async run({ instanceUuid, shutdownAt }) {
        const s = requireLogin();
        if (isDebug()) return { ok: true, simulated: true, instanceUuid, shutdownAt };
        await engineHost.sessionMgr.api.setTimedShutdown(instanceUuid, shutdownAt, s.account);
        return { ok: true, instanceUuid, shutdownAt };
      }
    },
    {
      name: 'autodl_release_instance',
      description: 'Permanently release/destroy an instance and its data disk (irreversible).',
      inputSchema: { type: 'object', properties: { instanceUuid: { type: 'string' } }, required: ['instanceUuid'] },
      async run({ instanceUuid }) {
        const s = requireLogin();
        if (isDebug()) return { ok: true, simulated: true, instanceUuid };
        await engineHost.sessionMgr.api.releaseInstance(instanceUuid, s.account);
        return { ok: true, instanceUuid };
      }
    },
    {
      name: 'autodl_reset_system',
      description: 'Re-initialize/reset the system disk of a stopped instance.',
      inputSchema: { type: 'object', properties: { instanceUuid: { type: 'string' } }, required: ['instanceUuid'] },
      async run({ instanceUuid }) {
        const s = requireLogin();
        if (isDebug()) return { ok: true, simulated: true, instanceUuid };
        await engineHost.sessionMgr.api.init(instanceUuid, s.account);
        return { ok: true, instanceUuid };
      }
    },
    {
      name: 'autodl_save_image',
      description: 'Save a stopped instance as a private image.',
      inputSchema: { type: 'object', properties: { instanceUuid: { type: 'string' }, imageName: { type: 'string' } }, required: ['instanceUuid', 'imageName'] },
      async run({ instanceUuid, imageName }) {
        const s = requireLogin();
        if (!core.validatePrivateImageName(imageName)) throw new Error('Invalid private image name (1-32 chars).');
        if (isDebug()) return { ok: true, simulated: true, instanceUuid, imageName };
        await engineHost.sessionMgr.api.saveInstanceImage(instanceUuid, imageName, s.account);
        return { ok: true, instanceUuid, imageName };
      }
    },
    {
      name: 'autodl_change_image',
      description: 'Replace the image of a stopped instance.',
      inputSchema: { type: 'object', properties: { payload: { type: 'object' } }, required: ['payload'] },
      async run({ payload }) {
        const s = requireLogin();
        if (isDebug()) return { ok: true, simulated: true };
        return engineHost.sessionMgr.api.changeInstanceImage(payload, s.account);
      }
    },
    {
      name: 'autodl_resize_disk',
      description: 'Expand or shrink an instance data disk.',
      inputSchema: { type: 'object', properties: { payload: { type: 'object' } }, required: ['payload'] },
      async run({ payload }) {
        const s = requireLogin();
        if (isDebug()) return { ok: true, simulated: true };
        return engineHost.sessionMgr.api.changeDataDisk(payload, s.account);
      }
    },
    {
      name: 'autodl_change_config',
      description: 'Change GPU count or configuration of a stopped instance.',
      inputSchema: { type: 'object', properties: { payload: { type: 'object' } }, required: ['payload'] },
      async run({ payload }) {
        const s = requireLogin();
        if (isDebug()) return { ok: true, simulated: true };
        return engineHost.sessionMgr.api.changeInstanceConfig(payload, s.account);
      }
    },
    {
      name: 'autodl_switch_billing',
      description: 'Switch billing between payg and prepay (daily/weekly/monthly).',
      inputSchema: {
        type: 'object',
        properties: {
          instanceUuid: { type: 'string' },
          mode: { type: 'string', enum: ['payg', 'prepay'] },
          targetChargeType: { type: 'string', enum: ['daily', 'weekly', 'monthly'] },
          duration: { type: 'number', minimum: 1 }
        },
        required: ['instanceUuid', 'mode']
      },
      async run({ instanceUuid, mode, targetChargeType, duration }) {
        const s = requireLogin();
        if (isDebug()) return { ok: true, simulated: true, instanceUuid, mode };
        if (mode === 'payg') return engineHost.sessionMgr.api.changeInstanceToPayg(instanceUuid, s.account);
        return engineHost.sessionMgr.api.changeInstanceToPrepay(instanceUuid, targetChargeType || 'daily', duration || 1, s.account);
      }
    },
    {
      name: 'autodl_add_ssh_key',
      description: 'Add an SSH public key to the logged-in account.',
      inputSchema: { type: 'object', properties: { publicKey: { type: 'string' }, note: { type: 'string' } }, required: ['publicKey'] },
      async run({ publicKey, note }) {
        const s = requireLogin();
        if (!core.validateSshPublicKey(publicKey)) throw new Error('Invalid OpenSSH public key.');
        if (isDebug()) return { ok: true, simulated: true };
        return engineHost.sessionMgr.api.addSshKey(publicKey, note || '', s.account);
      }
    },
    {
      name: 'autodl_delete_ssh_key',
      description: 'Delete an SSH public key by key_id.',
      inputSchema: { type: 'object', properties: { keyId: { type: ['number', 'string'] } }, required: ['keyId'] },
      async run({ keyId }) {
        const s = requireLogin();
        if (isDebug()) return { ok: true, simulated: true, keyId };
        return engineHost.sessionMgr.api.deleteSshKey(keyId, s.account);
      }
    }
  ];

  const readToolMap = new Map(readTools.map(t => [t.name, t]));
  const writeToolMap = new Map(writeTools.map(t => [t.name, t]));

  function publicToolSpec(tool) {
    return {
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema
    };
  }

  function getMeta() {
    return {
      endpointPath: '/mcp',
      readTools: readTools.map(t => t.name),
      writeTools: writeTools.map(t => t.name)
    };
  }

  function onConfigChange(nextCfg) {
    if (!nextCfg?.enabled) sessions.clear();
  }

  async function handleRpcMessage(msg, cfg) {
    if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0') {
      return { jsonrpc: '2.0', id: msg?.id ?? null, error: { code: -32600, message: 'Invalid Request' } };
    }
    const { id, method, params } = msg;
    const isNotification = id === undefined;

    if (method === 'initialize') {
      pruneMap(sessions, SESSION_TTL_MS, MAX_SESSIONS - 1);
      const requested = String(params?.protocolVersion || '');
      const protocolVersion = SUPPORTED_PROTOCOLS.includes(requested) ? requested : '2025-03-26';
      const sid = crypto.randomUUID();
      sessions.set(sid, { createdAt: Date.now() });
      return {
        sessionId: sid,
        response: {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion,
            capabilities: { tools: { listChanged: true } },
            serverInfo: { name: 'autodl-helper-mcp', version: core.SCRIPT_VERSION }
          }
        }
      };
    }

    if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
      return { response: null };
    }

    if (method === 'ping') {
      return { response: { jsonrpc: '2.0', id, result: {} } };
    }

    if (method === 'tools/list') {
      const available = cfg.allowMutations ? [...readTools, ...writeTools] : readTools;
      return { response: { jsonrpc: '2.0', id, result: { tools: available.map(publicToolSpec) } } };
    }

    if (method === 'tools/call') {
      const name = String(params?.name || '');
      const args = params?.arguments && typeof params.arguments === 'object' ? params.arguments : {};
      const readTool = readToolMap.get(name);
      const writeTool = writeToolMap.get(name);
      if (!readTool && !writeTool) {
        return { response: { jsonrpc: '2.0', id, error: { code: -32601, message: `Unknown tool: ${name}` } } };
      }
      if (writeTool && !cfg.allowMutations) {
        await engineHost.logEvent(`MCP blocked mutation tool: ${name}`, 'warn', 'mcp', { tool: name, reason: 'allowMutations=false' });
        return { response: { jsonrpc: '2.0', id, result: errResult(`Mutation tool "${name}" is disabled. Enable "Allow mutations & destructive ops" in the Web UI MCP tab.`) } };
      }
      const tool = readTool || writeTool;
      const t0 = Date.now();
      try {
        const result = await tool.run(args);
        const ms = Date.now() - t0;
        await engineHost.logEvent(`MCP ${name} · OK (${ms}ms)`, writeTool ? (isDebug() ? 'warn' : 'ok') : 'neutral', 'mcp', { tool: name, ms, write: Boolean(writeTool), debug: isDebug() });
        return { response: { jsonrpc: '2.0', id, result: okResult(result) } };
      } catch (err) {
        const ms = Date.now() - t0;
        await engineHost.logEvent(`MCP ${name} · ERR (${ms}ms): ${err?.message || err}`, 'error', 'mcp', { tool: name, ms, write: Boolean(writeTool) });
        return { response: { jsonrpc: '2.0', id, result: errResult(err?.message || String(err)) } };
      }
    }

    if (isNotification) return { response: null };
    return { response: { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } } };
  }

  async function handleRequest(req, res) {
    const method = (req.method || 'GET').toUpperCase();
    // Always enforce Bearer token first (even when AUTH_DISABLED=1)
    if (!auth.verifyMcpBearer(req)) {
      sendRpc(
        res,
        401,
        { jsonrpc: '2.0', id: null, error: { code: -32001, message: 'Unauthorized: invalid or missing Bearer token' } },
        { 'WWW-Authenticate': 'Bearer' }
      );
      return;
    }

    const cfg = storage.loadMcpConfig();
    if (!cfg.enabled) {
      sendRpc(res, 503, { jsonrpc: '2.0', id: null, error: { code: -32002, message: 'MCP server is disabled in the Web UI' } });
      return;
    }

    if (method === 'DELETE') {
      const sid = String(req.headers['mcp-session-id'] || '');
      if (sid) sessions.delete(sid);
      sendRpc(res, 204, null);
      return;
    }

    if (method !== 'POST') {
      sendRpc(res, 405, { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Use POST for Streamable HTTP MCP requests' } }, { Allow: 'POST, DELETE' });
      return;
    }

    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendRpc(res, 400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: err.message } });
      return;
    }

    if (Array.isArray(body)) {
      const results = [];
      let sid = '';
      for (const item of body) {
        const out = await handleRpcMessage(item, cfg);
        if (out.sessionId) sid = out.sessionId;
        if (out.response) results.push(out.response);
      }
      if (!results.length) {
        sendRpc(res, 202, null, sid ? { 'Mcp-Session-Id': sid } : {});
        return;
      }
      sendRpc(res, 200, results, sid ? { 'Mcp-Session-Id': sid } : {});
      return;
    }

    const out = await handleRpcMessage(body, cfg);
    if (!out.response) {
      sendRpc(res, 202, null, out.sessionId ? { 'Mcp-Session-Id': out.sessionId } : {});
      return;
    }
    sendRpc(res, 200, out.response, out.sessionId ? { 'Mcp-Session-Id': out.sessionId } : {});
  }

  return { handleRequest, getMeta, onConfigChange };
}
