import crypto from 'node:crypto';
import os from 'node:os';

const SUPPORTED_PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const MAX_BODY_BYTES = 1024 * 1024;
const AUTODL_ORIGIN = 'https://www.autodl.com';

const SERVER_INSTRUCTIONS = [
  'AutoDL Helper MCP exposes full control parity with the Docker Web UI (excluding admin auth, MCP token/switch settings, and browser-only notifications/themes).',
  'Recommended workflow:',
  '1. Call autodl_status first to check loggedIn, debugMode, and mcp.allowMutations.',
  '2. If logged out, call autodl_login_qr (no args) to get qrContent, ask the user to scan/open it, then poll autodl_login_qr({ uuid }).',
  '3. Progressive parameter discovery (preferred over guessing nested arguments):',
  '   - Creating a new instance task: call autodl_task_wizard step by step ({} -> { regions } -> { regions, gpus } -> { regions, gpus, image }) to inspect live options, stock, specs, quote, and receive ready-to-call createTaskArgs for autodl_create_task.',
  '   - Cloning an instance: call autodl_clone_options({ sourceUuid }) before autodl_clone_instance.',
  '   - Changing an instance image: call autodl_instance_image_options({ instanceUuid, type }) before autodl_change_image.',
  '   - Inspecting allowed operations: check available_actions on each item returned by autodl_list_instances.',
  '4. Create/boot/clone via tasks: autodl_create_task (with startImmediately=true or autodl_run_task), autodl_start_instance, autodl_restart_instance (power off + queue GPU start), or autodl_clone_instance. Immediately call autodl_wait_for_task({ taskId }) to wait efficiently until the background server catches capacity (do NOT just report "queued" and stop, or you risk leaving a newly booted instance billing unnoticed). If autodl_wait_for_task returns status="waiting", call it again or confirm with the user.',
  '5. Connect via SSH: as soon as autodl_wait_for_task returns status="completed" with instanceUuid, call autodl_get_instance_access({ instanceUuid }) to obtain the direct ssh_command and root_password (plus JupyterLab/AutoPanel URLs). Do NOT proactively generate or upload an SSH public key (autodl_add_ssh_key) unless the user explicitly asks for passwordless SSH key login.',
  '6. Maintenance rules: stop an instance first before autodl_reset_system, autodl_save_image, autodl_change_image (automatically calls init afterward), or autodl_change_config. Use preview tools (autodl_check_private_image_name, autodl_preview_disk_change, autodl_preview_billing_payg) before mutating.',
  '7. Safety: when debugMode=true, mutation tools simulate success without billing. autodl_release_instance permanently destroys the instance and data disk.'
].join('\n');

const MCP_PROMPTS = [
  {
    name: 'create_and_run_gpu',
    description: 'Progressive workflow using autodl_task_wizard to pick region/GPU/image/specs, quote price, queue a pay-as-you-go instance, monitor until running, and return direct SSH command + root password.',
    arguments: [
      { name: 'gpu_model', description: 'Preferred GPU model name or keyword (e.g., "RTX 4090")', required: false },
      { name: 'gpu_count', description: 'GPUs per instance (default "1")', required: false },
      { name: 'max_hourly_yuan', description: 'Optional max hourly price per GPU in CNY', required: false }
    ],
    buildMessages(args = {}) {
      const model = args.gpu_model || 'RTX 4090';
      const count = args.gpu_count || '1';
      const maxPrice = args.max_hourly_yuan ? ` (max ¥${args.max_hourly_yuan}/GPU/h)` : '';
      return [{
        role: 'user',
        content: {
          type: 'text',
          text: [
            `Help me rent ${count}× ${model}${maxPrice} on AutoDL:`,
            '1. Call autodl_status to confirm login state, debugMode, and whether mutations are enabled.',
            `2. Call autodl_ranking(query="${model}", onlyInStock=false) to compare regions and pricing.`,
            '3. Use autodl_task_wizard progressively: first {} (list regions) -> { regions } (list GPUs) -> { regions, gpus, imageType: "base" } (list compatible images) -> { regions, gpus, image, gpuCount } (live specs, quote, and exact createTaskArgs).',
            '4. Show me the exact hourly price and specs, and ask for confirmation before calling autodl_create_task(..., startImmediately=true) if debugMode is false.',
            '5. Call autodl_wait_for_task(taskId=..., timeoutSeconds=120) so you wake up immediately when the server grabs the GPU (existing/clone tasks auto-remove on success, and autodl_wait_for_task detects their instanceUuid from events). If it returns status="waiting", call it again or ask me whether to keep waiting.',
            '6. Call autodl_get_instance_access(instanceUuid=...) and give me the direct ssh_command and root_password. Do NOT generate or add an SSH public key (autodl_add_ssh_key) unless I explicitly ask for passwordless login.'
          ].join('\n')
        }
      }];
    }
  },
  {
    name: 'clone_instance',
    description: 'Inspect source instance clone options via autodl_clone_options and queue a clone-and-start task with optional target GPU/spec overrides.',
    arguments: [
      { name: 'source_uuid', description: 'Source instance UUID to clone', required: true },
      { name: 'target_gpu', description: 'Optional target GPU model override', required: false }
    ],
    buildMessages(args = {}) {
      const src = args.source_uuid || '<SOURCE_UUID>';
      const target = args.target_gpu ? ` targeting GPU "${args.target_gpu}"` : ' keeping source configuration';
      return [{
        role: 'user',
        content: {
          type: 'text',
          text: [
            `Clone AutoDL instance ${src}${target}:`,
            `1. Call autodl_clone_options(sourceUuid="${src}") to inspect source snapshot, region, compatible GPUs, live host specs, and ready-to-use clone args.`,
            '2. If overriding target GPU/specs, re-call autodl_clone_options with targetGpus/gpuCount to inspect matching host specs.',
            `3. Call autodl_clone_instance(sourceUuid="${src}", targetFilters=...) and then immediately call autodl_wait_for_task(taskId=queuedTaskId) until status="completed" (returns the cloned instanceUuid even though clone tasks auto-remove from the queue).`
          ].join('\n')
        }
      }];
    }
  },
  {
    name: 'instance_maintenance',
    description: 'Safely run maintenance checks and operations (monitor, reimage, resize disk, change GPU count, switch billing, or copy files).',
    arguments: [
      { name: 'instance_uuid', description: 'Target instance UUID', required: true },
      { name: 'action', description: 'Requested operation (e.g., "save_image", "change_image", "resize_disk", "change_config", "switch_billing", "copy_files")', required: true }
    ],
    buildMessages(args = {}) {
      const uuid = args.instance_uuid || '<INSTANCE_UUID>';
      const action = args.action || 'inspect';
      return [{
        role: 'user',
        content: {
          type: 'text',
          text: [
            `Perform maintenance action "${action}" on AutoDL instance ${uuid}:`,
            '1. Call autodl_status and autodl_list_instances to check current status, available_actions, charge_type, timed_shutdown_at, and debugMode.',
            '2. Run relevant read-only discovery/preview tools first (autodl_instance_image_options, autodl_instance_monitor, autodl_check_private_image_name, autodl_preview_disk_change, autodl_preview_billing_payg, or autodl_list_copy_targets).',
            '3. Ensure the instance is stopped if required (reset_system, save_image, change_image, change_config).',
            '4. Execute the matching mutation tool (note autodl_change_image automatically calls init afterward) and report the result.'
          ].join('\n')
        }
      }];
    }
  },
  {
    name: 'release_instance_safely',
    description: 'Verify instance status and optionally back up image/data before permanently releasing an instance.',
    arguments: [
      { name: 'instance_uuid', description: 'Instance UUID to release', required: true }
    ],
    buildMessages(args = {}) {
      const uuid = args.instance_uuid || '<INSTANCE_UUID>';
      return [{
        role: 'user',
        content: {
          type: 'text',
          text: [
            `Prepare to permanently release AutoDL instance ${uuid}:`,
            '1. Call autodl_status and autodl_list_instances to display the instance name, GPU, region, status, disk size, and hourly price.',
            '2. Ask me whether I want to save a private image (autodl_save_image) or copy files (autodl_start_file_transfer) first.',
            `3. Only after explicit confirmation, call autodl_release_instance(instanceUuid="${uuid}", confirmUuid="${uuid}").`
          ].join('\n')
        }
      }];
    }
  }
];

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

const IMAGE_INPUT_SCHEMA = {
  type: 'object',
  description: 'Image descriptor matching Web UI. Base/private need { type, uuid }. Community adds { image_id }. App adds { image_id, app_name, version_id, version }.',
  properties: {
    type: { type: 'string', enum: ['base', 'private', 'community', 'app'] },
    uuid: { type: 'string' },
    name: { type: 'string' },
    image_id: { type: 'number' },
    app_name: { type: 'string' },
    version_id: { type: 'number' },
    version: { type: 'string' },
    chip_corp: { type: 'string' },
    cpu_arch: { type: 'string' },
    cuda: { type: 'string' }
  },
  required: ['type', 'uuid']
};

const DRIVER_INPUT_SCHEMA = {
  type: 'object',
  description: 'Driver filter: { mode: "any" } or { mode: "minimum", value: "535" } or { mode: "exact", value: "535.129.03,550.54.14" }.',
  properties: {
    mode: { type: 'string', enum: ['any', 'minimum', 'exact'] },
    value: { type: 'string' }
  },
  required: ['mode']
};

const REGION_INPUT_SCHEMA = {
  type: 'object',
  description: 'Region group returned by autodl_list_regions.',
  properties: {
    id: { type: 'string' },
    name: { type: 'string' },
    signs: { type: 'array', items: { type: 'string' } }
  },
  required: ['name', 'signs']
};

const CLONE_FILTER_SCHEMA = {
  type: ['object', 'null'],
  description: 'Optional target override filters for clone task (null keeps source config). Region, image, and source disk size are inherited from source.',
  properties: {
    gpus: { type: 'array', items: { type: 'string' } },
    gpuCount: { type: 'number', minimum: 1 },
    driver: DRIVER_INPUT_SCHEMA,
    minExpandGb: { type: 'number', minimum: 0 },
    expandGb: { type: 'number', minimum: 0 },
    minMemoryGb: { type: 'number', minimum: 0 }
  },
  required: ['gpus', 'gpuCount', 'driver', 'minExpandGb', 'expandGb']
};

