  // 平台数据与主机筛选
  function compareVersion(a, b) {
    const parts = v => /^\d+(?:\.\d+)*$/.test(String(v).trim()) ? String(v).trim().split('.').map(Number) : null;
    const x = parts(a), y = parts(b);
    if (!x || !y) return null;
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const d = (x[i] || 0) - (y[i] || 0);
      if (d) return Math.sign(d);
    }
    return 0;
  }
  function groupRegions(rows) {
    const groups = new Map();
    for (const r of rows) {
      if (r.visible !== 'all' || r.used_for !== 'all') continue;
      const key = r.data_center || r.region_name;
      if (!groups.has(key)) groups.set(key, { id: key, name: r.region_name, signs: [] });
      groups.get(key).signs.push(r.region_sign);
    }
    return [...groups.values()];
  }
  function flattenImages(nodes, path = [], out = []) {
    for (const node of nodes) {
      const label = node.label_name;
      if (node.children) flattenImages(node.children, [...path, String(label)], out);
      else if (label && typeof label === 'object' && label.uuid) out.push({
        type: 'base', uuid: label.uuid, name: [...path, label.v].join(' / '),
        chip_corp: label.chip_corp, cpu_arch: label.cpu_arch, cuda: label.v
      });
    }
    return out;
  }
  function imageCascadeLevels(nodes, selectedPath = []) {
    const levels = [];
    let current = Array.isArray(nodes) ? nodes : [];
    let leaf = null;
    for (let depth = 0; current.length; depth++) {
      const options = [];
      let nextNodes = [];
      const wanted = selectedPath[depth] ?? '';
      let chosen = '';
      for (const node of current) {
        const lbl = node?.label_name;
        if (node?.children && Array.isArray(node.children)) {
          const text = String(lbl ?? '').trim();
          if (!text) continue;
          options.push({ label: text, value: text, isLeaf: false });
          if (text === wanted) {
            chosen = text;
            nextNodes = node.children;
          }
        } else if (lbl && typeof lbl === 'object' && lbl.uuid) {
          const text = String(lbl.v || lbl.uuid);
          const value = text;
          options.push({ label: text, value, isLeaf: true, uuid: lbl.uuid });
          if (value === wanted || lbl.uuid === wanted) {
            chosen = value;
            leaf = {
              type: 'base',
              uuid: lbl.uuid,
              name: [...levels.map(l => l.selected), text].join(' / '),
              chip_corp: lbl.chip_corp,
              cpu_arch: lbl.cpu_arch,
              cuda: lbl.v
            };
          }
        }
      }
      if (!options.length) break;
      levels.push({ depth, options, selected: chosen });
      if (!chosen || leaf) break;
      current = nextNodes;
    }
    return { levels, leaf };
  }
  function regionalGpuOptions(rows, catalog) {
    // 保留暂时没有空闲卡的型号，仍可用它建立持续监控任务。
    const names = new Set(rows.flatMap(row => Object.keys(row)));
    return catalog.filter(g => names.has(g.gpu_name) && g.chip_corp !== 'cpu')
      .map(g => ({ ...g, id: g.gpu_name, name: g.gpu_name }));
  }
  function availableDrivers(rows) {
    return [...new Set(rows.map(r => String(r.driver_version || '').trim()).filter(v => compareVersion(v, '0') !== null))]
      .sort((a, b) => compareVersion(b, a));
  }
  const INSTANCE_STATUS_KEYS = {
    running: 'instStatusRunning',
    shutdown: 'instStatusShutdown',
    shutting_down: 'instStatusShuttingDown',
    starting: 'instStatusStarting',
    creating: 'instStatusCreating',
    re_init: 'instStatusReInit',
    re_initing: 'instStatusReInit',
    create_failed: 'instStatusCreateFailed',
    re_init_failed: 'instStatusReInitFailed',
    shutdown_by_starting_error: 'instStatusShutdownStartErr',
    shutdown_by_running_error: 'instStatusShutdownRunErr',
    releasing: 'instStatusReleasing',
    released: 'instStatusReleased',
    pulling_image: 'instStatusPullingImage',
    cloning: 'instStatusCloning',
    copying_data: 'instStatusCopyingData',
    migrating: 'instStatusMigrating',
    restart: 'instStatusRestarting',
    restarting: 'instStatusRestarting'
  };
  function formatInstanceStatus(status) {
    const raw = String(status || '').trim();
    const key = INSTANCE_STATUS_KEYS[raw];
    return key ? tr(key) : raw;
  }
  function instanceDisplay(row) {
    return { gpu: row.snapshot_gpu_alias_name || row.gpu_name || tr('gpuUnknown'),
      status: formatInstanceStatus(row.status), tone: row.status === 'running' ? 'running' : shutdownStates.has(row.status) ? 'shutdown' : 'pending',
      mode: row.start_mode === 'non_gpu' ? tr('nonGpuMode') : '', count: row.req_gpu_amount || '?' };
  }
  function priceRange(c) {
    return { min: c.minGpuPriceYuan ?? c.exactGpuPriceYuan ?? 0, max: c.maxGpuPriceYuan ?? c.exactGpuPriceYuan ?? 0 };
  }
  function matchesPrice(quote, c) {
    const { min, max } = priceRange(c);
    return (!min || quote.gpuHourlyMilli >= Math.round(min * 1000) * c.gpuCount) &&
      (!max || quote.gpuHourlyMilli <= Math.round(max * 1000) * c.gpuCount);
  }
  const yuan = milli => Number((milli / 1000).toFixed(4));
  function matchesMachine(m, c) {
    if (!c.gpus.includes(m.gpu_name) || !(m.gpu_idle_num >= c.gpuCount)) return false;
    if (c.minCpuCores > 0 && !(m.cpu_per_gpu * c.gpuCount >= c.minCpuCores)) return false;
    if (c.minCpuPerGpu > 0 && !(m.cpu_per_gpu >= c.minCpuPerGpu)) return false;
    if (c.minMemoryGb > 0 && !(m.mem_per_gpu * c.gpuCount >= c.minMemoryGb * GiB)) return false;
    if ([3, 4, 5, 6].includes(Number(m.on_line))) return false;
    if (m.max_instance_num != null && Number(m.max_instance_num) <= Number(m.binding_instance_num)) return false;
    if (m.health_status != null && Number(m.health_status) !== 0) return false;
    if (m.heart_status != null && Number(m.heart_status) !== 0) return false;
    if (!c.regions.some(r => r.signs.includes(m.region_sign))) return false;
    const expandGb = Math.max(Number(c.minExpandGb) || 0, Number(c.expandGb) || 0);
    if (expandGb > 0 && !(m.max_data_disk_expand_size >= expandGb * GiB)) return false;
    if (c.driver?.mode === 'minimum') {
      const d = compareVersion(m.driver_version, c.driver.value);
      if (d === null || d < 0) return false;
    }
    if (c.driver?.mode === 'exact' && !c.driver.value.split(/[,，\s]+/).some(v => compareVersion(m.driver_version, v) === 0)) return false;
    if (c.image?.chip_corp && c.image.chip_corp !== m.chip_corp) return false;
    if (c.image?.cpu_arch && c.image.cpu_arch !== m.cpu_arch) return false;
    // 没有 CUDA 筛选项；只排除网站明确不兼容的镜像/主机组合。
    if (m.chip_corp === 'nvidia' && c.image?.cuda && m.highest_cuda_version) {
      const d = compareVersion(m.highest_cuda_version, c.image.cuda);
      if (d !== null && d < 0) return false;
    }
    return true;
  }
  function sortMachines(rows, c) {
    const rank = m => [c.gpus.indexOf(m.gpu_name), c.regions.findIndex(r => r.signs.includes(m.region_sign))];
    return rows.filter(m => matchesMachine(m, c)).sort((a, b) => {
      const x = rank(a), y = rank(b);
      return x[0] - y[0] || x[1] - y[1] || String(a.machine_id).localeCompare(String(b.machine_id));
    });
  }
  function validateNew(c) {
    if (!c.gpus?.length || !c.regions?.length || !c.image?.uuid) throw new Error(tr('errValidateRequired'));
    if (!Number.isInteger(c.gpuCount) || c.gpuCount < 1) throw new Error(tr('errValidateGpuCount'));
    if (![c.minExpandGb, c.expandGb].every(x => Number.isInteger(x) && x >= 0)) throw new Error(tr('errValidateDisk'));
    if (c.minMemoryGb !== undefined && (!Number.isFinite(c.minMemoryGb) || c.minMemoryGb < 0)) throw new Error(tr('errValidateMem'));
    for (const key of ['minCpuCores', 'minCpuPerGpu', 'minGpuPriceYuan', 'maxGpuPriceYuan']) {
      if (c[key] !== undefined && (!Number.isFinite(c[key]) || c[key] < 0)) throw new Error(tr('errValidateCpuPrice'));
    }
    const { min, max } = priceRange(c);
    if (max > 0 && min > max) throw new Error(tr('errValidatePriceOrder'));
    if ([min, max].some(v => Math.abs(v * 1000 - Math.round(v * 1000)) > 1e-8)) throw new Error(tr('errValidatePriceDigits'));
    if (!c.driver || typeof c.driver !== 'object') throw new Error(tr('errValidateDriverMin'));
    if (c.driver.mode === 'minimum' && compareVersion(c.driver.value, '0') === null) throw new Error(tr('errValidateDriverMin'));
    if (c.driver.mode === 'exact' && !c.driver.value.split(/[,，\s]+/).filter(Boolean).length) throw new Error(tr('errValidateDriverExactEmpty'));
    if (c.driver.mode === 'exact' && c.driver.value.split(/[,，\s]+/).filter(Boolean).some(v => compareVersion(v, '0') === null)) throw new Error(tr('errValidateDriverExactFormat'));
  }
