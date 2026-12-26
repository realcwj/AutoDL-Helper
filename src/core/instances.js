  function clampPct(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return null;
    return Math.min(100, Math.max(0, n));
  }
  function ratioPct(used, total) {
    const u = Number(used), t = Number(total);
    if (!Number.isFinite(u) || !Number.isFinite(t) || t <= 0) return null;
    return clampPct((u / t) * 100);
  }
  const TRANSITION_INSTANCE_STATES = new Set([
    'shutting_down', 'starting', 'creating', 'created', 're_init', 're_initing',
    'releasing', 'removing', 'pulling_image', 'pulling_in_creating', 'pulled_in_creating',
    'cloning', 'copying_data', 'migrating', 'restart', 'restarting', 'oss_merged'
  ]);
  function hasTransitionInstances(items = []) {
    return (Array.isArray(items) ? items : []).some(it => it && TRANSITION_INSTANCE_STATES.has(String(it.status || '').trim()));
  }
  function safeServiceHttpsUrl(domain, pathWithQuery = '') {
    const raw = String(domain || '').trim();
    if (!raw) return '';
    const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}${pathWithQuery}`;
    try {
      const u = new URL(candidate);
      if (u.protocol !== 'https:') return '';
      return u.href;
    } catch { return ''; }
  }
  function buildInstanceServiceUrls(row = {}) {
    const r = row && typeof row === 'object' ? row : {};
    const jPort = Number(r.jupyter_port) || 0;
    const token = r.jupyter_token ? encodeURIComponent(String(r.jupyter_token)) : '';
    const title = r.name ? encodeURIComponent(String(r.name)) : '';
    const jQuery = token ? `/jupyter?token=${token}${title ? `&title=${title}` : ''}` : '/jupyter';
    const apQuery = token ? `/?token=${token}` : '/';
    let jupyterUrl = '';
    let autoPanelUrl = '';
    if (jPort === 0 && r.jupyter_domain) {
      jupyterUrl = safeServiceHttpsUrl(r.jupyter_domain, jQuery);
      if (r.has_auto_panel) autoPanelUrl = safeServiceHttpsUrl(r.jupyter_domain, apQuery);
    } else if (jPort > 0 && jPort <= 65535 && r.proxy_host) {
      const host = String(r.proxy_host).trim();
      if (/^[A-Za-z0-9.-]+$/.test(host)) {
        jupyterUrl = `http://${host}:${jPort}${jQuery}`;
        if (r.has_auto_panel) autoPanelUrl = `http://${host}:${jPort}${apQuery}`;
      }
    }
    return {
      jupyterUrl,
      autoPanelUrl,
      service6006Url: safeServiceHttpsUrl(r.service_6006_domain),
      service6008Url: safeServiceHttpsUrl(r.service_6008_domain),
      hasAutoPanel: Boolean(r.has_auto_panel)
    };
  }
  function validatePrivateImageName(name) {
    const s = String(name ?? '').trim();
    return s.length >= 1 && s.length <= 32;
  }
  function validateSshPublicKey(key) {
    const s = String(key ?? '').trim();
    if (!s || s.includes('\n') || s.includes('\r')) return false;
    return /^(ssh-(rsa|ed25519|dss)|ecdsa-sha2-nistp(256|384|521)|sk-(ssh-ed25519|ecdsa-sha2-nistp256)@openssh\.com)\s+[A-Za-z0-9+/=]{16,}(\s+.*)?$/.test(s);
  }
  function buildChangeImagePayload(instanceUuid, image) {
    const uuid = String(instanceUuid || '').trim();
    const img = image && typeof image === 'object' ? image : {};
    if (img.type === 'base') return { instance_uuid: uuid, base_image_uuid: String(img.uuid || '') };
    if (img.type === 'private') return { instance_uuid: uuid, private_image_uuid: String(img.uuid || '') };
    if (img.type === 'community') {
      return {
        instance_uuid: uuid,
        reproduction_uuid: String(img.uuid || ''),
        reproduction_id: Number(img.image_id) || 0,
        cg_application_uuid: '',
        cg_application_info: { image_id: 0, app_name: '', current_version: '', current_version_id: 0 }
      };
    }
    if (img.type === 'app') {
      return {
        instance_uuid: uuid,
        reproduction_uuid: '',
        reproduction_id: 0,
        cg_application_uuid: String(img.uuid || ''),
        cg_application_info: {
          image_id: Number(img.image_id) || 0,
          app_name: String(img.app_name || img.name || ''),
          current_version: String(img.version || ''),
          current_version_id: Number(img.version_id) || 0
        }
      };
    }
    throw new Error(tr('errInvalidResponse'));
  }
  function buildFileTransferPaths(rawSourcePath) {
    const clean = String(rawSourcePath ?? '').trim();
    if (!clean || !/^[0-9a-zA-Z_/\-*]+$/.test(clean)) return null;
    const parts = clean.split('/');
    parts.splice(parts.length - 1, 1);
    const dstPath = parts.join('/') || '/';
    const srcPath = clean.endsWith('/') ? `${clean}*` : clean;
    return { srcPath, dstPath };
  }
  function parseInstanceUsage(usage, fallback = null) {
    const u = usage && typeof usage === 'object' ? usage : null;
    const f = fallback && typeof fallback === 'object' ? fallback : null;
    const cpuPct = clampPct(u?.cpu_usage_percent ?? f?.cpu_usage_percent);
    const memPct = clampPct(u?.mem_usage_percent ?? f?.mem_usage_percent);
    const sysDiskPct = ratioPct(u?.root_fs_used_size ?? f?.root_fs_used_size, u?.root_fs_total_size ?? f?.root_fs_total_size)
      ?? (f?.root_fs_used_rate != null ? clampPct(Number(f.root_fs_used_rate) * 100) : null);
    const dataDiskPct = ratioPct(u?.data_disk_used_size, u?.data_disk_total_size);
    return { cpuPct, memPct, sysDiskPct, dataDiskPct };
  }
  function formatInstanceCardData(row = {}) {
    const r = row && typeof row === 'object' ? row : {};
    const status = String(r.status || '').trim();
    const isRunning = status === 'running';
    const isShutdown = shutdownStates.has(status);
    const tone = isRunning ? 'running' : isShutdown ? 'shutdown' : 'pending';
    const chargeType = String(r.charge_type || '').trim();
    const hourlyMilli = chargeType === 'payg' && Number.isFinite(Number(r.payg_price)) ? Number(r.payg_price) : null;
    const gpuLabel = String(r.snapshot_gpu_alias_name || r.gpu_name || tr('gpuUnknown')).trim();
    const regionParts = [String(r.region_name || r.region_sign || '').trim(), String(r.machine_alias || '').trim()].filter(Boolean);
    const memLimitGb = Number.isFinite(Number(r.mem_limit_in_byte)) && Number(r.mem_limit_in_byte) > 0
      ? Math.round((Number(r.mem_limit_in_byte) / GiB) * 10) / 10
      : null;
    const dataExpandGb = Number.isFinite(Number(r.expand_data_disk_size)) && Number(r.expand_data_disk_size) > 0
      ? Math.round(Number(r.expand_data_disk_size) / GiB)
      : 0;
    const timedAt = r.timed_shutdown_at?.Valid && r.timed_shutdown_at?.Time ? String(r.timed_shutdown_at.Time) : '';
    const expiredAt = r.expired_at?.Valid && r.expired_at?.Time ? String(r.expired_at.Time) : '';
    return {
      id: Number(r.id) || 0,
      uuid: String(r.uuid || '').trim(),
      machineId: String(r.machine_id || '').trim(),
      isMock: Boolean(r.is_debug_mock || String(r.uuid || '').startsWith('DEBUG-INST-')),
      name: String(r.name || '').trim(),
      regionLabel: regionParts.join(' / '),
      regionSign: String(r.region_sign || '').trim(),
      status,
      tone,
      startMode: String(r.start_mode || '').trim(),
      isRunning,
      isShutdown,
      gpuLabel,
      gpuCount: Number.isInteger(Number(r.req_gpu_amount)) && Number(r.req_gpu_amount) > 0 ? Number(r.req_gpu_amount) : 1,
      chargeType,
      hourlyMilli,
      cpuLimit: Number.isFinite(Number(r.cpu_limit)) && Number(r.cpu_limit) > 0 ? Number(r.cpu_limit) : null,
      memLimitGb,
      dataExpandGb,
      diskHealth: String(r.disk_health_status || '').trim(),
      oomKilled: Boolean(r.oom_killed),
      timedShutdownAt: timedAt,
      expiredAt,
      usage: parseInstanceUsage(r.usage_info, r),
      ssh: {
        command: String(r.ssh_command || '').trim(),
        host: String(r.proxy_host || '').trim(),
        port: Number(r.ssh_port) || 0,
        password: String(r.root_password || '')
      },
      services: buildInstanceServiceUrls(r)
    };
  }
  function validateCustomSshPwd(pwd) {
    const s = String(pwd ?? '');
    if (!s) return true;
    return s.length >= 12 && /[A-Z]/.test(s) && /[^A-Za-z0-9\s]/.test(s);
  }
  function formatTimedShutdownInput(value) {
    const raw = String(value ?? '').trim();
    if (!raw) return '';
    const m = raw.match(/^(\d{4}-\d{2}-\d{2})[T\s](\d{2}:\d{2})/);
    if (!m) return null;
    return `${m[1]} ${m[2]}`;
  }
  function summarizeInstancesKpi(items = []) {
    const list = Array.isArray(items) ? items : [];
    let running = 0, shutdown = 0, runningPaygMilli = 0;
    for (const item of list) {
      if (item.isRunning) {
        running++;
        if (item.hourlyMilli != null && item.hourlyMilli > 0) runningPaygMilli += item.hourlyMilli;
      } else if (item.isShutdown) {
        shutdown++;
      }
    }
    return { total: list.length, running, shutdown, runningPaygMilli };
  }
  function filterManagedInstances(items = [], { query = '', status = 'all' } = {}) {
    const q = String(query || '').trim().toLowerCase();
    return (Array.isArray(items) ? items : []).filter(item => {
      if (status === 'running' && !item.isRunning) return false;
      if (status === 'shutdown' && !item.isShutdown) return false;
      if (!q) return true;
      const hay = [item.uuid, item.name, item.regionLabel, item.regionSign, item.gpuLabel, item.status, formatInstanceStatus(item.status)].join(' ').toLowerCase();
      return hay.includes(q);
    });
  }
  function buildDebugMockInstances(regionRows = []) {
    const firstValid = (Array.isArray(regionRows) ? regionRows : []).find(r => r && r.region_sign && r.visible === 'all' && r.used_for === 'all')
      || (Array.isArray(regionRows) ? regionRows : []).find(r => r && r.region_sign)
      || null;
    const regionSign = String(firstValid?.region_sign || 'west-B');
    const regionName = String(firstValid?.region_name || '西北B区');
    return [
      {
        uuid: 'DEBUG-INST-SHUTDOWN', is_debug_mock: true, name: tr('debugMockInstShutdownName'),
        machine_id: 'debug-machine-1', machine_alias: 'mock-01',
        region_sign: regionSign, region_name: regionName,
        status: 'shutdown', start_mode: 'gpu', charge_type: 'payg',
        snapshot_gpu_alias_name: 'RTX 4090', req_gpu_amount: 1, payg_price: 2180,
        cpu_limit: 16, mem_limit_in_byte: 64 * GiB, expand_data_disk_size: 50 * GiB,
        disk_health_status: 'normal', oom_killed: false, timed_shutdown_at: { Valid: false, Time: '' }
      },
      {
        uuid: 'DEBUG-INST-NONGPU', is_debug_mock: true, name: tr('debugMockInstNonGpuName'),
        machine_id: 'debug-machine-2', machine_alias: 'mock-02',
        region_sign: regionSign, region_name: regionName,
        status: 'running', start_mode: 'non_gpu', charge_type: 'payg',
        snapshot_gpu_alias_name: 'RTX 4090D', req_gpu_amount: 1, payg_price: 500,
        cpu_limit: 8, mem_limit_in_byte: 32 * GiB, expand_data_disk_size: 20 * GiB,
        disk_health_status: 'normal', oom_killed: false, timed_shutdown_at: { Valid: false, Time: '' },
        usage_info: { cpu_usage_percent: 6, mem_usage_percent: 18, root_fs_used_size: 4 * GiB, root_fs_total_size: 30 * GiB, data_disk_used_size: 2 * GiB, data_disk_total_size: 50 * GiB }
      },
      {
        uuid: 'DEBUG-INST-RUNNING', is_debug_mock: true, name: tr('debugMockInstRunningName'),
        machine_id: 'debug-machine-3', machine_alias: 'mock-03',
        region_sign: regionSign, region_name: regionName,
        status: 'running', start_mode: 'gpu', charge_type: 'payg',
        snapshot_gpu_alias_name: 'L20', req_gpu_amount: 1, payg_price: 1980,
        cpu_limit: 12, mem_limit_in_byte: 48 * GiB, expand_data_disk_size: 0,
        disk_health_status: 'normal', oom_killed: false, timed_shutdown_at: { Valid: false, Time: '' },
        ssh_command: 'ssh -p 22222 root@mock.autodl.local', proxy_host: 'mock.autodl.local', ssh_port: 22222, root_password: 'mock-only-password',
        usage_info: { cpu_usage_percent: 24, mem_usage_percent: 51, root_fs_used_size: 6 * GiB, root_fs_total_size: 30 * GiB, data_disk_used_size: 5 * GiB, data_disk_total_size: 50 * GiB }
      }
    ];
  }
  function buildDebugMockSnapshot(source) {
    return {
      machine_info_snapshot: {
        gpu_name: source?.snapshot_gpu_alias_name || 'RTX 4090',
        max_instance_disk_size: 50 * GiB
      },
      expand_data_disk_size: Number(source?.expand_data_disk_size) || 0,
      image: {
        image_type: 'public',
        image_name: 'mock-base-image',
        chip_corp: 'nvidia',
        cpu_arch: 'x86',
        cuda_version: '12.1'
      }
    };
  }