export function createMcpServer({ core, storage, auth, engineHost }) {
  const GiB = core.GiB || (1024 ** 3);
  const MIN_INTERVAL = core.MIN_INTERVAL_SECONDS || 5;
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
    if (!s.token || !s.account) {
      throw new Error('AutoDL account is not logged in. Call autodl_login_qr or sign in via the Web UI.');
    }
    return s;
  }

  function isDebug() {
    return Boolean(engineHost.read().settings?.debugMode);
  }

  function computeAvailableActions(card) {
    const actions = [];
    if (card.isRunning && card.startMode === 'gpu') actions.push('power_off', 'restart');
    else if (card.isShutdown || (card.isRunning && card.startMode === 'non_gpu')) {
      actions.push('power_on_gpu');
      if (card.isShutdown && card.chargeType === 'payg') actions.push('power_on_non_gpu');
    } else if (card.isRunning) actions.push('restart');
    if (card.isRunning) actions.push('get_instance_access');
    actions.push('clone', 'rename', 'set_ssh_pwd', 'set_timed_shutdown', 'monitor', 'copy_files', 'resize_disk');
    if (card.isShutdown) {
      actions.push('save_image', 'change_image', 'reset_system');
      if (card.chargeType === 'payg') actions.push('change_config');
    }
    if (card.chargeType === 'payg') {
      if (!card.timedShutdownAt) actions.push('switch_billing_prepay');
    } else {
      actions.push('preview_billing_payg', 'switch_billing_payg');
    }
    actions.push('release');
    return actions;
  }

  function sanitizeInstanceCard(card, raw) {
    const host = card.ssh?.host || '';
    const port = card.ssh?.port || 0;
    const allowedGpuCounts = card.isShutdown && card.chargeType === 'payg'
      ? [1, 2, 3, 4, 5, 6, 7, 8].filter(n => n !== card.gpuCount)
      : [];
    return {
      uuid: card.uuid,
      name: card.name,
      machine_id: card.machineId,
      region_sign: card.regionSign,
      region_label: card.regionLabel,
      status: card.status,
      status_label: core.formatInstanceStatus(card.status),
      tone: card.tone,
      start_mode: card.startMode,
      is_running: card.isRunning,
      is_shutdown: card.isShutdown,
      is_mock: card.isMock,
      charge_type: card.chargeType,
      hourly_yuan: card.hourlyMilli != null && card.hourlyMilli > 0 ? Number((card.hourlyMilli / 1000).toFixed(4)) : null,
      gpu_name: card.gpuLabel,
      gpu_count: card.gpuCount,
      cpu_limit: card.cpuLimit,
      mem_limit_gb: card.memLimitGb,
      data_disk_expand_gb: card.dataExpandGb,
      disk_health: card.diskHealth,
      oom_killed: card.oomKilled,
      driver_version: raw?.driver_version || '',
      cuda_version: raw?.cuda_version || '',
      timed_shutdown_at: card.timedShutdownAt || null,
      expired_at: card.expiredAt || null,
      usage: card.usage,
      ssh_host: host,
      ssh_port: port,
      ssh_command_no_pwd: host && port ? `ssh -p ${port} root@${host}` : '',
      has_ssh_password: Boolean(card.ssh?.password),
      has_auto_panel: Boolean(card.services?.hasAutoPanel),
      service_6006_url: card.services?.service6006Url || '',
      service_6008_url: card.services?.service6008Url || '',
      available_actions: computeAvailableActions(card),
      ...(allowedGpuCounts.length ? { change_config_allowed_gpu_counts: allowedGpuCounts } : {})
    };
  }

  async function resolveRegionsInput(regionsInput, account) {
    if (!Array.isArray(regionsInput) || !regionsInput.length) return [];
    const needsLookup = regionsInput.some(r => typeof r === 'string' || !Array.isArray(r?.signs) || !r.signs.length);
    if (!needsLookup) return regionsInput;
    const rawRows = await engineHost.sessionMgr.api.regions(account);
    const grouped = core.groupRegions(Array.isArray(rawRows) ? rawRows : []);
    const resolved = [];
    const seen = new Set();
    for (const item of regionsInput) {
      if (item && typeof item === 'object' && Array.isArray(item.signs) && item.signs.length && item.name) {
        const k = item.id || item.name;
        if (!seen.has(k)) { seen.add(k); resolved.push(item); }
        continue;
      }
      const key = String(typeof item === 'string' ? item : (item?.id || item?.name || '')).trim();
      const hit = grouped.find(g => g.id === key || g.name === key || g.signs.includes(key));
      if (!hit) {
        throw new Error(`Unknown region "${key}". Available regions: ${grouped.map(g => `${g.name} (${g.signs.join(',')})`).join(', ')}`);
      }
      if (!seen.has(hit.id)) { seen.add(hit.id); resolved.push(hit); }
    }
    return resolved;
  }

  async function loadImagesNormalized({ type = 'base', keyword = '', pageIndex = 1, pageSize = 24, chipCorp = 'nvidia', cpuArch = 'x86', filterArch = false, limit = 80, account }) {
    if (type === 'community' || type === 'app') {
      const kw = String(keyword || '').trim();
      const pIdx = Math.max(1, Math.floor(Number(pageIndex) || 1));
      const pSize = Math.min(50, Math.max(1, Math.floor(Number(pageSize) || 24)));
      const data = type === 'community'
        ? (kw ? await engineHost.sessionMgr.api.searchCgImages(kw, account, pIdx, pSize) : await engineHost.sessionMgr.api.popularCgImages(account))
        : (kw ? await engineHost.sessionMgr.api.searchCgApps(kw, account, pIdx, pSize) : await engineHost.sessionMgr.api.popularCgApps(account));
      const list = Array.isArray(data?.list) ? data.list : (Array.isArray(data) ? data : []);
      const images = list.map(it => {
        const versions = (Array.isArray(it?.version_info) ? it.version_info : []).filter(v =>
          (!filterArch || !v.chip_corp || v.chip_corp === chipCorp) &&
          (!filterArch || !v.cpu_arch || v.cpu_arch === cpuArch)
        );
        if (type === 'community') {
          const imageId = Number(it.image_id) || 0;
          return {
            type: 'community', uuid: it.uuid, image_id: imageId, name: it.name || it.uuid, versions,
            imageArg: { type: 'community', uuid: it.uuid, name: it.name || it.uuid, image_id: imageId }
          };
        }
        const imageId = Number(it.id) || 0;
        const firstVer = versions[0] || {};
        return {
          type: 'app', uuid: it.uuid, image_id: imageId, app_name: it.name || it.uuid, versions,
          imageArg: {
            type: 'app', uuid: it.uuid, name: it.name || it.uuid, app_name: it.name || it.uuid,
            image_id: imageId, version_id: Number(firstVer.id) || 0, version: String(firstVer.image_version || '')
          }
        };
      });
      return { type, count: images.length, total: data?.result_total ?? images.length, images };
    }
    const apiPath = type === 'private' ? '/api/v1/image/private/get' : '/api/v1/image/all';
    const data = await engineHost.sessionMgr.api.call(apiPath, { chip_corp: [chipCorp], cpu_arch: [cpuArch] }, account);
    if (type === 'private') {
      const rows = Array.isArray(data) ? data : [];
      const images = rows.map(i => {
        const imgObj = { type: 'private', uuid: i.image_uuid, name: i.name || i.image_uuid, chip_corp: i.chip_corp, cpu_arch: i.cpu_arch, cuda: i.cuda_v };
        return { ...imgObj, imageArg: imgObj };
      });
      return { type, count: images.length, images };
    }
    const lim = Math.min(500, Math.max(1, Math.floor(Number(limit) || 80)));
    const flat = core.flattenImages(Array.isArray(data) ? data : []);
    return {
      type, total: flat.length, count: Math.min(lim, flat.length),
      images: flat.slice(0, lim).map(i => ({ ...i, imageArg: i }))
    };
  }

  async function fetchCombinedInstances(account) {
    const settings = core.normalizeSettings(engineHost.read().settings);
    const liveRows = await engineHost.sessionMgr.api.instances(account);
    const rows = Array.isArray(liveRows) ? [...liveRows] : [];
    if (settings.debugMode && settings.debugMockInstances) {
      let regionRows = [];
      try { regionRows = await engineHost.sessionMgr.api.regions(account); } catch {}
      const mocks = core.buildDebugMockInstances(regionRows);
      for (const m of mocks) {
        if (!rows.some(r => r?.uuid === m.uuid)) rows.push(m);
      }
    }
    const rawByUuid = new Map(rows.map(r => [r.uuid, r]));
    const cards = rows.map(r => core.formatInstanceCardData(r));
    return { rows, rawByUuid, cards };
  }

  async function requireInstanceCard(instanceUuid, account) {
    const uuid = String(instanceUuid || '').trim();
    if (!uuid) throw new Error('instanceUuid is required');
    const { rawByUuid, cards } = await fetchCombinedInstances(account);
    const card = cards.find(c => c.uuid === uuid);
    if (!card) throw new Error(`Instance not found: ${uuid}`);
    return { card, raw: rawByUuid.get(uuid) };
  }

  function normalizeTaskConfigInput(args = {}) {
    const drv = args.driver && typeof args.driver === 'object'
      ? { mode: args.driver.mode || 'any', value: String(args.driver.value || '') }
      : { mode: 'any', value: '' };
    const cfg = {
      regions: args.regions,
      gpus: args.gpus,
      gpuCount: Math.max(1, Math.floor(Number(args.gpuCount) || 1)),
      image: args.image,
      expandGb: Math.max(0, Number(args.expandGb) || 0),
      minExpandGb: Math.max(0, Number(args.minExpandGb) || 0),
      minMemoryGb: Math.max(0, Number(args.minMemoryGb) || 0),
      minCpuCores: Math.max(0, Number(args.minCpuCores) || 0),
      minCpuPerGpu: Math.max(0, Number(args.minCpuPerGpu) || 0),
      minGpuPriceYuan: Math.max(0, Number(args.minGpuPriceYuan) || 0),
      maxGpuPriceYuan: Math.max(0, Number(args.maxGpuPriceYuan) || 0),
      driver: drv
    };
    core.validateNew(cfg);
    return cfg;
  }

  function normalizeCloneFiltersInput(targetFilters) {
    if (targetFilters === undefined || targetFilters === null) return null;
    if (typeof targetFilters !== 'object') throw new Error('targetFilters must be an object or null');
    const clean = {
      gpus: [...(Array.isArray(targetFilters.gpus) ? targetFilters.gpus : [])],
      gpuCount: Number(targetFilters.gpuCount),
      driver: targetFilters.driver && typeof targetFilters.driver === 'object'
        ? { mode: targetFilters.driver.mode || 'any', value: String(targetFilters.driver.value || '') }
        : { mode: 'any', value: '' },
      minExpandGb: Number(targetFilters.minExpandGb ?? 0),
      expandGb: Number(targetFilters.expandGb ?? 0),
      minMemoryGb: Number(targetFilters.minMemoryGb ?? 0)
    };
    core.validateNew({ ...clean, regions: [{ id: 'src', name: 'src', signs: ['src'] }], image: { uuid: 'source-instance' } });
    return clean;
  }

  const readTools = [
    {
      name: 'autodl_status',
      description: 'Get AutoDL Helper server status, version, AutoDL login state, debug mode flags, MCP access level, and task queue counts.',
      inputSchema: { type: 'object', properties: {} },
      async run() {
        const s = engineHost.sessionMgr.getPublicSession();
        const st = engineHost.read();
        const cfg = storage.loadMcpConfig();
        const settings = core.normalizeSettings(st.settings);
        const allTasks = Array.isArray(st.tasks) ? st.tasks : [];
        const tasks = s.rawAccount ? allTasks.filter(t => t?.account === s.rawAccount) : allTasks;
        return {
          version: core.SCRIPT_VERSION,
          channel: core.CHANNEL,
          loggedIn: s.loggedIn,
          account: s.account,
          debugMode: settings.debugMode,
          debugMockStock: settings.debugMockStock,
          debugMockInstances: settings.debugMockInstances,
          mcp: { enabled: cfg.enabled, allowMutations: cfg.allowMutations },
          tasks: {
            total: tasks.length,
            allAccountsTotal: allTasks.length,
            active: tasks.filter(t => t?.status === 'active').length,
            reconciling: tasks.filter(t => Boolean(t?.intent)).length,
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
      name: 'autodl_login_qr',
      description: 'Start WeChat QR login (returns uuid and qrContent URL like http://weixin.qq.com/q/...) or pass uuid (with optional waitSeconds 0-120) to wait/poll until login completes. Users can also scan the QR image on the Web UI.',
      inputSchema: {
        type: 'object',
        properties: {
          uuid: { type: 'string', description: 'Optional uuid from a previous autodl_login_qr call to poll login completion.' },
          waitSeconds: { type: 'number', minimum: 0, maximum: 120, description: 'When polling with uuid, wait up to this many seconds (polls every 2s) so login completes immediately after scan (default 0).' }
        }
      },
      async run(args = {}, ctx = {}) {
        const curSess = engineHost.sessionMgr.getSession();
        const cfg = storage.loadMcpConfig();
        if (curSess.token && curSess.account && !cfg.allowMutations) {
          throw new Error('Already logged in to AutoDL. Enable "Allow mutations & destructive ops" in the Web UI MCP tab before switching accounts.');
        }
        pruneMap(wxUsersByUuid, WX_TTL_MS, 64);
        if (args.uuid) {
          const uuid = String(args.uuid).trim();
          const waitSec = Math.min(120, Math.max(0, Number(args.waitSeconds) || 0));
          const deadline = Date.now() + waitSec * 1000;
          const signal = ctx?.signal || null;
          while (true) {
            const res = await engineHost.sessionMgr.api.wxLoginPoll(uuid, '');
            if (res?.user) wxUsersByUuid.set(uuid, { user: res.user, at: Date.now() });
            if (res && typeof res.ticket === 'string' && res.ticket.trim()) {
              const { token } = await engineHost.sessionMgr.api.wxPassport(res.ticket.trim(), {});
              let userObj = wxUsersByUuid.get(uuid)?.user || null;
              wxUsersByUuid.delete(uuid);
              if (!userObj || !(userObj.id || userObj.uuid)) {
                try {
                  const r = await globalThis.fetch(`${AUTODL_ORIGIN}/api/v1/user/detail`, {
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
            if (Date.now() >= deadline || signal?.aborted) {
              return {
                status: 'waiting',
                uuid,
                hint: 'Not scanned yet. Ask the user to open qrContent in WeChat (or scan the QR image in the Web UI), then call autodl_login_qr({ uuid, waitSeconds: 60 }).'
              };
            }
            await new Promise(resolve => {
              const t = setTimeout(resolve, Math.min(2000, Math.max(100, deadline - Date.now())));
              if (signal) signal.addEventListener('abort', () => { clearTimeout(t); resolve(); }, { once: true });
            });
          }
        }
        const qr = await engineHost.sessionMgr.api.wxLoginStart();
        return {
          status: 'waiting',
          ...qr,
          hint: 'Share qrContent with the user (or ask them to scan the QR image in the Web UI Profile tab), then call autodl_login_qr({ uuid, waitSeconds: 60 }).'
        };
      }
    },
    {
      name: 'autodl_ranking',
      description: 'Query live GPU performance ranking merged with AutoDL market stock and hourly pay-as-you-go pricing (defaults to top 15 results to keep context compact).',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Optional model/region/arch filter keyword (e.g., "4090").' },
          onlyInStock: { type: 'boolean', description: 'Only return models with idle bookable GPUs.' },
          vram: { type: 'string', enum: ['all', 'gte48', '20to32', 'lte16'] },
          region: { type: 'string', description: 'Region display name or "all".' },
          tag: { type: 'string', description: 'Machine tag or "all".' },
          priceMode: { type: 'string', enum: ['normal', 'member'] },
          limit: { type: 'number', minimum: 1, maximum: 100, description: 'Max models to return (default 15).' }
        }
      },
      async run(args = {}) {
        const res = await engineHost.getRanking(args);
        const lim = Math.min(100, Math.max(1, Math.floor(Number(args.limit) || 15)));
        const allItems = Array.isArray(res.items) ? res.items : [];
        return {
          ...res,
          returned: Math.min(lim, allItems.length),
          truncated: allItems.length > lim,
          items: allItems.slice(0, lim)
        };
      }
    },
    {
      name: 'autodl_list_regions',
      description: 'Low-level region catalog (prefer autodl_task_wizard when creating a task). Lists visible AutoDL region groups and optional machine tags.',
      inputSchema: {
        type: 'object',
        properties: {
          includeTags: { type: 'boolean', description: 'Include machine tag catalog (default true).' }
        }
      },
      async run(args = {}) {
        const s = requireLogin();
        const [rows, tags] = await Promise.all([
          engineHost.sessionMgr.api.regions(s.account),
          args.includeTags === false ? Promise.resolve([]) : engineHost.sessionMgr.api.machineTags(s.account).catch(() => [])
        ]);
        return {
          regions: core.groupRegions(Array.isArray(rows) ? rows : []),
          tags: Array.isArray(tags) ? tags : []
        };
      }
    },
    {
      name: 'autodl_list_gpus',
      description: 'List GPU models available in the specified region signs (including temporarily out-of-stock models for monitoring), with chip_corp and cpu_arch.',
      inputSchema: {
        type: 'object',
        properties: {
          regionSigns: { type: 'array', items: { type: 'string' }, description: 'Region signs from autodl_list_regions (e.g., ["west-B"]).' }
        },
        required: ['regionSigns']
      },
      async run(args = {}) {
        const s = requireLogin();
        const signs = [...new Set((args.regionSigns || []).filter(Boolean))];
        if (!signs.length) throw new Error('regionSigns must not be empty');
        const [regional, catalog] = await Promise.all([
          engineHost.sessionMgr.api.regionGpuTypes(signs, s.account),
          engineHost.sessionMgr.api.call('/api/v1/machine/gpu_type', undefined, s.account)
        ]);
        const options = core.regionalGpuOptions(Array.isArray(regional) ? regional : [], Array.isArray(catalog) ? catalog : []);
        return { count: options.length, gpus: options };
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
      name: 'autodl_list_images',
      description: 'List images across all 4 Web UI types: official base, private, community (CodeWithGPU images), and app (CodeWithGPU apps).',
      inputSchema: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: ['base', 'private', 'community', 'app'], description: 'Image source type (default "base").' },
          keyword: { type: 'string', description: 'Search keyword for community or app images (omit for popular list).' },
          pageIndex: { type: 'number', minimum: 1, description: 'Page index for community/app search (default 1).' },
          pageSize: { type: 'number', minimum: 1, maximum: 50, description: 'Page size for community/app search (default 24).' },
          chipCorp: { type: 'string', description: 'Filter chip_corp (default "nvidia").' },
          cpuArch: { type: 'string', description: 'Filter cpu_arch (default "x86").' },
          limit: { type: 'number', minimum: 1, maximum: 500, description: 'Max base images returned (default 80).' }
        }
      },
      async run(args = {}) {
        const s = requireLogin();
        return loadImagesNormalized({
          type: args.type || 'base',
          keyword: args.keyword || '',
          pageIndex: args.pageIndex || 1,
          pageSize: args.pageSize || 24,
          chipCorp: args.chipCorp || 'nvidia',
          cpuArch: args.cpuArch || 'x86',
          filterArch: Boolean(args.chipCorp || args.cpuArch),
          limit: args.limit || 80,
          account: s.account
        });
      }
    },
    {
      name: 'autodl_task_wizard',
      description: 'Progressive 4-step interactive builder for autodl_create_task (mirrors the Web UI Create Task flow). Call with {} -> step 1 (regions); { regions } -> step 2 (GPUs); { regions, gpus } -> step 3 (compatible images); { regions, gpus, image } -> step 4 (live specs, quote, and copy-paste createTaskArgs).',
      inputSchema: {
        type: 'object',
        properties: {
          regions: { type: 'array', description: 'Region names/signs (e.g., ["西北B区"]) or objects from step 1.', items: { type: ['string', 'object'] } },
          gpus: { type: 'array', items: { type: 'string' }, description: 'GPU names chosen from step 2 (e.g., ["RTX 4090"]).' },
          imageType: { type: 'string', enum: ['base', 'private', 'community', 'app'], description: 'Image source to browse in step 3 (default "base").' },
          imageKeyword: { type: 'string', description: 'Optional search keyword for community/app images in step 3.' },
          image: IMAGE_INPUT_SCHEMA,
          imageUuid: { type: 'string', description: 'Shortcut base/private image UUID (combined with imageType).' },
          gpuCount: { type: 'number', minimum: 1 },
          expandGb: { type: 'number', minimum: 0 },
          minExpandGb: { type: 'number', minimum: 0 },
          minMemoryGb: { type: 'number', minimum: 0 },
          minCpuCores: { type: 'number', minimum: 0 },
          minCpuPerGpu: { type: 'number', minimum: 0 },
          minGpuPriceYuan: { type: 'number', minimum: 0 },
          maxGpuPriceYuan: { type: 'number', minimum: 0 },
          driver: DRIVER_INPUT_SCHEMA,
          priceMode: { type: 'string', enum: ['normal', 'member'] },
          name: { type: 'string' },
          startImmediately: { type: 'boolean' },
          repeatCount: { type: 'number', minimum: 1, maximum: 99 }
        }
      },
      async run(args = {}) {
        const s = requireLogin();
        // Step 1: pick regions
        if (!Array.isArray(args.regions) || !args.regions.length) {
          const rawRows = await engineHost.sessionMgr.api.regions(s.account);
          const regions = core.groupRegions(Array.isArray(rawRows) ? rawRows : []);
          return {
            step: 1,
            readyToCreate: false,
            nextRequired: 'regions',
            hint: 'Pass selected region name(s) or sign(s) back to autodl_task_wizard to list available GPUs.',
            regions,
            exampleNextCall: regions[0] ? { regions: [regions[0].name] } : null
          };
        }
        const resolvedRegions = await resolveRegionsInput(args.regions, s.account);
        const signs = [...new Set(resolvedRegions.flatMap(r => r.signs))];
        const [regional, catalog] = await Promise.all([
          engineHost.sessionMgr.api.regionGpuTypes(signs, s.account),
          engineHost.sessionMgr.api.call('/api/v1/machine/gpu_type', undefined, s.account)
        ]);
        const gpuOptions = core.regionalGpuOptions(Array.isArray(regional) ? regional : [], Array.isArray(catalog) ? catalog : []);

        // Step 2: pick GPUs
        if (!Array.isArray(args.gpus) || !args.gpus.length) {
          return {
            step: 2,
            readyToCreate: false,
            nextRequired: 'gpus',
            hint: 'Pass selected GPU name(s) back to autodl_task_wizard to list compatible images.',
            resolvedRegions,
            gpus: gpuOptions,
            exampleNextCall: gpuOptions[0] ? { regions: resolvedRegions.map(r => r.name), gpus: [gpuOptions[0].name] } : null
          };
        }
        const matchedGpus = args.gpus.map(g => gpuOptions.find(opt => opt.name === g)).filter(Boolean);
        const archSet = new Set(matchedGpus.filter(g => g.chip_corp && g.cpu_arch).map(g => `${g.chip_corp}/${g.cpu_arch}`));
        if (archSet.size > 1) {
          throw new Error('Selected GPUs mix different chip_corp/cpu_arch architectures. Choose GPUs sharing the same architecture.');
        }
        const archRef = matchedGpus.find(g => g.chip_corp && g.cpu_arch) || { chip_corp: 'nvidia', cpu_arch: 'x86' };

        // Step 3: pick image
        const imgType = args.imageType || 'base';
        const resolvedImage = args.image && typeof args.image === 'object' && args.image.uuid
          ? args.image
          : (args.imageUuid ? { type: imgType === 'private' ? 'private' : 'base', uuid: args.imageUuid, name: args.imageUuid } : null);
        if (!resolvedImage) {
          const imgList = await loadImagesNormalized({
            type: imgType,
            keyword: args.imageKeyword || '',
            chipCorp: archRef.chip_corp,
            cpuArch: archRef.cpu_arch,
            filterArch: true,
            limit: 40,
            account: s.account
          });
          return {
            step: 3,
            readyToCreate: false,
            nextRequired: 'image',
            hint: 'Pass one item.imageArg from images back to autodl_task_wizard (or change imageType to "private"/"community"/"app" and optionally imageKeyword) to view live specs and quote.',
            resolvedRegions,
            resolvedGpus: matchedGpus.length ? matchedGpus : args.gpus,
            arch: { chip_corp: archRef.chip_corp, cpu_arch: archRef.cpu_arch },
            ...imgList,
            exampleNextCall: imgList.images[0]
              ? { regions: resolvedRegions.map(r => r.name), gpus: args.gpus, image: imgList.images[0].imageArg, gpuCount: 1 }
              : null
          };
        }

        // Step 4: specs, quote, and copy-paste createTaskArgs
        const gpuCount = Math.max(1, Math.floor(Number(args.gpuCount) || 1));
        const rows = await engineHost.sessionMgr.api.marketMachines(signs, s.account, 500, 4, args.gpus);
        const specs = core.extractSpecOptions(rows, { gpuCount, priceMode: args.priceMode || 'normal' });
        const idleTarget = rows.find(m => Number(m.gpu_idle_num) >= gpuCount) || null;
        const inStock = Boolean(idleTarget);
        const target = idleTarget || rows[0] || null;
        let quote = null;
        let quoteError = null;
        if (target) {
          try {
            const q = await engineHost.sessionMgr.api.quote({
              account: s.account,
              marker: 'ADLH-QUOTE',
              config: { gpuCount, expandGb: Math.max(0, Number(args.expandGb) || 0), image: resolvedImage }
            }, target);
            quote = {
              regionSign: target.region_sign,
              gpuName: target.gpu_name,
              ...q,
              gpuHourlyYuan: Number((q.gpuHourlyMilli / 1000).toFixed(4)),
              diskDailyYuan: Number((q.diskDailyMilli / 1000).toFixed(4))
            };
          } catch (err) {
            quoteError = err?.message || String(err);
          }
        }
        const suggestedMaxGpuPriceYuan = quote?.gpuHourlyYuan
          ? Number((quote.gpuHourlyYuan / gpuCount).toFixed(3))
          : null;
        const createTaskArgs = {
          ...(args.name ? { name: args.name } : {}),
          regions: resolvedRegions,
          gpus: args.gpus,
          gpuCount,
          image: resolvedImage,
          expandGb: Math.max(0, Number(args.expandGb) || 0),
          minExpandGb: Math.max(0, Number(args.minExpandGb) || 0),
          minMemoryGb: Math.max(0, Number(args.minMemoryGb) || 0),
          minCpuCores: Math.max(0, Number(args.minCpuCores) || 0),
          minCpuPerGpu: Math.max(0, Number(args.minCpuPerGpu) || 0),
          minGpuPriceYuan: Math.max(0, Number(args.minGpuPriceYuan) || 0),
          maxGpuPriceYuan: Math.max(0, Number(args.maxGpuPriceYuan) || 0),
          driver: args.driver && typeof args.driver === 'object' ? args.driver : { mode: 'any', value: '' },
          startImmediately: Boolean(args.startImmediately),
          repeatCount: args.repeatCount ? Math.floor(Number(args.repeatCount)) : 1
        };
        return {
          step: 4,
          inStock,
          stockStatus: inStock ? 'in_stock' : 'out_of_stock',
          readyToCreate: !quoteError,
          quoteError,
          suggestedMaxGpuPriceYuan,
          nextRequired: quoteError ? 'fix_quote_error' : 'confirm_and_call_autodl_create_task',
          hint: quoteError
            ? `Quote preview failed: ${quoteError}. Fix compatibility, balance, or image selection before creating.`
            : inStock
              ? 'Confirm price/specs with user (consider setting maxGpuPriceYuan from suggestedMaxGpuPriceYuan to prevent price spikes), then call autodl_create_task with createTaskArgs.'
              : 'Currently out of stock. You can still call autodl_create_task(..., startImmediately=true) to monitor 24/7 until capacity appears, then call autodl_wait_for_task.',
          hostCount: rows.length,
          specs,
          quote,
          createTaskArgs
        };
      }
    },
    {
      name: 'autodl_clone_options',
      description: 'Progressive helper for autodl_clone_instance. Inspects source snapshot, region, compatible target GPUs, live host specs, and warns if cloning will automatically power off a running source instance.',
      inputSchema: {
        type: 'object',
        properties: {
          sourceUuid: { type: 'string' },
          targetGpus: { type: 'array', items: { type: 'string' }, description: 'Optional override GPU list to inspect specs for.' },
          gpuCount: { type: 'number', minimum: 1 },
          priceMode: { type: 'string', enum: ['normal', 'member'] }
        },
        required: ['sourceUuid']
      },
      async run({ sourceUuid, targetGpus, gpuCount, priceMode }) {
        const s = requireLogin();
        const { card, raw } = await requireInstanceCard(sourceUuid, s.account);
        const snap = card.isMock && isDebug()
          ? core.buildDebugMockSnapshot(raw)
          : await engineHost.sessionMgr.api.snapshot(card.uuid, s.account);
        const regionRows = await engineHost.sessionMgr.api.regions(s.account);
        const regionGroup = core.groupRegions(Array.isArray(regionRows) ? regionRows : []).find(r => r.signs.includes(card.regionSign));
        if (!regionGroup) throw new Error(`Region "${card.regionSign}" not found in visible regions.`);
        const [regional, catalog] = await Promise.all([
          engineHost.sessionMgr.api.regionGpuTypes(regionGroup.signs, s.account),
          engineHost.sessionMgr.api.call('/api/v1/machine/gpu_type', undefined, s.account)
        ]);
        const compatibleGpus = core.regionalGpuOptions(Array.isArray(regional) ? regional : [], Array.isArray(catalog) ? catalog : [])
          .filter(g => (!snap?.image?.chip_corp || g.chip_corp === snap.image.chip_corp) && (!snap?.image?.cpu_arch || g.cpu_arch === snap.image.cpu_arch));
        const gpusToCheck = Array.isArray(targetGpus) && targetGpus.length ? targetGpus : [snap?.machine_info_snapshot?.gpu_name || card.gpuLabel];
        const count = Math.max(1, Math.floor(Number(gpuCount) || card.gpuCount || 1));
        const rows = await engineHost.sessionMgr.api.marketMachines(regionGroup.signs, s.account, 500, 4, gpusToCheck);
        const specs = core.extractSpecOptions(rows, { gpuCount: count, priceMode: priceMode || 'normal' });
        return {
          source: {
            uuid: card.uuid,
            name: card.name,
            isRunning: card.isRunning,
            gpu: snap?.machine_info_snapshot?.gpu_name || card.gpuLabel,
            gpuCount: card.gpuCount,
            dataExpandGb: card.dataExpandGb,
            image: snap?.image || null
          },
          willPowerOffSource: card.isRunning,
          warning: card.isRunning
            ? 'Cloning will AUTOMATICALLY POWER OFF the running source instance before copying its data disk. Confirm with the user before calling autodl_clone_instance.'
            : 'Target expanded data disk size will automatically be at least as large as the source instance disk.',
          region: regionGroup,
          compatibleGpus,
          hostCount: rows.length,
          specs,
          keepSourceArgs: { sourceUuid: card.uuid, targetFilters: null },
          customExampleArgs: {
            sourceUuid: card.uuid,
            targetFilters: {
              gpus: gpusToCheck,
              gpuCount: count,
              driver: { mode: 'any', value: '' },
              minExpandGb: card.dataExpandGb,
              expandGb: card.dataExpandGb,
              minMemoryGb: 0
            }
          }
        };
      }
    },
    {
      name: 'autodl_instance_image_options',
      description: 'Progressive helper for autodl_change_image. Checks shutdown state, inspects instance architecture from snapshot, and lists compatible images with ready-to-pass changeImageArgs.',
      inputSchema: {
        type: 'object',
        properties: {
          instanceUuid: { type: 'string' },
          type: { type: 'string', enum: ['base', 'private', 'community', 'app'] },
          keyword: { type: 'string' },
          limit: { type: 'number', minimum: 1, maximum: 200 }
        },
        required: ['instanceUuid']
      },
      async run({ instanceUuid, type = 'base', keyword = '', limit = 40 }) {
        const s = requireLogin();
        const { card, raw } = await requireInstanceCard(instanceUuid, s.account);
        const snap = card.isMock && isDebug()
          ? core.buildDebugMockSnapshot(raw)
          : await engineHost.sessionMgr.api.snapshot(card.uuid, s.account);
        const chip = snap?.image?.chip_corp || 'nvidia';
        const arch = snap?.image?.cpu_arch || 'x86';
        const res = await loadImagesNormalized({
          type, keyword, chipCorp: chip, cpuArch: arch, filterArch: true, limit, account: s.account
        });
        return {
          instanceUuid: card.uuid,
          isShutdown: card.isShutdown,
          canChangeImageNow: card.isShutdown,
          blocker: card.isShutdown ? null : 'Stop the instance first (autodl_stop_instance) before calling autodl_change_image.',
          arch: { chip_corp: chip, cpu_arch: arch, cuda: snap?.image?.cuda_version || '' },
          ...res,
          images: res.images.map(img => ({
            ...img,
            exampleChangeImageArgs: { instanceUuid: card.uuid, image: img.imageArg }
          }))
        };
      }
    },
    {
      name: 'autodl_quote_instance',
      description: 'Preview hourly GPU and daily data-disk price quote for a matching region/GPU without creating an instance. Supports all 4 image types.',
      inputSchema: {
        type: 'object',
        properties: {
          regionSigns: { type: 'array', items: { type: 'string' } },
          gpuName: { type: 'string' },
          gpuCount: { type: 'number', minimum: 1 },
          image: IMAGE_INPUT_SCHEMA,
          imageUuid: { type: 'string', description: 'Shortcut for base image UUID if image object is omitted.' },
          expandGb: { type: 'number', minimum: 0 }
        },
        required: ['regionSigns', 'gpuName']
      },
      async run(args = {}) {
        const s = requireLogin();
        const imageObj = args.image && typeof args.image === 'object'
          ? args.image
          : (args.imageUuid ? { type: 'base', uuid: args.imageUuid, name: args.imageUuid } : null);
        if (!imageObj?.uuid) throw new Error('image (or imageUuid) is required');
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
            image: imageObj
          }
        };
        const quote = await engineHost.sessionMgr.api.quote(taskLike, target);
        return {
          regionSign: target.region_sign,
          gpuName: target.gpu_name,
          gpuCount: count,
          quote: {
            ...quote,
            gpuHourlyYuan: Number((quote.gpuHourlyMilli / 1000).toFixed(4)),
            diskDailyYuan: Number((quote.diskDailyMilli / 1000).toFixed(4))
          }
        };
      }
    },
    {
      name: 'autodl_list_instances',
      description: 'List AutoDL container instances with KPI summary (matches Web UI including debugMockInstances when debugMode is ON). SSH passwords and Jupyter/AutoPanel tokens are omitted.',
      inputSchema: {
        type: 'object',
        properties: {
          status: { type: 'string', enum: ['all', 'running', 'shutdown'] },
          query: { type: 'string', description: 'Optional filter by UUID, name, region, GPU, or status.' }
        }
      },
      async run(args = {}) {
        const s = requireLogin();
        const { rawByUuid, cards } = await fetchCombinedInstances(s.account);
        const filtered = core.filterManagedInstances(cards, { status: args.status || 'all', query: args.query || '' });
        const kpi = core.summarizeInstancesKpi(cards);
        return {
          kpi: {
            ...kpi,
            runningPaygYuanPerHour: Number((kpi.runningPaygMilli / 1000).toFixed(4))
          },
          instances: filtered.map(c => sanitizeInstanceCard(c, rawByUuid.get(c.uuid)))
        };
      }
    },
    {
      name: 'autodl_instance_snapshot',
      description: 'Inspect an instance snapshot (machine info, image type/name, chip_corp, cpu_arch, CUDA version, expanded data disk size).',
      inputSchema: {
        type: 'object',
        properties: { instanceUuid: { type: 'string' } },
        required: ['instanceUuid']
      },
      async run({ instanceUuid }) {
        const s = requireLogin();
        const uuid = String(instanceUuid || '').trim();
        if (uuid.startsWith('DEBUG-INST-') && isDebug()) {
          const { raw } = await requireInstanceCard(uuid, s.account);
          return core.buildDebugMockSnapshot(raw);
        }
        return engineHost.sessionMgr.api.snapshot(uuid, s.account);
      }
    },
    {
      name: 'autodl_instance_monitor',
      description: 'Fetch real-time GPU, VRAM, CPU, RAM, and disk utilization metrics for an instance.',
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
      name: 'autodl_check_private_image_name',
      description: 'Check whether a private image name is valid (1-32 chars) and already exists before calling autodl_save_image.',
      inputSchema: {
        type: 'object',
        properties: {
          imageName: { type: 'string' },
          imageId: { type: 'number' }
        },
        required: ['imageName']
      },
      async run({ imageName, imageId }) {
        const s = requireLogin();
        const name = String(imageName || '').trim();
        if (!core.validatePrivateImageName(name)) {
          return { valid: false, existed: false, reason: 'Image name must be 1-32 characters.' };
        }
        if (isDebug()) return { valid: true, existed: false, simulated: true, imageName: name };
        const res = await engineHost.sessionMgr.api.checkPrivateImageName(name, s.account, imageId || 0);
        return { valid: true, existed: Boolean(res?.existed), raw: res };
      }
    },
    {
      name: 'autodl_preview_disk_change',
      description: 'Preview the daily price impact of expanding or shrinking an instance data disk (matches Web UI Disk tab preview).',
      inputSchema: {
        type: 'object',
        properties: {
          instanceUuid: { type: 'string' },
          mode: { type: 'string', enum: ['expand', 'reduce'] },
          sizeGb: { type: 'number', minimum: 1, description: 'Integer GiB amount to expand or reduce.' }
        },
        required: ['instanceUuid', 'mode', 'sizeGb']
      },
      async run({ instanceUuid, mode, sizeGb }) {
        const s = requireLogin();
        const gb = Number(sizeGb);
        if (!Number.isInteger(gb) || gb < 1) throw new Error('sizeGb must be an integer >= 1');
        if (isDebug()) return { simulated: true, mode, sizeGb: gb, dailyPriceYuan: 0 };
        const { card } = await requireInstanceCard(instanceUuid, s.account);
        const bytes = gb * GiB;
        const curExpand = card.dataExpandGb * GiB;
        const expandBytes = mode === 'expand' ? curExpand + bytes : Math.max(0, curExpand - bytes);
        const body = {
          change_size: bytes,
          data_disk_expand_size: expandBytes,
          instance_uuid: card.uuid,
          machine_id: card.machineId,
          opt_type: mode === 'expand' ? 'data_disk_expand' : 'data_disk_reduce'
        };
        const data = await engineHost.sessionMgr.api.previewDataDiskChange(body, s.account);
        const milli = Number(data?.data_disk_deal_daily_price ?? data?.price ?? data?.total_price ?? 0);
        return {
          mode,
          sizeGb: gb,
          targetExpandGb: Math.round(expandBytes / GiB),
          dailyPriceMilli: Number.isFinite(milli) ? milli : 0,
          dailyPriceYuan: Number(((Number.isFinite(milli) ? milli : 0) / 1000).toFixed(4)),
          exampleExecuteArgs: { instanceUuid: card.uuid, mode, sizeGb: gb },
          raw: data
        };
      }
    },
    {
      name: 'autodl_preview_billing_payg',
      description: 'Check eligibility and preview balance/voucher refund for converting a prepay (daily/weekly/monthly) instance to pay-as-you-go.',
      inputSchema: {
        type: 'object',
        properties: { instanceUuid: { type: 'string' } },
        required: ['instanceUuid']
      },
      async run({ instanceUuid }) {
        const s = requireLogin();
        if (isDebug()) return { simulated: true, instanceUuid, refundBalanceYuan: 0, refundVoucherYuan: 0 };
        await engineHost.sessionMgr.api.checkChangeToPayg(instanceUuid, s.account);
        const prev = await engineHost.sessionMgr.api.previewChangeToPayg(instanceUuid, s.account);
        const refundSum = Array.isArray(prev?.refund_list)
          ? prev.refund_list.reduce((acc, r) => acc + (Number(r?.refund_asset) || 0), 0)
          : Number(prev?.refund_asset ?? prev?.refund_balance ?? prev?.total_refund_balance ?? 0);
        const voucherMilli = Number(prev?.total_pay_by_voucher ?? prev?.pay_by_voucher ?? prev?.refund_voucher ?? 0);
        return {
          instanceUuid,
          refundBalanceYuan: Number((refundSum / 1000).toFixed(4)),
          refundVoucherYuan: Number((voucherMilli / 1000).toFixed(4)),
          exampleExecuteArgs: { instanceUuid, mode: 'payg' },
          raw: prev
        };
      }
    },
    {
      name: 'autodl_list_copy_targets',
      description: 'List target instances eligible for cross-instance file transfer from a source instance (matches Web UI Copy tab).',
      inputSchema: {
        type: 'object',
        properties: {
          instanceUuid: { type: 'string' },
          isTransferDiff: { type: 'boolean', description: 'Default false (same region).' }
        },
        required: ['instanceUuid']
      },
      async run({ instanceUuid, isTransferDiff = false }) {
        const s = requireLogin();
        const { card } = await requireInstanceCard(instanceUuid, s.account);
        if (card.isMock) return { sourceUuid: card.uuid, targets: [] };
        const data = await engineHost.sessionMgr.api.listFileTransferTargets([card.regionSign], Boolean(isTransferDiff), s.account);
        const targets = (Array.isArray(data) ? data : []).filter(t => t.uuid !== card.uuid);
        return {
          sourceUuid: card.uuid,
          regionSign: card.regionSign,
          count: targets.length,
          targets,
          exampleExecuteArgs: targets[0]
            ? { srcInstanceUuid: card.uuid, dstInstanceUuid: targets[0].uuid, srcPath: '/root/autodl-tmp/data', sparse: false }
            : null
        };
      }
    },
    {
      name: 'autodl_list_tasks',
      description: 'List tasks in the task queue (defaults to current logged-in account like Web UI My tasks, with canEdit/canRemove flags).',
      inputSchema: {
        type: 'object',
        properties: {
          includeAllAccounts: { type: 'boolean', description: 'If true, include tasks belonging to other accounts.' },
          status: { type: 'string', enum: ['all', 'idle', 'active', 'success', 'cancelled'] }
        }
      },
      async run(args = {}) {
        const st = engineHost.read();
        const sess = engineHost.sessionMgr.getSession();
        let list = Array.isArray(st.tasks) ? st.tasks : [];
        if (!args.includeAllAccounts && sess.account) {
          list = list.filter(t => t?.account === sess.account);
        }
        if (args.status && args.status !== 'all') {
          list = list.filter(t => t?.status === args.status);
        }
        return {
          count: list.length,
          tasks: list.map(t => ({
            ...t,
            canEdit: core.canEditTask(t),
            canRemove: core.canRemoveTask(t),
            editableFields: core.canEditTask(t)
              ? (t.kind === 'new' ? ['name', 'config'] : t.kind === 'clone' ? ['name', 'targetFilters'] : ['name'])
              : []
          }))
        };
      }
    },
    {
      name: 'autodl_wait_for_task',
      description: 'Wait efficiently (event-driven, zero polling tokens) until a queued create/start/clone/restart task finishes, pauses, cancels, or hits timeoutSeconds (1-300, default 60). Immediately wakes up when the Docker server catches capacity, including existing/clone tasks that auto-remove from st.tasks on completion.',
      inputSchema: {
        type: 'object',
        properties: {
          taskId: { type: 'string', description: 'Task ID returned by autodl_create_task, autodl_start_instance, autodl_restart_instance, or autodl_clone_instance.' },
          timeoutSeconds: { type: 'number', minimum: 1, maximum: 300, description: 'Max seconds to wait before returning status="waiting" (default 60).' }
        },
        required: ['taskId']
      },
      async run(args = {}, ctx = {}) {
        const taskId = String(args.taskId || '').trim();
        if (!taskId) throw new Error('taskId is required');
        const timeoutSec = Math.min(300, Math.max(1, Number(args.timeoutSeconds) || 60));
        const startedAt = Date.now();
        const signal = ctx?.signal || null;

        const initialState = engineHost.read();
        const initialTask = (Array.isArray(initialState?.tasks) ? initialState.tasks : []).find(t => t?.id === taskId) || null;
        const initialCompletedRuns = Number(initialTask?.completedRuns) || 0;
        const initialEventIds = new Set(
          (Array.isArray(initialState?.events) ? initialState.events : [])
            .filter(e => (e?.taskId || e?.id) === taskId)
            .map(e => e.eventId || `${e.id}:${e.createdAt || 0}`)
        );

        const evaluate = (st, checkNewRound = false) => {
          const tasks = Array.isArray(st?.tasks) ? st.tasks : [];
          const events = Array.isArray(st?.events) ? st.events : [];
          const task = tasks.find(t => t?.id === taskId) || null;
          const taskEvents = events.filter(e => (e?.taskId || e?.id) === taskId);
          const recentEvent = taskEvents.at(-1) || null;
          const newEvent = checkNewRound
            ? taskEvents.find(e => !initialEventIds.has(e.eventId || `${e.id}:${e.createdAt || 0}`)) || null
            : null;
          const elapsedSeconds = Number(((Date.now() - startedAt) / 1000).toFixed(2));

          if (task) {
            if (task.status === 'success') {
              const uuid = task.instanceUuid || recentEvent?.instanceUuid || '';
              return {
                done: true,
                payload: {
                  status: 'completed',
                  elapsedSeconds,
                  taskId: task.id,
                  kind: task.kind,
                  taskName: task.name,
                  completedRuns: Number(task.completedRuns) || 1,
                  targetRuns: Number(task.targetRuns) || 1,
                  instanceUuid: uuid,
                  simulated: Boolean(task.simulated || recentEvent?.simulated),
                  lastMessage: task.message || '',
                  nextStep: uuid
                    ? `Instance is ready. Call autodl_get_instance_access({ instanceUuid: "${uuid}" }) immediately to get ssh_command and root_password.`
                    : 'Call autodl_list_instances to inspect the created instance.'
                }
              };
            }
            if (checkNewRound && (newEvent || (Number(task.completedRuns) || 0) > initialCompletedRuns) && task.status === 'active') {
              const uuid = newEvent?.instanceUuid || recentEvent?.instanceUuid || task.instanceUuid || '';
              const doneRuns = Number(task.completedRuns) || initialCompletedRuns + 1;
              const targetRuns = Number(task.targetRuns) || doneRuns;
              return {
                done: true,
                payload: {
                  status: 'round_completed',
                  elapsedSeconds,
                  taskId: task.id,
                  kind: task.kind,
                  taskName: task.name,
                  completedRuns: doneRuns,
                  targetRuns,
                  remainingRuns: Math.max(0, targetRuns - doneRuns),
                  instanceUuid: uuid,
                  simulated: Boolean(newEvent?.simulated || task.simulated),
                  lastMessage: task.message || '',
                  nextStep: uuid
                    ? `Round ${doneRuns}/${targetRuns} succeeded and is now billing. Call autodl_get_instance_access({ instanceUuid: "${uuid}" }) immediately, and call autodl_wait_for_task({ taskId: "${task.id}" }) again for remaining ${Math.max(0, targetRuns - doneRuns)} run(s).`
                    : `Round ${doneRuns}/${targetRuns} succeeded. Call autodl_wait_for_task({ taskId: "${task.id}" }) again for remaining runs.`
                }
              };
            }
            if (task.status === 'cancelled') {
              return {
                done: true,
                payload: {
                  status: 'cancelled',
                  elapsedSeconds,
                  taskId: task.id,
                  kind: task.kind,
                  taskName: task.name,
                  hasPendingIntent: Boolean(task.intent),
                  instanceUuid: task.instanceUuid || '',
                  lastMessage: task.message || '',
                  nextStep: task.intent
                    ? 'Task was cancelled while verifying an in-flight request. Check autodl_list_instances before retrying.'
                    : 'Task was cancelled.'
                }
              };
            }
            if (task.status === 'idle') {
              return {
                done: true,
                payload: {
                  status: 'paused',
                  elapsedSeconds,
                  taskId: task.id,
                  kind: task.kind,
                  taskName: task.name,
                  hasPendingIntent: Boolean(task.intent),
                  lastMessage: task.message || '',
                  nextStep: 'Task is idle/paused. Call autodl_run_task({ taskId }) to start monitoring.'
                }
              };
            }
            return {
              done: false,
              snapshot: {
                status: 'waiting',
                elapsedSeconds,
                retryable: true,
                taskId: task.id,
                kind: task.kind,
                taskName: task.name,
                taskStatus: task.status,
                hasPendingIntent: Boolean(task.intent),
                instanceUuid: task.instanceUuid || '',
                errors: Number(task.errors) || 0,
                lastMessage: task.message || '',
                hint: 'Still monitoring 24/7 on the Docker server. Call autodl_wait_for_task again to keep waiting, or ask the user before stopping.'
              }
            };
          }

          if (recentEvent && (recentEvent.instanceUuid || (recentEvent.createdAt || 0) >= startedAt - 10_000)) {
            const uuid = recentEvent.instanceUuid || '';
            return {
              done: true,
              payload: {
                status: 'completed',
                elapsedSeconds,
                taskId,
                autoRemovedFromQueue: true,
                taskName: recentEvent.taskName || '',
                instanceUuid: uuid,
                simulated: Boolean(recentEvent.simulated),
                nextStep: uuid
                  ? `Instance is ready (task auto-removed from queue on success). Call autodl_get_instance_access({ instanceUuid: "${uuid}" }) immediately to get ssh_command and root_password.`
                  : 'Task completed and auto-removed. Call autodl_list_instances to check.'
              }
            };
          }

          return {
            done: true,
            payload: {
              status: 'not_found',
              elapsedSeconds,
              taskId,
              nextStep: 'Task not found in queue or completion events. Check autodl_list_instances and autodl_logs.'
            }
          };
        };

        const initial = evaluate(engineHost.read());
        if (initial.done) return initial.payload;

        if (signal?.aborted) {
          return { ...initial.snapshot, status: 'aborted' };
        }

        return new Promise(resolve => {
          let settled = false;
          let timer = null;
          let unsub = () => {};
          const finish = payload => {
            if (settled) return;
            settled = true;
            if (timer) clearTimeout(timer);
            unsub();
            if (signal) signal.removeEventListener('abort', onAbort);
            resolve(payload);
          };
          const onAbort = () => {
            const cur = evaluate(engineHost.read());
            finish(cur.done ? cur.payload : { ...cur.snapshot, status: 'aborted' });
          };
          unsub = typeof engineHost.addStateListener === 'function'
            ? engineHost.addStateListener(nextState => {
              const check = evaluate(nextState, true);
              if (check.done) finish(check.payload);
            })
            : () => {};
          if (signal) signal.addEventListener('abort', onAbort, { once: true });
          timer = setTimeout(() => {
            const finalCheck = evaluate(engineHost.read());
            finish(finalCheck.done ? finalCheck.payload : finalCheck.snapshot);
          }, timeoutSec * 1000);
        });
      }
    },
    {
      name: 'autodl_list_ssh_keys',
      description: 'List SSH public keys configured on the logged-in AutoDL account (maximum 10 keys).',
      inputSchema: { type: 'object', properties: {} },
      async run() {
        const s = requireLogin();
        const data = await engineHost.sessionMgr.api.listSshKeys(s.uid, s.account);
        const list = Array.isArray(data?.list) ? data.list : (Array.isArray(data) ? data : []);
        return { count: list.length, max: 10, keys: list };
      }
    },
    {
      name: 'autodl_get_settings',
      description: 'Read current AutoDL Helper settings (polling interval, language, debugMode, mock flags, theme, notification prefs).',
      inputSchema: { type: 'object', properties: {} },
      async run() {
        return { settings: core.normalizeSettings(engineHost.read().settings) };
      }
    },
    {
      name: 'autodl_export_config',
      description: 'Export AutoDL Helper config JSON (settings + tasks, zero credentials), identical to Web UI Settings export.',
      inputSchema: { type: 'object', properties: {} },
      async run() {
        return core.buildExportData(engineHost.read());
      }
    },
    {
      name: 'autodl_logs',
      description: 'Read recent redacted diagnostic logs from AutoDL Helper.',
      inputSchema: {
        type: 'object',
        properties: {
          limit: { type: 'number', minimum: 1, maximum: 200 },
          scope: { type: 'string', description: 'e.g., sys, api, engine, task, notify, mcp' },
          query: { type: 'string' },
          issuesOnly: { type: 'boolean', description: 'Only return warn/error entries.' }
        }
      },
      async run(args = {}) {
        const limit = Math.min(200, Math.max(1, Math.floor(Number(args.limit) || 40)));
        const q = String(args.query || '').trim().toLowerCase();
        const scope = String(args.scope || '').trim();
        const logs = (engineHost.read().logs || []).filter(l => {
          if (args.issuesOnly && l.kind !== 'error' && l.kind !== 'warn') return false;
          if (scope && (l.scope || 'sys') !== scope) return false;
          if (q && !JSON.stringify(l).toLowerCase().includes(q)) return false;
          return true;
        }).slice(0, limit);
        return { count: logs.length, logs };
      }
    },
    {
      name: 'autodl_export_logs',
      description: 'Export full redacted diagnostic log bundle (identical to Web UI Logs export).',
      inputSchema: { type: 'object', properties: {} },
      async run() {
        const st = engineHost.read();
        const sess = engineHost.sessionMgr.getSession();
        const env = {
          runtime: 'docker-server',
          nodeVersion: process.version,
          platform: `${os.platform()}/${os.arch()}`,
          loggedIn: Boolean(sess.token && sess.account),
          runner: true,
          storageBytes: Buffer.byteLength(JSON.stringify(st), 'utf8'),
          rssMB: Math.round(process.memoryUsage().rss / (1024 * 1024))
        };
        return core.buildLogExportData(st, env);
      }
    }
  ];

  const writeTools = [
    {
      name: 'autodl_logout',
      description: 'Log out the current AutoDL account from the server session (matches Web UI Profile Sign out).',
      inputSchema: { type: 'object', properties: {} },
      async run() {
        const s = requireLogin();
        try { await engineHost.sessionMgr.api.logout(s.account); } catch {}
        engineHost.sessionMgr.clear();
        return { ok: true, session: engineHost.sessionMgr.getPublicSession() };
      }
    },
    {
      name: 'autodl_create_task',
      description: 'Queue a new pay-as-you-go instance creation task. If you do not already have exact regions/gpus/image/specs, call autodl_task_wizard step by step first. Accepts region names/signs strings (auto-resolved) or full region objects.',
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          regions: { type: 'array', description: 'Region objects from autodl_list_regions or region name/sign strings (e.g., ["西北B区"]).', items: { type: ['string', 'object'] } },
          gpus: { type: 'array', items: { type: 'string' } },
          gpuCount: { type: 'number', minimum: 1 },
          image: IMAGE_INPUT_SCHEMA,
          expandGb: { type: 'number', minimum: 0 },
          minExpandGb: { type: 'number', minimum: 0 },
          minMemoryGb: { type: 'number', minimum: 0 },
          minCpuCores: { type: 'number', minimum: 0 },
          minCpuPerGpu: { type: 'number', minimum: 0 },
          minGpuPriceYuan: { type: 'number', minimum: 0 },
          maxGpuPriceYuan: { type: 'number', minimum: 0 },
          driver: DRIVER_INPUT_SCHEMA,
          startImmediately: { type: 'boolean' },
          repeatCount: { type: 'number', minimum: 1, maximum: 99, description: 'Number of instances to create when running (default 1).' },
          allowDuplicate: { type: 'boolean', description: 'Set true only if you intentionally want a duplicate task matching an existing idle/active task.' }
        },
        required: ['regions', 'gpus', 'image']
      },
      async run(args = {}) {
        const s = requireLogin();
        const resolvedRegions = await resolveRegionsInput(args.regions, s.account);
        const cfg = normalizeTaskConfigInput({ ...args, regions: resolvedRegions });
        const runs = args.repeatCount === undefined ? 1 : Math.floor(Number(args.repeatCount));
        if (!Number.isInteger(runs) || runs < 1 || runs > 99) throw new Error('repeatCount must be an integer 1..99');
        const id = crypto.randomUUID();
        const startNow = Boolean(args.startImmediately);
        const now = Date.now();
        const cfgKey = JSON.stringify({
          r: cfg.regions.map(r => r.signs.slice().sort().join(',')).sort(),
          g: cfg.gpus,
          n: cfg.gpuCount,
          i: cfg.image.type + ':' + cfg.image.uuid + ':' + (cfg.image.version_id || 0),
          e: cfg.expandGb,
          me: cfg.minExpandGb,
          mm: cfg.minMemoryGb,
          mc: cfg.minCpuCores,
          mp: cfg.minCpuPerGpu,
          lo: cfg.minGpuPriceYuan,
          hi: cfg.maxGpuPriceYuan,
          d: cfg.driver
        });
        const taskKey = t => t?.config ? JSON.stringify({
          r: (t.config.regions || []).map(r => (r.signs || []).slice().sort().join(',')).sort(),
          g: t.config.gpus,
          n: t.config.gpuCount,
          i: (t.config.image?.type || '') + ':' + (t.config.image?.uuid || '') + ':' + (t.config.image?.version_id || 0),
          e: t.config.expandGb,
          me: t.config.minExpandGb,
          mm: t.config.minMemoryGb,
          mc: t.config.minCpuCores,
          mp: t.config.minCpuPerGpu,
          lo: t.config.minGpuPriceYuan,
          hi: t.config.maxGpuPriceYuan,
          d: t.config.driver
        }) : '';

        let dupTask = null;
        const task = {
          id,
          name: String(args.name || '').trim() || core.autoTaskName(cfg.gpus, cfg.gpuCount, cfg.regions) || `MCP-${id.slice(0, 6)}`,
          marker: `ADLH-${id}`,
          kind: 'new',
          account: s.account,
          status: startNow ? 'active' : 'idle',
          config: cfg,
          targetRuns: runs,
          completedRuns: 0,
          createdAt: now,
          ...(startNow ? { startedAt: now, nextAt: 0, message: core.tr('msgWaitFreeGpu') } : {})
        };
        await engineHost.update(st => {
          if (!args.allowDuplicate) {
            const hit = st.tasks.find(t => t.account === s.account && t.kind === 'new' && (t.status === 'active' || t.status === 'idle' || t.intent) && taskKey(t) === cfgKey);
            if (hit) {
              dupTask = hit;
              return;
            }
          }
          st.tasks.unshift(task);
          core.appendLog(st, now, core.tr('logTaskCreated', { name: task.name, kind: core.tr('kindNew') }), 'ok', 'task', { taskId: id, kind: 'new', via: 'mcp' });
          if (startNow) {
            core.appendLog(st, now, core.tr('logTaskStarted', { name: task.name, runs }), 'ok', 'task', { taskId: id, targetRuns: runs, via: 'mcp' });
          }
        });
        if (dupTask) {
          return {
            ok: true,
            duplicate: true,
            simulated: isDebug(),
            monitoring: dupTask.status === 'active',
            status: dupTask.status,
            taskId: dupTask.id,
            nextStep: dupTask.status === 'active'
              ? `An identical task is already monitoring. Call autodl_wait_for_task({ taskId: "${dupTask.id}" }) instead of creating a duplicate.`
              : `An identical idle task already exists. Call autodl_run_task({ taskId: "${dupTask.id}" }) or pass allowDuplicate=true.`,
            task: dupTask
          };
        }
        if (startNow) engineHost.nudgeCycle?.();
        return {
          ok: true,
          duplicate: false,
          simulated: isDebug(),
          monitoring: startNow,
          status: task.status,
          taskId: id,
          nextStep: startNow
            ? `Task is monitoring 24/7 in the background. Call autodl_wait_for_task({ taskId: "${id}" }) now so you know immediately when the instance is caught and avoid idle billing.`
            : `Task is saved as idle. Call autodl_run_task({ taskId: "${id}" }) to start monitoring.`,
          task
        };
      }
    },
    {
      name: 'autodl_edit_task',
      description: 'Edit an idle/stopped/completed task (not active or reconciling intent). Matches Web UI Edit task: name for all kinds, config for new tasks, targetFilters (or null) for clone tasks.',
      inputSchema: {
        type: 'object',
        properties: {
          taskId: { type: 'string' },
          name: { type: 'string' },
          config: {
            type: 'object',
            description: 'Replacement config for kind="new" tasks (same fields as autodl_create_task).'
          },
          targetFilters: CLONE_FILTER_SCHEMA
        },
        required: ['taskId']
      },
      async run({ taskId, name, config, targetFilters }) {
        const s = requireLogin();
        let resolvedConfigRegions = null;
        if (config?.regions !== undefined) {
          resolvedConfigRegions = await resolveRegionsInput(config.regions, s.account);
        }
        const result = await engineHost.update(st => {
          const existing = st.tasks.find(t => t.id === taskId);
          if (!existing) throw new Error('Task not found');
          if (existing.account !== s.account) throw new Error('Task belongs to another account');
          if (existing.status === 'active') {
            throw new Error('Task is currently running. Call autodl_pause_task -> autodl_edit_task -> autodl_run_task.');
          }
          const patch = {};
          if (name !== undefined) patch.name = name;
          if (existing.kind === 'new' && config !== undefined) {
            patch.config = normalizeTaskConfigInput({
              ...existing.config,
              ...config,
              ...(resolvedConfigRegions ? { regions: resolvedConfigRegions } : {})
            });
          }
          if (existing.kind === 'clone' && targetFilters !== undefined) {
            patch.targetFilters = normalizeCloneFiltersInput(targetFilters);
          }
          const res = core.updateTask(st, taskId, patch);
          core.appendLog(st, Date.now(), core.tr('logTaskEdited', { name: res.name }), 'ok', 'task', { taskId: res.id, kind: res.kind, specChanged: res.specChanged, via: 'mcp' });
          return res;
        });
        return { ok: true, result };
      }
    },
    {
      name: 'autodl_run_task',
      description: 'Start or resume a task in the queue (repeatCount 1-99).',
      inputSchema: {
        type: 'object',
        properties: {
          taskId: { type: 'string' },
          repeatCount: { type: 'number', minimum: 1, maximum: 99 }
        },
        required: ['taskId']
      },
      async run({ taskId, repeatCount }) {
        requireLogin();
        const times = repeatCount === undefined ? null : repeatCount;
        const res = await engineHost.update(st => core.startTask(st, taskId, undefined, Date.now(), times));
        engineHost.nudgeCycle?.();
        return {
          ok: true,
          simulated: isDebug(),
          monitoring: Boolean(res),
          taskId,
          result: res,
          nextStep: `Task is monitoring 24/7 in the background. Call autodl_wait_for_task({ taskId: "${taskId}" }) now to wake up immediately when ready.`
        };
      }
    },
    {
      name: 'autodl_pause_task',
      description: 'Pause an active task (does not stop already created instances).',
      inputSchema: { type: 'object', properties: { taskId: { type: 'string' } }, required: ['taskId'] },
      async run({ taskId }) {
        const res = await engineHost.update(st => core.pauseTask(st, taskId));
        return { ok: true, result: res };
      }
    },
    {
      name: 'autodl_delete_task',
      description: 'Remove an idle/completed task without pending creation intent.',
      inputSchema: { type: 'object', properties: { taskId: { type: 'string' } }, required: ['taskId'] },
      async run({ taskId }) {
        await engineHost.update(st => core.removeTask(st, taskId));
        return { ok: true };
      }
    },
    {
      name: 'autodl_start_instance',
      description: 'Queue a GPU power-on task for an existing instance (deduplicated; auto-removed from My tasks once running).',
      inputSchema: {
        type: 'object',
        properties: {
          instanceUuid: { type: 'string' },
          name: { type: 'string' }
        },
        required: ['instanceUuid']
      },
      async run({ instanceUuid, name }) {
        const s = requireLogin();
        const uuid = String(instanceUuid || '').trim();
        if (!uuid) throw new Error('instanceUuid is required');
        if (!isDebug()) await requireInstanceCard(uuid, s.account);
        let queuedTaskId = '';
        let duplicate = false;
        const now = Date.now();
        await engineHost.update(st => {
          const existing = st.tasks.find(t => t.account === s.account && t.kind === 'existing' && t.instanceUuid === uuid);
          if (existing) {
            queuedTaskId = existing.id;
            duplicate = true;
            if (existing.status !== 'active') {
              existing.status = 'active';
              existing.startedAt = now;
              existing.nextAt = 0;
              existing.message = core.tr('msgWaitStart');
            }
            return;
          }
          const task = {
            id: crypto.randomUUID(),
            name: String(name || '').trim() || uuid,
            kind: 'existing',
            instanceUuid: uuid,
            account: s.account,
            status: 'active',
            targetRuns: 1,
            completedRuns: 0,
            createdAt: now,
            startedAt: now,
            nextAt: 0,
            message: core.tr('msgWaitStart')
          };
          queuedTaskId = task.id;
          st.tasks.unshift(task);
          core.appendLog(st, now, core.tr('logTaskCreated', { name: task.name, kind: core.tr('kindExisting') }), 'ok', 'task', { taskId: task.id, kind: 'existing', instanceUuid: uuid, via: 'mcp' });
          core.appendLog(st, now, core.tr('logTaskStarted', { name: task.name, runs: 1 }), 'ok', 'task', { taskId: task.id, targetRuns: 1, via: 'mcp' });
        });
        engineHost.nudgeCycle?.();
        return {
          ok: true,
          simulated: isDebug(),
          duplicate,
          monitoring: true,
          queuedTaskId,
          nextStep: `Task is monitoring 24/7 in the background. Call autodl_wait_for_task({ taskId: "${queuedTaskId}" }) now to wake up immediately when booted.`
        };
      }
    },
    {
      name: 'autodl_stop_instance',
      description: 'Shut down a running instance immediately.',
      inputSchema: { type: 'object', properties: { instanceUuid: { type: 'string' } }, required: ['instanceUuid'] },
      async run({ instanceUuid }) {
        const s = requireLogin();
        const uuid = String(instanceUuid || '').trim();
        if (!uuid) throw new Error('instanceUuid is required');
        if (isDebug()) return { ok: true, simulated: true, instanceUuid: uuid };
        const { card } = await requireInstanceCard(uuid, s.account);
        if (card.isShutdown) return { ok: true, alreadyShutdown: true, instanceUuid: uuid };
        await engineHost.sessionMgr.api.powerOff(uuid, s.account);
        return { ok: true, instanceUuid: uuid };
      }
    },
    {
      name: 'autodl_start_non_gpu',
      description: 'Power on a stopped pay-as-you-go instance in No-GPU (CPU-only) mode.',
      inputSchema: { type: 'object', properties: { instanceUuid: { type: 'string' } }, required: ['instanceUuid'] },
      async run({ instanceUuid }) {
        const s = requireLogin();
        const uuid = String(instanceUuid || '').trim();
        if (!uuid) throw new Error('instanceUuid is required');
        if (isDebug()) return { ok: true, simulated: true, instanceUuid: uuid };
        const { card } = await requireInstanceCard(uuid, s.account);
        if (!card.isShutdown) throw new Error('Instance must be stopped before No-GPU start.');
        if (card.chargeType !== 'payg') throw new Error('No-GPU start is only available for pay-as-you-go instances.');
        await engineHost.sessionMgr.api.powerOnNonGpu(uuid, s.account);
        return { ok: true, instanceUuid: uuid };
      }
    },
    {
      name: 'autodl_restart_instance',
      description: 'Power off an instance and queue GPU power-on after shutdown completes (waitShutdownFirst).',
      inputSchema: {
        type: 'object',
        properties: {
          instanceUuid: { type: 'string' },
          name: { type: 'string' }
        },
        required: ['instanceUuid']
      },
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
            existing.startedAt = now;
            existing.waitShutdownFirst = true;
            existing.nextAt = 0;
            existing.message = core.tr('msgWaitRestartOff');
            if (!debugNow) existing.lastAction = { type: 'off', at: now };
            return;
          }
          const task = {
            id: crypto.randomUUID(),
            name: String(name || '').trim() || uuid,
            kind: 'existing',
            instanceUuid: uuid,
            account: s.account,
            status: 'active',
            targetRuns: 1,
            completedRuns: 0,
            waitShutdownFirst: true,
            message: core.tr('msgWaitRestartOff'),
            ...(!debugNow ? { lastAction: { type: 'off', at: now } } : {}),
            createdAt: now,
            startedAt: now,
            nextAt: 0
          };
          queuedTaskId = task.id;
          st.tasks.unshift(task);
        });
        return {
          ok: true,
          simulated: debugNow,
          updatedExisting,
          monitoring: true,
          queuedTaskId,
          nextStep: `Restart queued (power-off then GPU start). Call autodl_wait_for_task({ taskId: "${queuedTaskId}" }) now to wake up immediately when running.`
        };
      }
    },
    {
      name: 'autodl_clone_instance',
      description: 'Queue a clone-and-start task from an existing source instance (deduplicated; auto-removed once running). WARNING: cloning AUTOMATICALLY POWERS OFF the running source instance before copying data. Call autodl_clone_options({ sourceUuid }) first.',
      inputSchema: {
        type: 'object',
        properties: {
          sourceUuid: { type: 'string' },
          name: { type: 'string' },
          targetFilters: CLONE_FILTER_SCHEMA
        },
        required: ['sourceUuid']
      },
      async run({ sourceUuid, name, targetFilters }) {
        const s = requireLogin();
        const uuid = String(sourceUuid || '').trim();
        if (!uuid) throw new Error('sourceUuid is required');
        if (!isDebug()) await requireInstanceCard(uuid, s.account);
        const cleanFilters = normalizeCloneFiltersInput(targetFilters);
        const now = Date.now();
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
            name: String(name || '').trim() || core.tr('taskClonePrefix', { name: uuid }),
            marker: `ADLH-${id}`,
            kind: 'clone',
            sourceUuid: uuid,
            targetFilters: cleanFilters,
            account: s.account,
            status: 'active',
            targetRuns: 1,
            completedRuns: 0,
            createdAt: now,
            startedAt: now,
            nextAt: 0,
            message: core.tr('msgWaitClone')
          };
          queuedTaskId = task.id;
          st.tasks.unshift(task);
          core.appendLog(st, now, core.tr('logTaskCreated', { name: task.name, kind: core.tr('kindClone') }), 'ok', 'task', { taskId: id, kind: 'clone', sourceUuid: uuid, targetFilters: cleanFilters, via: 'mcp' });
          core.appendLog(st, now, core.tr('logTaskStarted', { name: task.name, runs: 1 }), 'ok', 'task', { taskId: id, targetRuns: 1, via: 'mcp' });
        });
        engineHost.nudgeCycle?.();
        return {
          ok: true,
          simulated: isDebug(),
          duplicate,
          monitoring: true,
          queuedTaskId,
          nextStep: `Clone task is monitoring 24/7 in the background. Call autodl_wait_for_task({ taskId: "${queuedTaskId}" }) now to wake up immediately when the cloned instance is ready.`
        };
      }
    },
    {
      name: 'autodl_rename_instance',
      description: 'Rename an existing instance.',
      inputSchema: {
        type: 'object',
        properties: {
          instanceUuid: { type: 'string' },
          name: { type: 'string' }
        },
        required: ['instanceUuid', 'name']
      },
      async run({ instanceUuid, name }) {
        const s = requireLogin();
        const uuid = String(instanceUuid || '').trim();
        const nextName = String(name ?? '').trim();
        if (!uuid) throw new Error('instanceUuid is required');
        if (!nextName) throw new Error('name must not be empty');
        if (isDebug()) return { ok: true, simulated: true, instanceUuid: uuid, name: nextName };
        await engineHost.sessionMgr.api.renameInstance(uuid, nextName, s.account);
        return { ok: true, instanceUuid: uuid, name: nextName };
      }
    },
    {
      name: 'autodl_set_ssh_pwd',
      description: 'Change or auto-regenerate an instance SSH root password (matches Web UI: custom mode requires >=12 chars, an uppercase letter, and a symbol; auto mode generates a random password).',
      inputSchema: {
        type: 'object',
        properties: {
          instanceUuid: { type: 'string' },
          mode: { type: 'string', enum: ['auto', 'custom'], description: 'Default "auto" (empty string lets AutoDL generate password).' },
          newPassword: { type: 'string', description: 'Required when mode="custom".' }
        },
        required: ['instanceUuid']
      },
      async run({ instanceUuid, mode = 'auto', newPassword = '' }) {
        const s = requireLogin();
        const uuid = String(instanceUuid || '').trim();
        if (!uuid) throw new Error('instanceUuid is required');
        const val = mode === 'custom' ? String(newPassword || '') : '';
        if (mode === 'custom' && (!val || !core.validateCustomSshPwd(val))) {
          throw new Error('Custom SSH password must be >= 12 chars with at least one uppercase letter and one special symbol.');
        }
        if (isDebug()) return { ok: true, simulated: true, instanceUuid: uuid, mode };
        await engineHost.sessionMgr.api.setInstanceSshPwd(uuid, val, s.account);
        return { ok: true, instanceUuid: uuid, mode };
      }
    },
    {
      name: 'autodl_set_timed_shutdown',
      description: 'Set (e.g., "2026-12-31 23:30" or ISO "2026-12-31T23:30") or clear (pass null) the scheduled shutdown timestamp for an instance.',
      inputSchema: {
        type: 'object',
        properties: {
          instanceUuid: { type: 'string' },
          shutdownAt: { type: ['string', 'null'] }
        },
        required: ['instanceUuid', 'shutdownAt']
      },
      async run({ instanceUuid, shutdownAt }) {
        const s = requireLogin();
        const uuid = String(instanceUuid || '').trim();
        if (!uuid) throw new Error('instanceUuid is required');
        let formatted = null;
        if (shutdownAt !== null && shutdownAt !== '') {
          formatted = core.formatTimedShutdownInput(shutdownAt);
          if (!formatted) throw new Error('Invalid shutdownAt format. Use "YYYY-MM-DD HH:mm" or null to clear.');
        }
        if (isDebug()) return { ok: true, simulated: true, instanceUuid: uuid, shutdownAt: formatted };
        await engineHost.sessionMgr.api.setTimedShutdown(uuid, formatted, s.account);
        return { ok: true, instanceUuid: uuid, shutdownAt: formatted };
      }
    },
    {
      name: 'autodl_release_instance',
      description: 'Permanently release/destroy an instance and its data disk (IRREVERSIBLE). confirmUuid is REQUIRED and must exactly match instanceUuid.',
      inputSchema: {
        type: 'object',
        properties: {
          instanceUuid: { type: 'string' },
          confirmUuid: { type: 'string', description: 'REQUIRED safety confirmation: must exactly equal instanceUuid.' }
        },
        required: ['instanceUuid', 'confirmUuid']
      },
      async run({ instanceUuid, confirmUuid }) {
        const s = requireLogin();
        const uuid = String(instanceUuid || '').trim();
        if (!uuid) throw new Error('instanceUuid is required');
        if (!confirmUuid || String(confirmUuid).trim() !== uuid) {
          throw new Error('confirmUuid is required and must exactly match instanceUuid.');
        }
        if (isDebug()) return { ok: true, simulated: true, instanceUuid: uuid };
        await engineHost.sessionMgr.api.releaseInstance(uuid, s.account);
        return { ok: true, instanceUuid: uuid };
      }
    },
    {
      name: 'autodl_reset_system',
      description: 'Re-initialize/reset the system disk of a stopped instance.',
      inputSchema: { type: 'object', properties: { instanceUuid: { type: 'string' } }, required: ['instanceUuid'] },
      async run({ instanceUuid }) {
        const s = requireLogin();
        const uuid = String(instanceUuid || '').trim();
        if (!uuid) throw new Error('instanceUuid is required');
        if (isDebug()) return { ok: true, simulated: true, instanceUuid: uuid };
        const { card } = await requireInstanceCard(uuid, s.account);
        if (!card.isShutdown) throw new Error('Instance must be stopped before resetting system disk.');
        await engineHost.sessionMgr.api.init(uuid, s.account);
        return { ok: true, instanceUuid: uuid };
      }
    },
    {
      name: 'autodl_save_image',
      description: 'Save a stopped instance as a private image (validates length 1-32 and checks name uniqueness like Web UI).',
      inputSchema: {
        type: 'object',
        properties: {
          instanceUuid: { type: 'string' },
          imageName: { type: 'string' }
        },
        required: ['instanceUuid', 'imageName']
      },
      async run({ instanceUuid, imageName }) {
        const s = requireLogin();
        const uuid = String(instanceUuid || '').trim();
        const nm = String(imageName || '').trim();
        if (!uuid) throw new Error('instanceUuid is required');
        if (!core.validatePrivateImageName(nm)) throw new Error('Invalid private image name (1-32 chars).');
        if (isDebug()) return { ok: true, simulated: true, instanceUuid: uuid, imageName: nm };
        const { card } = await requireInstanceCard(uuid, s.account);
        if (!card.isShutdown) throw new Error('Instance must be stopped before saving a private image.');
        const check = await engineHost.sessionMgr.api.checkPrivateImageName(nm, s.account, 0);
        if (check?.existed) throw new Error(`Private image name "${nm}" already exists.`);
        await engineHost.sessionMgr.api.saveInstanceImage(uuid, nm, s.account);
        return { ok: true, instanceUuid: uuid, imageName: nm };
      }
    },
    {
      name: 'autodl_change_image',
      description: 'Replace the image of a stopped instance AND automatically run init afterward (matches Web UI behavior). Call autodl_instance_image_options({ instanceUuid, type }) first to inspect shutdown state and compatible images.',
      inputSchema: {
        type: 'object',
        properties: {
          instanceUuid: { type: 'string' },
          image: IMAGE_INPUT_SCHEMA
        },
        required: ['instanceUuid', 'image']
      },
      async run(args = {}) {
        const s = requireLogin();
        const uuid = String(args.instanceUuid || '').trim();
        if (!uuid || !args.image) {
          throw new Error('Provide { instanceUuid, image }.');
        }
        const payload = core.buildChangeImagePayload(uuid, args.image);
        if (isDebug()) return { ok: true, simulated: true, instanceUuid: uuid, initialized: true };
        const { card } = await requireInstanceCard(uuid, s.account);
        if (!card.isShutdown) throw new Error('Instance must be stopped before changing image.');
        const changeRes = await engineHost.sessionMgr.api.changeInstanceImage(payload, s.account);
        await engineHost.sessionMgr.api.init(uuid, s.account);
        return { ok: true, instanceUuid: uuid, initialized: true, result: changeRes };
      }
    },
    {
      name: 'autodl_resize_disk',
      description: 'Expand or shrink an instance data disk (matches Web UI Disk tab). Call autodl_preview_disk_change first to preview daily cost.',
      inputSchema: {
        type: 'object',
        properties: {
          instanceUuid: { type: 'string' },
          mode: { type: 'string', enum: ['expand', 'reduce'] },
          sizeGb: { type: 'number', minimum: 1, description: 'Integer GiB delta.' }
        },
        required: ['instanceUuid', 'mode', 'sizeGb']
      },
      async run(args = {}) {
        const s = requireLogin();
        const uuid = String(args.instanceUuid || '').trim();
        const mode = args.mode;
        const gb = Number(args.sizeGb);
        if (!uuid || !['expand', 'reduce'].includes(mode) || !Number.isInteger(gb) || gb < 1) {
          throw new Error('Provide instanceUuid, mode ("expand"|"reduce"), and integer sizeGb >= 1.');
        }
        if (isDebug()) return { ok: true, simulated: true, instanceUuid: uuid, mode, sizeGb: gb };
        const { card } = await requireInstanceCard(uuid, s.account);
        const bytes = gb * GiB;
        const body = {
          change_size: bytes,
          data_disk_expand_size: bytes,
          instance_uuid: card.uuid,
          machine_id: card.machineId,
          opt_type: mode === 'expand' ? 'data_disk_expand' : 'data_disk_reduce'
        };
        const result = await engineHost.sessionMgr.api.changeDataDisk(body, s.account);
        return { ok: true, instanceUuid: uuid, mode, sizeGb: gb, result };
      }
    },
    {
      name: 'autodl_change_config',
      description: 'Upgrade or downgrade GPU count of a stopped pay-as-you-go instance (1-8 GPUs).',
      inputSchema: {
        type: 'object',
        properties: {
          instanceUuid: { type: 'string' },
          targetGpuCount: { type: 'number', minimum: 1, maximum: 8 }
        },
        required: ['instanceUuid', 'targetGpuCount']
      },
      async run(args = {}) {
        const s = requireLogin();
        const uuid = String(args.instanceUuid || '').trim();
        const targetNum = Number(args.targetGpuCount);
        if (!uuid || !Number.isInteger(targetNum) || targetNum < 1 || targetNum > 8) {
          throw new Error('Provide instanceUuid and integer targetGpuCount (1..8).');
        }
        if (isDebug()) return { ok: true, simulated: true, instanceUuid: uuid, targetGpuCount: targetNum };
        const { card } = await requireInstanceCard(uuid, s.account);
        if (card.chargeType !== 'payg') throw new Error('Config change is only available for pay-as-you-go instances.');
        if (!card.isShutdown) throw new Error('Instance must be stopped before changing GPU configuration.');
        if (targetNum === card.gpuCount) throw new Error(`Instance already has ${targetNum} GPU(s).`);
        const operate_type = targetNum > card.gpuCount ? 'improve_configuration' : 'reduce_configuration';
        const result = await engineHost.sessionMgr.api.changeInstanceConfig({
          operate_type,
          gpu_num: targetNum,
          instance_uuid: card.uuid,
          coupon_id_list: []
        }, s.account);
        return { ok: true, instanceUuid: uuid, operateType: operate_type, targetGpuCount: targetNum, result };
      }
    },
    {
      name: 'autodl_switch_billing',
      description: 'Switch billing between payg and prepay (daily/weekly/monthly, duration 1-12). Matches Web UI timed-shutdown guard for prepay.',
      inputSchema: {
        type: 'object',
        properties: {
          instanceUuid: { type: 'string' },
          mode: { type: 'string', enum: ['payg', 'prepay'] },
          targetChargeType: { type: 'string', enum: ['daily', 'weekly', 'monthly'] },
          duration: { type: 'number', minimum: 1, maximum: 12 }
        },
        required: ['instanceUuid', 'mode']
      },
      async run({ instanceUuid, mode, targetChargeType, duration }) {
        const s = requireLogin();
        const uuid = String(instanceUuid || '').trim();
        if (!uuid) throw new Error('instanceUuid is required');
        const dur = duration === undefined ? 1 : Math.floor(Number(duration));
        if (!Number.isInteger(dur) || dur < 1 || dur > 12) throw new Error('duration must be integer 1..12');
        if (isDebug()) return { ok: true, simulated: true, instanceUuid: uuid, mode };
        if (mode === 'payg') {
          return engineHost.sessionMgr.api.changeInstanceToPayg(uuid, s.account);
        }
        const { card } = await requireInstanceCard(uuid, s.account);
        if (card.timedShutdownAt) throw new Error('Clear timed shutdown before switching to prepay billing.');
        return engineHost.sessionMgr.api.changeInstanceToPrepay(uuid, targetChargeType || 'daily', dur, s.account);
      }
    },
    {
      name: 'autodl_start_file_transfer',
      description: 'Start cross-instance file/directory copy (matches Web UI Copy tab). Path must match [0-9a-zA-Z_/-*]+, e.g., "/root/autodl-tmp/data".',
      inputSchema: {
        type: 'object',
        properties: {
          srcInstanceUuid: { type: 'string' },
          dstInstanceUuid: { type: 'string' },
          srcPath: { type: 'string' },
          sparse: { type: 'boolean', description: 'Optional sparse file transfer flag (default false).' }
        },
        required: ['srcInstanceUuid', 'dstInstanceUuid', 'srcPath']
      },
      async run({ srcInstanceUuid, dstInstanceUuid, srcPath, sparse = false }) {
        const s = requireLogin();
        const src = String(srcInstanceUuid || '').trim();
        const dst = String(dstInstanceUuid || '').trim();
        if (!src || !dst) throw new Error('srcInstanceUuid and dstInstanceUuid are required');
        if (src === dst) throw new Error('Source and destination instances must be different.');
        const paths = core.buildFileTransferPaths(srcPath);
        if (!paths) throw new Error('Invalid srcPath. Allowed chars: letters, digits, _, /, -, *');
        if (isDebug()) return { ok: true, simulated: true, srcInstanceUuid: src, dstInstanceUuid: dst, ...paths, sparse: Boolean(sparse) };
        const { cards } = await fetchCombinedInstances(s.account);
        const srcCard = cards.find(c => c.uuid === src);
        const dstCard = cards.find(c => c.uuid === dst);
        if (!srcCard) throw new Error(`Source instance not found: ${src}`);
        if (!dstCard) throw new Error(`Destination instance not found: ${dst}`);
        if (srcCard.regionSign && dstCard.regionSign && srcCard.regionSign !== dstCard.regionSign) {
          throw new Error(`Cross-region transfer blocked: source is in "${srcCard.regionSign}", destination is in "${dstCard.regionSign}".`);
        }
        const result = await engineHost.sessionMgr.api.startFileTransfer({
          src_instance_uuid: src,
          dst_instance_uuid: dst,
          src_path: paths.srcPath,
          dst_path: paths.dstPath,
          is_transfer_diff: false,
          ft_sparse: Boolean(sparse)
        }, s.account);
        return { ok: true, ...paths, result };
      }
    },
    {
      name: 'autodl_cancel_file_transfer',
      description: 'Cancel an ongoing file transfer between two instances.',
      inputSchema: {
        type: 'object',
        properties: {
          srcInstanceUuid: { type: 'string' },
          dstInstanceUuid: { type: 'string' }
        },
        required: ['srcInstanceUuid', 'dstInstanceUuid']
      },
      async run({ srcInstanceUuid, dstInstanceUuid }) {
        const s = requireLogin();
        const src = String(srcInstanceUuid || '').trim();
        const dst = String(dstInstanceUuid || '').trim();
        if (!src || !dst) throw new Error('srcInstanceUuid and dstInstanceUuid are required');
        if (isDebug()) return { ok: true, simulated: true, srcInstanceUuid: src, dstInstanceUuid: dst };
        const result = await engineHost.sessionMgr.api.cancelFileTransfer(src, dst, s.account);
        return { ok: true, result };
      }
    },
    {
      name: 'autodl_get_instance_access',
      description: 'Get direct SSH connection command, root password, and service URLs (JupyterLab / AutoPanel / 6006 / 6008) for an instance. Prefer this over adding SSH public keys unless the user explicitly requests passwordless login. Requires allowMutations=true because it returns root credentials (never written to audit logs).',
      inputSchema: {
        type: 'object',
        properties: { instanceUuid: { type: 'string' } },
        required: ['instanceUuid']
      },
      async run({ instanceUuid }) {
        const s = requireLogin();
        const { card } = await requireInstanceCard(instanceUuid, s.account);
        const sshCmd = card.ssh?.command || (card.ssh?.host && card.ssh?.port ? `ssh -p ${card.ssh.port} root@${card.ssh.host}` : '');
        const hasPwd = Boolean(card.ssh?.password);
        const ready = Boolean(card.isRunning && sshCmd && hasPwd);
        return {
          uuid: card.uuid,
          name: card.name,
          status: card.status,
          is_running: card.isRunning,
          ready,
          ssh_command: sshCmd,
          ssh_host: card.ssh?.host || '',
          ssh_port: card.ssh?.port || 0,
          root_password: card.ssh?.password || '',
          has_ssh_password: hasPwd,
          jupyter_url: card.services?.jupyterUrl || '',
          auto_panel_url: card.services?.autoPanelUrl || '',
          service_6006_url: card.services?.service6006Url || '',
          service_6008_url: card.services?.service6008Url || '',
          usage_note: ready
            ? 'Connect directly using ssh_command and root_password. Do NOT generate or call autodl_add_ssh_key unless the user explicitly asks for passwordless SSH key login.'
            : 'SSH credentials are not ready yet (instance may still be booting). Wait a few seconds and call autodl_get_instance_access again.'
        };
      }
    },
    {
      name: 'autodl_add_ssh_key',
      description: 'Add an OpenSSH public key to the logged-in AutoDL account (maximum 10 keys). ONLY call this when the user explicitly requests passwordless SSH key login; normal instances already provide direct ssh_command and root_password via autodl_get_instance_access.',
      inputSchema: {
        type: 'object',
        properties: {
          publicKey: { type: 'string' },
          note: { type: 'string' }
        },
        required: ['publicKey']
      },
      async run({ publicKey, note }) {
        const s = requireLogin();
        if (!core.validateSshPublicKey(publicKey)) throw new Error('Invalid OpenSSH public key.');
        if (isDebug()) return { ok: true, simulated: true };
        const cur = await engineHost.sessionMgr.api.listSshKeys(s.uid, s.account).catch(() => null);
        const list = Array.isArray(cur?.list) ? cur.list : (Array.isArray(cur) ? cur : []);
        if (list.length >= 10) throw new Error('SSH public key limit reached (10 / 10).');
        return engineHost.sessionMgr.api.addSshKey(publicKey, note || '', s.account);
      }
    },
    {
      name: 'autodl_delete_ssh_key',
      description: 'Delete an SSH public key by keyId.',
      inputSchema: { type: 'object', properties: { keyId: { type: ['number', 'string'] } }, required: ['keyId'] },
      async run({ keyId }) {
        const s = requireLogin();
        if (isDebug()) return { ok: true, simulated: true, keyId };
        return engineHost.sessionMgr.api.deleteSshKey(keyId, s.account);
      }
    },
    {
      name: 'autodl_update_settings',
      description: 'Update AutoDL Helper settings (intervalSeconds, language, theme, sound, desktop, debugMode, debugMockStock, debugMockInstances). WARNING: disabling debugMode switches mutation tools to real billable API calls.',
      inputSchema: {
        type: 'object',
        properties: {
          intervalSeconds: { type: 'number', minimum: 5 },
          language: { type: 'string', enum: ['auto', 'zh', 'en'] },
          theme: { type: 'string', enum: ['auto', 'light', 'dark'] },
          sound: { type: 'boolean' },
          desktop: { type: 'boolean' },
          debugMode: { type: 'boolean' },
          debugMockStock: { type: 'boolean' },
          debugMockInstances: { type: 'boolean' }
        }
      },
      async run(args = {}) {
        if (args.intervalSeconds !== undefined) {
          const n = Number(args.intervalSeconds);
          if (!Number.isInteger(n) || n < MIN_INTERVAL) {
            throw new Error(`intervalSeconds must be an integer >= ${MIN_INTERVAL}`);
          }
        }
        const saved = await engineHost.update(s => {
          const cur = core.normalizeSettings(s.settings);
          const next = core.normalizeSettings({ ...cur, ...args });
          s.settings = next;
          if (s.nextCycleAt) s.nextCycleAt = Math.min(s.nextCycleAt, Date.now() + next.intervalSeconds * 1000);
          core.setLang(core.resolveLang(next.language, { language: 'zh-CN' }));
          core.appendLog(s, Date.now(), core.tr('logSettingsUpdated'), next.debugMode ? 'warn' : 'neutral', 'sys', { ...next, via: 'mcp' });
          return next;
        });
        return { ok: true, settings: saved };
      }
    },
    {
      name: 'autodl_import_config',
      description: 'Import AutoDL Helper config JSON (settings and/or tasks, preserving active/intent-protected tasks like Web UI).',
      inputSchema: {
        type: 'object',
        properties: {
          config: { type: 'object', description: 'Export JSON object produced by autodl_export_config or Web UI Export.' }
        },
        required: ['config']
      },
      async run({ config }) {
        const result = await engineHost.update(s => {
          const out = core.applyImportedConfig(s, config);
          core.setLang(core.resolveLang(s.settings.language, { language: 'zh-CN' }));
          return out;
        });
        return { ok: true, ...result };
      }
    },
    {
      name: 'autodl_reset_config',
      description: 'Reset AutoDL Helper settings, non-intent tasks, events, and logs to defaults (preserves tasks with pending creation intent).',
      inputSchema: { type: 'object', properties: {} },
      async run() {
        const result = await engineHost.update(s => {
          const out = core.resetConfigState(s);
          core.setLang(core.resolveLang(s.settings.language, { language: 'zh-CN' }));
          return out;
        });
        return { ok: true, ...result };
      }
    },
    {
      name: 'autodl_clear_logs',
      description: 'Clear all stored diagnostic logs (matches Web UI Logs Clear button).',
      inputSchema: { type: 'object', properties: {} },
      async run() {
        await engineHost.update(s => { s.logs = []; });
        return { ok: true };
      }
    }
  ];

  const readToolMap = new Map(readTools.map(t => [t.name, t]));
  const writeToolMap = new Map(writeTools.map(t => [t.name, t]));
  const promptMap = new Map(MCP_PROMPTS.map(p => [p.name, p]));

  function publicToolSpec(tool) {
    return {
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema
    };
  }

  function publicPromptSpec(prompt) {
    return {
      name: prompt.name,
      description: prompt.description,
      arguments: prompt.arguments
    };
  }

  function getMeta() {
    return {
      endpointPath: '/mcp',
      instructions: SERVER_INSTRUCTIONS,
      readTools: readTools.map(t => t.name),
      writeTools: writeTools.map(t => t.name),
      readToolSpecs: readTools.map(publicToolSpec),
      writeToolSpecs: writeTools.map(publicToolSpec),
      prompts: MCP_PROMPTS.map(p => p.name),
      promptSpecs: MCP_PROMPTS.map(p => ({
        ...publicPromptSpec(p),
        samplePrompt: p.buildMessages({})[0]?.content?.text || ''
      }))
    };
  }

  function onConfigChange(nextCfg) {
    if (!nextCfg?.enabled) sessions.clear();
  }

  async function handleRpcMessage(msg, cfg, ctx = {}) {
    if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0') {
      return { response: { jsonrpc: '2.0', id: msg?.id ?? null, error: { code: -32600, message: 'Invalid Request' } } };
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
            capabilities: {
              tools: { listChanged: true },
              prompts: { listChanged: false }
            },
            serverInfo: { name: 'autodl-helper-mcp', version: core.SCRIPT_VERSION },
            instructions: SERVER_INSTRUCTIONS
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

    if (method === 'prompts/list') {
      return { response: { jsonrpc: '2.0', id, result: { prompts: MCP_PROMPTS.map(publicPromptSpec) } } };
    }

    if (method === 'prompts/get') {
      const name = String(params?.name || '');
      const prompt = promptMap.get(name);
      if (!prompt) {
        return { response: { jsonrpc: '2.0', id, error: { code: -32602, message: `Unknown prompt: ${name}` } } };
      }
      const args = params?.arguments && typeof params.arguments === 'object' ? params.arguments : {};
      return {
        response: {
          jsonrpc: '2.0',
          id,
          result: {
            description: prompt.description,
            messages: prompt.buildMessages(args)
          }
        }
      };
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
        const result = await tool.run(args, ctx);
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

    const abortCtrl = new AbortController();
    const onResClose = () => {
      if (!res.writableEnded) abortCtrl.abort();
    };
    res.on('close', onResClose);
    const rpcCtx = { signal: abortCtrl.signal };

    try {
      if (Array.isArray(body)) {
        const results = [];
        let sid = '';
        for (const item of body) {
          const out = await handleRpcMessage(item, cfg, rpcCtx);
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

      const out = await handleRpcMessage(body, cfg, rpcCtx);
      if (!out.response) {
        sendRpc(res, 202, null, out.sessionId ? { 'Mcp-Session-Id': out.sessionId } : {});
        return;
      }
      sendRpc(res, 200, out.response, out.sessionId ? { 'Mcp-Session-Id': out.sessionId } : {});
    } finally {
      res.removeListener('close', onResClose);
    }
  }

  return { handleRequest, getMeta, onConfigChange };
}
