  const SENSITIVE_KEY_RE = /token|authorization|cookie|password|secret|credential|phone|mobile|email|mail|id_card|real_name|open_id|union_id|remittance/i;
  const JWT_RE = /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
  function sanitizeLogMeta(value, depth = 0) {
    if (value == null) return value;
    if (typeof value === 'number' || typeof value === 'boolean') return Number.isNaN(value) ? 'NaN' : value;
    if (typeof value === 'string') {
      if (JWT_RE.test(value.trim())) return '[redacted]';
      return value.length > 400 ? `${value.slice(0, 400)}…` : value;
    }
    if (value instanceof Error) return { name: value.name, message: sanitizeLogMeta(value.message, depth + 1), ...(value.code ? { code: value.code } : {}) };
    if (depth >= 4) return '[depth-limit]';
    if (Array.isArray(value)) return value.slice(0, 20).map(item => sanitizeLogMeta(item, depth + 1));
    if (typeof value === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(value)) {
        if (SENSITIVE_KEY_RE.test(k)) out[k] = '[redacted]';
        else if (v !== undefined) out[k] = sanitizeLogMeta(v, depth + 1);
      }
      return out;
    }
    return String(value);
  }
  function maskAccount(account) {
    const raw = String(account || '');
    if (!raw) return '';
    const [id, sub] = raw.split(':');
    const maskedId = id.length > 8 ? `${id.slice(0, 4)}…${id.slice(-4)}` : '***';
    return sub ? `${maskedId}:${sub}` : maskedId;
  }
  function readMemoryInfo() {
    const m = globalThis.performance?.memory;
    if (!m || !Number.isFinite(m.usedJSHeapSize) || !Number.isFinite(m.totalJSHeapSize) || !Number.isFinite(m.jsHeapSizeLimit)) return null;
    const toMb = b => Math.round((b / (1024 * 1024)) * 10) / 10;
    return {
      usedMB: toMb(m.usedJSHeapSize),
      totalMB: toMb(m.totalJSHeapSize),
      limitMB: toMb(m.jsHeapSizeLimit),
      ratio: m.jsHeapSizeLimit > 0 ? Math.round((m.usedJSHeapSize / m.jsHeapSizeLimit) * 1000) / 10 : 0
    };
  }
  function appendLog(state, at, text, kind = 'neutral', scope = 'sys', meta = null) {
    if (!Array.isArray(state.logs)) state.logs = [];
    const cleanMeta = meta && typeof meta === 'object' ? sanitizeLogMeta(meta) : null;
    state.logs.unshift({
      at,
      text: sanitizeLogMeta(String(text || '')),
      ...(kind && kind !== 'neutral' ? { kind } : {}),
      ...(scope && scope !== 'sys' ? { scope } : {}),
      ...(cleanMeta && Object.keys(cleanMeta).length ? { meta: cleanMeta } : {})
    });
    if (state.logs.length > LOG_MAX_ENTRIES) state.logs = state.logs.slice(0, LOG_MAX_ENTRIES);
  }
  function summarizeApiPath(path) {
    const raw = String(path || '');
    const [base, query] = raw.split('?');
    if (!query) return base;
    const params = new URLSearchParams(query);
    const keep = [];
    for (const [k, v] of params.entries()) {
      if (!SENSITIVE_KEY_RE.test(k)) keep.push(`${k}=${v}`);
    }
    return keep.length ? `${base}?${keep.join('&')}` : base;
  }
  function buildLogExportData(state, env = {}, nowIso = new Date().toISOString()) {
    const logs = Array.isArray(state?.logs) ? state.logs : [];
    const tasks = Array.isArray(state?.tasks) ? state.tasks : [];
    return {
      format: 'autodl-helper-logs',
      version: 1,
      appVersion: VERSION,
      scriptVersion: SCRIPT_VERSION,
      channel: CHANNEL,
      buildSha: BUILD_SHA,
      exportedAt: nowIso,
      env: sanitizeLogMeta({
        ...env,
        jsHeap: env.jsHeap !== undefined ? env.jsHeap : readMemoryInfo(),
        taskCount: tasks.length,
        logCount: logs.length
      }),
      settings: normalizeSettings(state?.settings),
      tasks: tasks.map(t => ({
        ...clone(t),
        account: maskAccount(t?.account)
      })),
      events: clone(Array.isArray(state?.events) ? state.events : []),
      logs: logs.map(l => ({
        at: l.at,
        time: new Date(l.at).toISOString(),
        kind: l.kind || 'neutral',
        scope: l.scope || 'sys',
        text: sanitizeLogMeta(l.text),
        ...(l.meta ? { meta: sanitizeLogMeta(l.meta) } : {})
      }))
    };
  }
  function diagnoseMachines(rows, c) {
    const skipped = {
      gpuOrIdle: 0, cpuTotal: 0, cpuPerGpu: 0, memory: 0,
      offline: 0, slotFull: 0, unhealthy: 0, region: 0, diskExpand: 0, driver: 0, arch: 0, cuda: 0
    };
    const expandGb = Math.max(c.minExpandGb || 0, c.expandGb || 0);
    const requiredMemGb = c.minMemoryGb || 0;
    const sampleRejected = [];
    let matched = 0, minMem = Infinity, maxMem = -Infinity;
    for (const m of rows) {
      const memGb = Number.isFinite(m.mem_per_gpu) ? Math.round((m.mem_per_gpu * c.gpuCount / GiB) * 10) / 10 : null;
      if (memGb !== null && memGb > 0) {
        if (memGb < minMem) minMem = memGb;
        if (memGb > maxMem) maxMem = memGb;
      }
      const reasons = [];
      if (!c.gpus.includes(m.gpu_name) || !(m.gpu_idle_num >= c.gpuCount)) reasons.push('gpuOrIdle');
      if (c.minCpuCores > 0 && !(m.cpu_per_gpu * c.gpuCount >= c.minCpuCores)) reasons.push('cpuTotal');
      if (c.minCpuPerGpu > 0 && !(m.cpu_per_gpu >= c.minCpuPerGpu)) reasons.push('cpuPerGpu');
      if (requiredMemGb > 0 && !(m.mem_per_gpu * c.gpuCount >= requiredMemGb * GiB)) reasons.push('memory');
      if ([3, 4, 5, 6].includes(Number(m.on_line))) reasons.push('offline');
      if (m.max_instance_num != null && Number(m.max_instance_num) <= Number(m.binding_instance_num)) reasons.push('slotFull');
      if ((m.health_status != null && Number(m.health_status) !== 0) || (m.heart_status != null && Number(m.heart_status) !== 0)) reasons.push('unhealthy');
      if (!c.regions.some(r => r.signs.includes(m.region_sign))) reasons.push('region');
      if (expandGb > 0 && !(m.max_data_disk_expand_size >= expandGb * GiB)) reasons.push('diskExpand');
      if (c.driver?.mode === 'minimum') {
        const d = compareVersion(m.driver_version, c.driver.value);
        if (d === null || d < 0) reasons.push('driver');
      }
      if (c.driver?.mode === 'exact' && !c.driver.value.split(/[,，\s]+/).some(v => compareVersion(m.driver_version, v) === 0)) reasons.push('driver');
      if (c.image?.chip_corp && c.image.chip_corp !== m.chip_corp) reasons.push('arch');
      if (c.image?.cpu_arch && c.image.cpu_arch !== m.cpu_arch) reasons.push('arch');
      if (m.chip_corp === 'nvidia' && c.image?.cuda && m.highest_cuda_version) {
        const d = compareVersion(m.highest_cuda_version, c.image.cuda);
        if (d !== null && d < 0) reasons.push('cuda');
      }
      if (!reasons.length) matched++;
      else {
        for (const r of reasons) skipped[r]++;
        if (sampleRejected.length < 3) {
          sampleRejected.push({
            id: m.machine_id, gpu: m.gpu_name, region: m.region_sign || m.region_name,
            idle: m.gpu_idle_num, memGb, cpuPerGpu: m.cpu_per_gpu,
            maxExpandGb: Number.isFinite(m.max_data_disk_expand_size) ? Math.round(m.max_data_disk_expand_size / GiB) : null,
            driver: m.driver_version || null, reasons
          });
        }
      }
    }
    const activeSkipped = Object.fromEntries(Object.entries(skipped).filter(([, v]) => v > 0));
    const memStats = minMem <= maxMem ? { minGb: minMem, maxGb: maxMem, requiredGb: requiredMemGb } : { minGb: null, maxGb: null, requiredGb: requiredMemGb };
    return { total: rows.length, matched, memStats, skipped: activeSkipped, ...(sampleRejected.length ? { sampleRejected } : {}) };
  }
