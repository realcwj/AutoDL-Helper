// ==UserScript==
// @name         AutoDL 抢卡脚本
// @namespace    autodl-card-helper
// @version      1.0.0
// @homepageURL  https://github.com/JuntaoTang/AutoDL-GPU-Catcher
// @supportURL   https://github.com/JuntaoTang/AutoDL-GPU-Catcher/issues
// @updateURL    none
// @description  多实例抢开机、多任务抢新实例、刷新恢复和可选 Server酱通知
// @match        https://www.autodl.com/*
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addValueChangeListener
// @grant        GM_xmlhttpRequest
// @grant        GM_notification
// @connect      sctapi.ftqq.com
// @connect      *.push.ft07.com
// ==/UserScript==

(function () {
  'use strict';

  const VERSION = '1.0.0';
  const NAME = 'AutoDL 抢卡脚本';
  const KEY = 'autodl-helper-v1';
  const GiB = 1024 ** 3;
  const MIN_INTERVAL_SECONDS = 5;
  const DEFAULT_SETTINGS = { intervalSeconds: 10, sound: false, desktop: true, serverChan: false, sendKey: '' };
  const active = t => t?.status === 'active';
  const awaitingReconciliation = t => t?.status === 'cancelled' && !!t.intent;
  const monitored = t => active(t) || awaitingReconciliation(t);
  const uid = () => globalThis.crypto.randomUUID();
  const fresh = () => ({ version: 1, nextCycleAt: 0, settings: { ...DEFAULT_SETTINGS }, tasks: [], events: [], logs: [] });
  const clone = x => JSON.parse(JSON.stringify(x));
  // 只有确认未受理的前置校验错误，才允许清除创建意图并再次下单。
  const rejectedCodes = new Set(['AuthorizeFailed', 'AccountChanged', 'TORecharge', 'TORealName', 'MachineGpuNumUpdateFailed']);
  const canRemoveTask = t => !!t && !active(t) && !t.intent;
  function appendLog(state, at, text) {
    state.logs.unshift({ at, text });
    state.logs = state.logs.slice(0, 100);
  }
  function removeTask(state, id) {
    const task = state.tasks.find(t => t.id === id);
    if (!task) return;
    if (!canRemoveTask(task)) throw new Error('任务仍在运行或创建结果待核对，暂不能移除记录');
    state.tasks = state.tasks.filter(t => t.id !== id);
    state.events = state.events.filter(e => e.id !== id);
  }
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
  function instanceDisplay(row) {
    return { gpu: row.snapshot_gpu_alias_name || row.gpu_name || '型号未知',
      status: row.status, tone: row.status === 'running' ? 'running' : shutdownStates.has(row.status) ? 'shutdown' : 'pending',
      mode: row.start_mode === 'non_gpu' ? '无卡模式' : '', count: row.req_gpu_amount || '?' };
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
    if (!c.regions.some(r => r.signs.includes(m.region_sign))) return false;
    const expandGb = Math.max(c.minExpandGb, c.expandGb);
    if (expandGb > 0 && !(m.max_data_disk_expand_size >= expandGb * GiB)) return false;
    if (c.driver.mode === 'minimum') {
      const d = compareVersion(m.driver_version, c.driver.value);
      if (d === null || d < 0) return false;
    }
    if (c.driver.mode === 'exact' && !c.driver.value.split(/[,，\s]+/).some(v => compareVersion(m.driver_version, v) === 0)) return false;
    if (c.image.chip_corp && c.image.chip_corp !== m.chip_corp) return false;
    if (c.image.cpu_arch && c.image.cpu_arch !== m.cpu_arch) return false;
    // 没有 CUDA 筛选项；只排除网站明确不兼容的镜像/主机组合。
    if (m.chip_corp === 'nvidia' && c.image.cuda && m.highest_cuda_version) {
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
  // 创建与克隆
  function createPayload(task, machine) {
    const c = task.config, disk = c.expandGb * GiB;
    return { instance_info: { machine_id: machine.machine_id, charge_type: 'payg', req_gpu_amount: c.gpuCount,
      base_image_uuid: c.image.type === 'base' ? c.image.uuid : '',
      private_image_uuid: c.image.type === 'private' ? c.image.uuid : '',
      reproduction_uuid: '', reproduction_id: 0, cg_application_uuid: '',
      cg_application_info: { image_name: '', current_version_id: 0, current_version: '', image_id: 0 },
      instance_name: task.marker, expand_data_disk: disk },
    price_info: { coupon_id_list: [], machine_id: machine.machine_id, charge_type: 'payg',
      duration: 1, num: c.gpuCount, expand_data_disk: disk } };
  }
  function isGpuRunning(row) { return row.status === 'running' && row.start_mode === 'gpu'; }
  function cloneSourceConfig(source, snapshot, regions) {
    const machine = snapshot.machine_info_snapshot, image = snapshot.image;
    const region = groupRegions(regions).find(r => r.signs.includes(source.region_sign));
    const gpu = machine?.gpu_name || source.snapshot_gpu_alias_name;
    const extra = Number(snapshot.expand_data_disk_size ?? source.expand_data_disk_size);
    const base = Number(machine?.max_instance_disk_size);
    if (!region || !gpu || !image || !Number.isInteger(source.req_gpu_amount) || source.req_gpu_amount < 1 ||
      !Number.isFinite(extra) || extra < 0 || !Number.isFinite(base) || base <= 0) {
      throw new Error('无法确认源实例的地区、显卡或数据盘容量，保留任务等待核对');
    }
    return { gpus: [gpu], gpuCount: source.req_gpu_amount, regions: [region], driver: { mode: 'any', value: '' },
      minExpandGb: 0, expandGb: Math.ceil(extra / GiB), sourceDataBytes: base + extra,
      image: { type: source.private_image_uuid ? 'private' : 'base', uuid: source.private_image_uuid || image.image_name || '',
        name: '源实例系统盘', chip_corp: image.chip_corp, cpu_arch: image.cpu_arch, cuda: image.cuda_version },
      cloneImage: { base_image_uuid: image.image_type === 'public' ? image.image_name : '',
        private_image_uuid: source.private_image_uuid || '', reproduction_uuid: source.reproduction_uuid || '',
        reproduction_id: Number(source.reproduction_id) || 0, cg_application_uuid: snapshot.cg_application_uuid || '',
        cg_application_info: snapshot.cg_application_info || {} } };
  }
  function cloneTargetConfig(c, machine) {
    const base = Number(machine.max_instance_disk_size);
    if (!Number.isFinite(base) || base <= 0) return null;
    const expandGb = Math.max(c.expandGb, Math.ceil(Math.max(0, c.sourceDataBytes - base) / GiB));
    return { ...c, expandGb };
  }
  function applyCloneFilters(sourceConfig, filters) {
    if (!filters) return sourceConfig; // 兼容已保存的旧版克隆任务。
    const c = { ...sourceConfig, gpus: [...filters.gpus], gpuCount: filters.gpuCount,
      driver: { ...filters.driver }, minExpandGb: filters.minExpandGb, minMemoryGb: filters.minMemoryGb || 0,
      expandGb: Math.max(sourceConfig.expandGb, filters.expandGb) };
    validateNew({ ...c, image: { uuid: 'source-instance' } });
    return c; // 地区、镜像及源盘容量始终由源实例决定。
  }
  function clonePayload(task, machine) {
    const c = cloneTargetConfig(task.config, machine);
    if (!c) throw new Error('目标主机的数据盘容量未知');
    const payload = createPayload({ ...task, config: c }, machine);
    payload.instance_uuid = task.sourceUuid;
    Object.assign(payload.instance_info, c.cloneImage, { copy_data_disk_after_clone: true,
      keep_src_user_service_address_after_clone: false, ft_sparse: false });
    return payload;
  }
  function cloneDataReady(row) {
    return ['Succeed', 'Success'].includes(row.additional_info?.copy_data_disk_after_clone_status);
  }
  const shutdownStates = new Set(['shutdown', 'shutdown_by_starting_error', 'shutdown_by_running_error']);
  // API
  class ApiError extends Error {
    constructor(message, code = 'NetworkError', uncertain = false) {
      super(message); this.code = code; this.uncertain = uncertain;
    }
  }
  class Api {
    constructor(session, fetcher = (...args) => globalThis.fetch(...args)) { this.session = session; this.fetcher = fetcher; }
    async call(path, body, account) {
      const session = this.session();
      if (!session.token || !session.account) throw new ApiError('请登录 AutoDL，任务会在登录后继续', 'AuthorizeFailed');
      if (account && account !== session.account) throw new ApiError('当前账号与任务所属账号不同，等待切回原账号', 'AccountChanged');
      if (session.subUser) path = path.replace('/api/v1/', '/api/v1/sub_user/');
      const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 15_000);
      try {
        const res = await this.fetcher(path, { method: body === undefined ? 'GET' : 'POST', credentials: 'include',
          headers: { Authorization: session.token, AppVersion: session.appVersion, 'Content-Type': 'application/json' },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: controller.signal });
        if (!res.ok) throw new ApiError(`接口 HTTP ${res.status}`, `HTTP${res.status}`, ![401, 403].includes(res.status));
        const json = await res.json();
        if (json.code !== 'Success') throw new ApiError(String(json.msg || json.code || '接口返回异常').slice(0, 240), json.code || 'InvalidResponse', !rejectedCodes.has(json.code));
        return json.data;
      } catch (error) {
        if (error instanceof ApiError) throw error;
        throw new ApiError('网络中断或请求超时，等待下一轮核对', 'NetworkError', true);
      } finally { clearTimeout(timer); }
    }
    async pages(path, body, account) {
      const result = [];
      for (let page = 1; ; page++) {
        const { list, page_size = 90, result_total } = await this.call(path, { ...body, page_index: page, page_size: 90 }, account);
        result.push(...list);
        if (!list.length || (result_total != null ? result.length >= result_total : list.length < page_size)) return result;
      }
    }
    instances(account) { return this.pages('/api/v1/instance', { status: [], charge_type: [], name: '', sub_name: '' }, account); }
    machines(c, account, includeBusy = false) { return this.pages('/api/v1/user/machine/list', {
      charge_type: 'payg', gpu_type_name: c.gpus, gpu_idle_num: includeBusy ? 0 : c.gpuCount,
      region_sign_list: c.regions.flatMap(r => r.signs), default_order: true,
      machine_tag_name: [], mount_net_disk: false, cpu_arch: [], chip_corp: [],
      instance_disk_size_order: '', date_range: '', date_from: '', date_to: '', pay_price_order: '', gpu_idle_type: ''
    }, account); }
    powerOn(uuid, account) { return this.call('/api/v1/instance/power_on', { instance_uuid: uuid }, account); }
    powerOff(uuid, account) { return this.call('/api/v1/instance/power_off', { instance_uuid: uuid }, account); }
    async quote(task, machine) {
      const payload = task.kind === 'clone' ? clonePayload(task, machine) : createPayload(task, machine);
      const data = await this.call('/api/v1/order/price/preview', payload.price_info, task.account);
      // 与官网一致，最后一条 instance 折扣记录给出最终 GPU 费用。
      const instance = data.discount_list.filter(d => d.product_type === 'instance').at(-1);
      const gpuHourlyMilli = instance ? instance.origin_price - instance.total_reduction : data.origin_price;
      if (!(gpuHourlyMilli >= 0)) throw new ApiError('未读到有效折后报价', 'InvalidPrice');
      return { gpuHourlyMilli, diskDailyMilli: data.data_disk_info?.data_disk_deal_daily_price || 0 };
    }
    create(task, m) { return this.call('/api/v1/order/instance/create/payg', createPayload(task, m), task.account); }
    clone(task, m) { return this.call('/api/v1/order/instance/clone/payg', clonePayload(task, m), task.account); }
    snapshot(uuid, account) { return this.call(`/api/v1/instance/snapshot?instance_uuid=${encodeURIComponent(uuid)}`, undefined, account); }
    regions(account) { return this.call('/api/v1/region/list', undefined, account); }
    retryClone(uuid, account) { return this.call('/api/v1/instance/clone/retry', { instance_uuid: uuid }, account); }
    init(uuid, account) { return this.call('/api/v1/instance/init', { instance_uuid: uuid }, account); }
  }
  // 任务状态机
  class Engine {
    constructor({ api, read, update, now = Date.now }) { Object.assign(this, { api, read, update, now }); }
    async patch(id, fn) {
      return this.update(s => { const task = s.tasks.find(t => t.id === id); if (task && active(task)) return fn(task, s); });
    }
    async message(id, text) { await this.patch(id, t => { t.message = text; }); }
    async success(id, instance) {
      await this.patch(id, (t, s) => {
        t.status = 'success'; t.instanceUuid = instance.uuid; t.message = 'GPU 开机成功'; t.completedAt = this.now();
        s.events.push({ id: t.id, taskName: t.name, instanceUuid: instance.uuid, createdAt: this.now(),
          desktop: false, sound: false, server: false, serverAttempts: 0, nextAt: 0 });
        appendLog(s, this.now(), `${t.name}：GPU 开机成功 (${instance.uuid})`);
      });
    }
    async reconcileCancelled(id, rows) {
      await this.update(s => {
        const task = s.tasks.find(t => t.id === id);
        if (!awaitingReconciliation(task)) return;
        const found = rows.filter(row => row.name === task.marker);
        if (found.length === 1) { task.instanceUuid = found[0].uuid; task.intent = null; }
        task.message = found.length === 1 ? '已取消；已找到创建实例，请核对控制台计费' : `已取消；创建结果仍待核对：${task.marker}`;
      });
      // 仅核对已发出请求的结果，不执行开机、关机或重新创建。
    }
    async recordCreation(id, result) {
      const uuid = typeof result === 'string' ? result : result?.instance_uuid || result?.uuid;
      // 即使任务在请求期间被取消，也保留服务器返回的实例 UUID。
      await this.update(s => {
        const task = s.tasks.find(t => t.id === id);
        if (!task) return;
        if (uuid) { task.instanceUuid = uuid; task.intent = null; }
        task.message = active(task) ? (uuid ? '创建已受理，等待 GPU 运行' : '创建已受理，正在核对实例列表') : '已取消；创建请求已发送，请核对控制台';
      });
    }
    async handleError(id, error) {
      await this.patch(id, (t, s) => {
        t.errors = (t.errors || 0) + 1;
        t.nextAt = this.now() + Math.min(300_000, s.settings.intervalSeconds * 1000 * 2 ** Math.min(t.errors - 1, 5));
        const text = error.message || '发生异常，稍后重试';
        if (t.message !== text) appendLog(s, this.now(), `${t.name}：${text}`);
        t.message = text;
      });
    }
    async step(id) {
      let t = this.read().tasks.find(t => t.id === id);
      if (!monitored(t) || (t.nextAt || 0) > this.now()) return;
      try {
        const rows = await this.api.instances(t.account);
        t = this.read().tasks.find(t => t.id === id);
        if (awaitingReconciliation(t)) { await this.reconcileCancelled(id, rows); return; }
        if (!t || !active(t)) return;
        if (['new', 'clone'].includes(t.kind) && !t.instanceUuid) {
          const found = rows.filter(r => r.name === t.marker);
          if (found.length > 1) { await this.message(id, '发现多个同名创建结果，请在控制台核对；任务保留'); return; }
          if (found.length === 1) {
            await this.patch(id, t => { t.instanceUuid = found[0].uuid; t.intent = null; });
            t = this.read().tasks.find(t => t.id === id);
            if (!active(t)) return;
          } else if (t.intent) {
            await this.message(id, `创建结果待核对，持续查找实例 ${t.marker}，不会重复下单`); return;
          } else {
            if (t.kind === 'clone') {
              const source = rows.find(r => r.uuid === t.sourceUuid);
              if (!source) { await this.message(id, '等待源实例出现，未创建新实例'); return; }
              if (!shutdownStates.has(source.status)) {
                if (source.status === 'running' && (!t.lastAction || this.now() - t.lastAction.at >= 60_000)) {
                  if (!await this.patch(id, t => { t.lastAction = { type: 'off', at: this.now() }; return true; })) return;
                  await this.api.powerOff(source.uuid, t.account);
                }
                await this.message(id, '克隆前等待源实例关机；系统盘和数据盘都将复制'); return;
              }
              const config = applyCloneFilters(cloneSourceConfig(source, await this.api.snapshot(source.uuid, t.account), await this.api.regions(t.account)), t.targetFilters);
              if (!await this.patch(id, task => { task.config = config; return true; })) return;
              t = this.read().tasks.find(t => t.id === id);
              if (!active(t)) return;
            }
            const inventory = await this.api.machines(t.config, t.account);
            const machines = t.kind === 'clone' ? sortMachines(inventory.filter(m => {
              const c = cloneTargetConfig(t.config, m);
              return c && m.machine_id !== rows.find(r => r.uuid === t.sourceUuid)?.machine_id && matchesMachine(m, c);
            }), t.config) : sortMachines(inventory, t.config);
            if (!machines.length) { await this.message(id, '等待符合条件的空闲 GPU'); return; }
            let machine, quote;
            for (const candidate of machines) {
              if (!active(this.read().tasks.find(t => t.id === id))) return;
              const candidateQuote = await this.api.quote(t, candidate);
              if (matchesPrice(candidateQuote, t.config)) { machine = candidate; quote = candidateQuote; break; }
            }
            if (!machine) { await this.message(id, '等待折后单卡价格符合区间的空闲 GPU'); return; }
            const prepared = await this.patch(id, t => {
              t.quote = quote;
              t.intent = { at: this.now(), machineId: machine.machine_id };
              t.message = `正在创建：${machine.gpu_name} / ${machine.region_name || machine.region_sign}`;
              return clone(t);
            });
            if (!prepared || !active(this.read().tasks.find(t => t.id === id))) return;
            try {
              const result = prepared.kind === 'clone' ? await this.api.clone(prepared, machine) : await this.api.create(prepared, machine);
              await this.recordCreation(id, result);
            } catch (error) {
              if (error instanceof ApiError && error.uncertain === false) await this.update(s => {
                const task = s.tasks.find(t => t.id === id); if (task) task.intent = null;
              });
              throw error;
            }
            return;
          }
        }
        const row = rows.find(r => r.uuid === t.instanceUuid);
        if (!row) { await this.message(id, '等待实例出现在列表中；请确认实例未被释放'); return; }
        if (t.kind === 'clone' && row.status === 'created_clone_failed') {
          if (t.lastAction?.type === 'retryClone' && this.now() - t.lastAction.at < 60_000) return;
          if (!await this.patch(id, t => { t.lastAction = { type: 'retryClone', at: this.now() }; return true; })) return;
          await this.api.retryClone(row.uuid, t.account); await this.message(id, '重试原克隆实例，不重复创建'); return;
        }
        if (isGpuRunning(row)) {
          if (t.kind === 'clone' && !cloneDataReady(row)) {
            await this.message(id, `GPU 已运行，等待数据盘复制完成：${row.additional_info?.copy_data_disk_after_clone_status || '状态待确认'}`); return;
          }
          await this.success(id, row); return;
        }
        if (row.status === 'running' && row.start_mode === 'non_gpu') {
          if (t.lastAction?.type === 'off' && this.now() - t.lastAction.at < 60_000) {
            await this.message(id, '等待无卡实例关机完成'); return;
          }
          if (!await this.patch(id, t => { t.lastAction = { type: 'off', at: this.now() }; return true; })) return;
          await this.api.powerOff(row.uuid, t.account);
          await this.message(id, '已请求关闭无卡实例，等待关机完成');
        } else if (shutdownStates.has(row.status)) {
          if (t.lastAction?.type === 'on' && this.now() - t.lastAction.at < 30_000) {
            await this.message(id, '等待开机结果'); return;
          }
          if (!await this.patch(id, t => { t.lastAction = { type: 'on', at: this.now() }; return true; })) return;
          try { await this.api.powerOn(row.uuid, t.account); }
          catch (error) {
            if (error instanceof ApiError && error.uncertain === false) await this.patch(id, t => { t.lastAction = null; });
            throw error;
          }
          await this.message(id, '开机已受理，等待 GPU 运行');
        } else if (['new', 'clone'].includes(t.kind) && ['create_failed', 're_init_failed'].includes(row.status)) {
          if (t.lastAction?.type === 'init' && this.now() - t.lastAction.at < 60_000) return;
          if (!await this.patch(id, t => { t.lastAction = { type: 'init', at: this.now() }; return true; })) return;
          await this.api.init(row.uuid, t.account);
          await this.message(id, '请求重试创建原实例');
        } else await this.message(id, `等待实例状态变化：${row.status} / ${row.start_mode || '模式未知'}`);
        await this.patch(id, t => { t.errors = 0; });
      } catch (error) {
        await this.handleError(id, error);
      }
    }
    async tick() {
      // 每个目标一轮最多一个写请求，独立完成；顺序提交避免库存和创建请求互相竞争。
      for (const t of this.read().tasks.filter(monitored)) await this.step(t.id);
    }
  }
  function serverChanUrl(key) {
    if (/^SCT[A-Za-z0-9]+$/.test(key)) return `https://sctapi.ftqq.com/${key}.send`;
    const match = key.match(/^sctp(\d+)t[A-Za-z0-9]+$/);
    if (match) return `https://${match[1]}.push.ft07.com/send/${key}.send`;
    throw new Error('SendKey 格式不正确，需要 SCT… 或 sctp…');
  }
  function validateNew(c) {
    if (!c.gpus?.length || !c.regions?.length || !c.image?.uuid) throw new Error('请选择 GPU、地区和镜像');
    if (!Number.isInteger(c.gpuCount) || c.gpuCount < 1) throw new Error('GPU 数量必须为正整数');
    if (![c.minExpandGb, c.expandGb].every(x => Number.isInteger(x) && x >= 0)) throw new Error('磁盘容量必须为非负整数');
    if (c.minMemoryGb !== undefined && (!Number.isFinite(c.minMemoryGb) || c.minMemoryGb < 0)) throw new Error('最低内存容量必须为非负数');
    for (const key of ['minCpuCores', 'minCpuPerGpu', 'minGpuPriceYuan', 'maxGpuPriceYuan']) {
      if (c[key] !== undefined && (!Number.isFinite(c[key]) || c[key] < 0)) throw new Error('CPU 核数和单卡价格必须为非负数');
    }
    const { min, max } = priceRange(c);
    if (max > 0 && min > max) throw new Error('单卡价格下限不能高于上限');
    if ([min, max].some(v => Math.abs(v * 1000 - Math.round(v * 1000)) > 1e-8)) throw new Error('价格最多保留三位小数');
    if (c.driver.mode === 'minimum' && compareVersion(c.driver.value, '0') === null) throw new Error('请等待驱动加载完成并选择最低版本');
    if (c.driver.mode === 'exact' && !c.driver.value.split(/[,，\s]+/).filter(Boolean).length) throw new Error('请等待驱动加载完成并选择指定版本');
    if (c.driver.mode === 'exact' && c.driver.value.split(/[,，\s]+/).filter(Boolean).some(v => compareVersion(v, '0') === null)) throw new Error('驱动版本请用数字和点，多版本用逗号分隔');
  }
  // 无需构建即可在 Node 中测试业务逻辑；浏览器执行从此处开始。
  if (typeof module === 'object' && module.exports) {
    module.exports = { VERSION, NAME, DEFAULT_SETTINGS, Api, ApiError, Engine, fresh, compareVersion, matchesMachine, sortMachines, createPayload,
      cloneSourceConfig, cloneTargetConfig, clonePayload, cloneDataReady, applyCloneFilters,
      groupRegions, regionalGpuOptions, availableDrivers, instanceDisplay, flattenImages, isGpuRunning, serverChanUrl, validateNew, canRemoveTask, removeTask, priceRange, matchesPrice }; return;
  }
  if (window.top !== window.self || document.getElementById('autodl-helper-host')) return;

  // 浏览器存储与通知
  function session() {
    try {
      const user = JSON.parse(localStorage.getItem('user') || '{}');
      const identity = user.uuid || user.id;
      return { token: localStorage.getItem('token'), account: identity ? `${identity}:${user.sub_name || ''}` : '',
        subUser: !!user.sub_name, appVersion: JSON.parse(localStorage.getItem('app_version') || '{}').version || '0.0.0' };
    } catch { return { token: null, account: '' }; }
  }
  const read = () => GM_getValue(KEY, fresh());
  let onState = () => {};
  async function update(fn) {
    return navigator.locks.request(`${KEY}-state`, async () => {
      const s = read(), result = fn(s); GM_setValue(KEY, s); onState(); return result;
    });
  }
  const api = new Api(session), engine = new Engine({ api, read, update });
  let audio;
  async function enableSound() {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    await audio.resume();
  }
  async function beep() {
    await enableSound();
    if (audio.state !== 'running') throw new Error('请点击“测试提醒”解锁提示音');
    for (const offset of [0, 0.25, 0.5]) {
      const o = audio.createOscillator(), gain = audio.createGain();
      o.type = 'sine'; o.frequency.value = 880; gain.gain.value = 0.08;
      o.connect(gain); gain.connect(audio.destination); o.start(audio.currentTime + offset); o.stop(audio.currentTime + offset + 0.15);
    }
  }
  function sendServer(key, title, desp) {
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({ method: 'POST', url: serverChanUrl(key), timeout: 15_000, anonymous: true,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        data: new URLSearchParams({ title, desp }).toString(),
        onload: res => { try { const data = JSON.parse(res.responseText);
          if (res.status >= 200 && res.status < 300 && (data.code === 0 || data.errno === 0)) resolve();
          else reject(new Error('Server酱未接受通知，请检查 SendKey 和额度'));
        } catch { reject(new Error('Server酱返回内容异常')); } },
        onerror: () => reject(new Error('Server酱网络异常')), ontimeout: () => reject(new Error('Server酱通知超时')) });
    });
  }
  async function dispatchEvents() {
    for (const event of read().events) {
      const settings = read().settings;
      const title = `AutoDL 抢卡成功：${event.taskName}`;
      const text = `实例 ${event.instanceUuid} 已进入 GPU 运行状态`;
      if (!event.desktop && settings.desktop) {
        try {
          GM_notification({ title, text, timeout: 10000 });
          await update(s => { const e = s.events.find(e => e.id === event.id); if (e) e.desktop = true; });
        } catch { /* 通知权限异常不影响声音、微信通知和其他任务。 */ }
      }
      if (!event.sound && settings.sound) {
        try { await beep(); await update(s => { const e = s.events.find(e => e.id === event.id); if (e) e.sound = true; }); }
        catch { /* 浏览器的自动播放限制不会影响抢卡；面板提醒用户解锁声音。 */ }
      }
      if (!event.server && settings.serverChan && settings.sendKey && event.nextAt <= Date.now()) {
        try {
          await sendServer(settings.sendKey, title, `${text}\n\n任务：${event.taskName}\n\n[查看实例](https://www.autodl.com/console/instance/list)`);
          await update(s => { const e = s.events.find(e => e.id === event.id); if (e) { e.server = true; e.error = ''; } });
        } catch (error) {
          await update(s => { const e = s.events.find(e => e.id === event.id); if (e) {
            e.serverAttempts++; e.nextAt = Date.now() + Math.min(3_600_000, 60_000 * 2 ** Math.min(e.serverAttempts, 6)); e.error = error.message;
          } });
        }
      }
    }
  }
  let runner = false, busy = false, loopTimer;
  async function loop() {
    if (busy) return;
    clearTimeout(loopTimer);
    busy = true;
    try {
      await navigator.locks.request(`${KEY}-runner`, { ifAvailable: true }, async lock => {
        runner = !!lock; renderTasks(); if (!lock) return;
        if ((read().nextCycleAt || 0) > Date.now()) return;
        await update(s => { s.nextCycleAt = Date.now() + s.settings.intervalSeconds * 1000; });
        await engine.tick(); await dispatchEvents();
        await update(s => { s.nextCycleAt = Date.now() + s.settings.intervalSeconds * 1000; });
      });
    } catch (error) { notice(error.message, 'error'); }
    finally { busy = false; loopTimer = setTimeout(loop, Math.max(MIN_INTERVAL_SECONDS, Number(read().settings.intervalSeconds) || DEFAULT_SETTINGS.intervalSeconds) * 1000); }
  }

  // 界面
  const BUBBLE_TTL_MS = 3800;
  const BUBBLE_ERROR_TTL_MS = 6000;
  const BUBBLE_MAX_CLOSED = 4;
  const BUBBLE_MAX_OPEN = 3;
  const ICON_SLIDERS = '<svg class="fab-icon fab-icon-main" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" y1="6" x2="20" y2="6"></line><circle cx="9" cy="6" r="2.2" fill="currentColor"></circle><line x1="4" y1="12" x2="20" y2="12"></line><circle cx="15" cy="12" r="2.2" fill="currentColor"></circle><line x1="4" y1="18" x2="20" y2="18"></line><circle cx="10" cy="18" r="2.2" fill="currentColor"></circle></svg>';
  const ICON_CLOSE = '<svg class="fab-icon fab-icon-close" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><line x1="6" y1="6" x2="18" y2="18"></line><line x1="18" y1="6" x2="6" y2="18"></line></svg>';
  const ICON_CLOSE_SM = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><line x1="6" y1="6" x2="18" y2="18"></line><line x1="18" y1="6" x2="6" y2="18"></line></svg>';
  const ICON_EYE = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
  const ICON_EYE_OFF = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-6.5 0-10-7-10-7a18.5 18.5 0 0 1 5.06-5.94"></path><path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c6.5 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19"></path><line x1="2" y1="2" x2="22" y2="22"></line></svg>';
  const host = document.createElement('div'); host.id = 'autodl-helper-host';
  document.documentElement.appendChild(host);
  const root = host.attachShadow({ mode: 'open' });
  const el = (tag, attrs = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key.startsWith('on')) node.addEventListener(key.slice(2).toLowerCase(), value);
      else if (key === 'class') node.className = value;
      else if (key in node) node[key] = value;
      else node.setAttribute(key, value);
    }
    node.append(...children.filter(x => x != null)); return node;
  };
  const svgNode = markup => {
    const tpl = document.createElement('template');
    tpl.innerHTML = markup;
    return tpl.content.firstElementChild;
  };
  const button = (text, fn, cls = '') => el('button', { type: 'button', onclick: fn, class: cls }, text);
  const input = (type, value, attrs = {}) => el('input', { type, value, ...attrs });
  const label = (text, field) => {
    field.setAttribute('aria-label', text);
    return el('label', {}, el('span', { class: 'field-label' }, text), field);
  };
  const switchRow = (text, checkbox) => el('label', { class: 'check switch-row' },
    el('span', { class: 'switch-text' }, text),
    el('span', { class: 'switch' }, checkbox, el('span', { class: 'slider' })));
  const secretField = (text, field) => {
    field.setAttribute('aria-label', text);
    field.classList.add('has-eye');
    const eyeBtn = el('button', { type: 'button', class: 'eye-btn', title: '显示/隐藏内容', 'aria-label': '显示/隐藏内容' }, svgNode(ICON_EYE));
    eyeBtn.addEventListener('click', () => {
      const reveal = field.type === 'password';
      field.type = reveal ? 'text' : 'password';
      eyeBtn.replaceChildren(svgNode(reveal ? ICON_EYE_OFF : ICON_EYE));
    });
    return el('div', { class: 'field' },
      el('span', { class: 'field-label' }, text),
      el('div', { class: 'input-wrap' }, field, eyeBtn));
  };
  const section = (step, title, description, ...children) => el('section', { class: 'section' },
    el('h3', { class: 'section-title' }, ...(step ? [el('span', { class: 'step' }, String(step))] : []), title),
    description ? el('p', { class: 'muted' }, description) : null, ...children);
  const safeAction = fn => async () => { try { await fn(); } catch (error) { notice(error.message, 'error'); } };
  const style = el('style', {}, `
    :host{all:initial;position:fixed;right:22px;bottom:22px;z-index:2147483640;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;font-size:13.5px;line-height:1.55;color:#f5f5f7;pointer-events:none}
    *,*::before,*::after{box-sizing:border-box}
    [hidden]{display:none!important}
    button,input,select{font:inherit}
    button{cursor:pointer;border:1px solid rgba(255,255,255,.16);border-radius:9999px;padding:6px 13px;background:rgba(255,255,255,.09);color:rgba(255,255,255,.94);transition:background .18s ease,border-color .18s ease,color .18s ease,transform .16s cubic-bezier(.22,1,.36,1),box-shadow .18s ease}
    button:hover:not(:disabled){background:rgba(255,255,255,.17);border-color:rgba(255,255,255,.28)}
    button:active:not(:disabled){transform:scale(.96)}
    button:disabled{opacity:.45;cursor:not-allowed}
    button:focus-visible,input:focus-visible,select:focus-visible{outline:none;box-shadow:0 0 0 3px rgba(90,200,250,.32)}
    .primary{background:linear-gradient(155deg,rgba(36,138,255,.95),rgba(10,104,230,.92));border-color:rgba(130,196,255,.45);color:#fff;font-weight:600;box-shadow:inset 0 1px 0 rgba(255,255,255,.32),0 6px 18px rgba(10,112,245,.32)}
    .primary:hover:not(:disabled){background:linear-gradient(155deg,rgba(64,156,255,.98),rgba(20,118,242,.95));border-color:rgba(165,215,255,.6);box-shadow:inset 0 1px 0 rgba(255,255,255,.4),0 8px 22px rgba(10,112,245,.42)}
    .danger{background:rgba(255,69,58,.15);border-color:rgba(255,69,58,.38);color:#ff8a82}
    .danger:hover:not(:disabled){background:rgba(255,69,58,.26);border-color:rgba(255,105,97,.55);color:#ffb0aa}

    .root{display:flex;flex-direction:column;align-items:flex-end;gap:12px;pointer-events:none}

    /* 悬浮聊天气泡通知栈 */
    .chat-stack{position:fixed;right:22px;bottom:92px;z-index:2147483647;display:flex;flex-direction:column;align-items:flex-end;gap:8px;max-width:340px;pointer-events:none}
    .root.open .chat-stack{right:calc(min(560px,100vw - 32px) + 36px);bottom:28px}
    .bubble{pointer-events:auto;cursor:pointer;max-width:340px;padding:9px 15px;border-radius:20px 20px 7px 20px;font-size:12.5px;font-weight:500;line-height:1.45;letter-spacing:.01em;color:rgba(255,255,255,.96);background:linear-gradient(155deg,rgba(48,48,56,.88),rgba(24,24,29,.84));backdrop-filter:blur(24px) saturate(185%);-webkit-backdrop-filter:blur(24px) saturate(185%);border:1px solid rgba(255,255,255,.22);box-shadow:inset 0 1px 0 rgba(255,255,255,.32),0 10px 28px rgba(0,0,0,.32);word-break:break-word;transform-origin:bottom right;animation:bubbleIn .28s cubic-bezier(.22,1,.36,1) forwards}
    .bubble.out{animation:bubbleOut .22s ease forwards}
    .bubble.kind-ok{border-color:rgba(52,199,89,.48);background:linear-gradient(155deg,rgba(28,64,42,.9),rgba(16,38,26,.86))}
    .bubble.kind-warn{border-color:rgba(255,214,10,.45);background:linear-gradient(155deg,rgba(68,54,22,.9),rgba(40,32,14,.86))}
    .bubble.kind-error{border-color:rgba(255,69,58,.55);background:linear-gradient(155deg,rgba(78,28,30,.92),rgba(46,16,18,.88))}
    @keyframes bubbleIn{from{opacity:0;transform:translateY(10px) scale(.92)}to{opacity:1;transform:translateY(0) scale(1)}}
    @keyframes bubbleOut{from{opacity:1;transform:translateY(0) scale(1)}to{opacity:0;transform:translateY(-6px) scale(.94)}}

    /* Liquid Glass 展开面板 */
    .panel{width:min(560px,calc(100vw - 32px));max-height:calc(100vh - 112px);overflow-y:auto;overflow-x:hidden;padding:0 18px 18px;border-radius:28px;color:#f5f5f7;background:linear-gradient(155deg,rgba(36,36,44,.86) 0%,rgba(16,16,22,.84) 100%);backdrop-filter:blur(28px) saturate(190%);-webkit-backdrop-filter:blur(28px) saturate(190%);border:1px solid rgba(255,255,255,.2);box-shadow:inset 0 1px 0 rgba(255,255,255,.32),inset 0 -1px 0 rgba(255,255,255,.08),0 24px 60px rgba(0,0,0,.44);pointer-events:auto;transform-origin:bottom right;opacity:0;transform:translateY(14px) scale(.94);transition:opacity .26s cubic-bezier(.22,1,.36,1),transform .3s cubic-bezier(.22,1,.36,1);scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.22) transparent}
    .root.open .panel{opacity:1;transform:translateY(0) scale(1)}
    .panel::-webkit-scrollbar,.picks::-webkit-scrollbar{width:6px;height:6px}
    .panel::-webkit-scrollbar-thumb,.picks::-webkit-scrollbar-thumb{background:rgba(255,255,255,.22);border-radius:9999px}
    .panel::-webkit-scrollbar-thumb:hover,.picks::-webkit-scrollbar-thumb:hover{background:rgba(255,255,255,.34)}
    .panel::-webkit-scrollbar-track,.picks::-webkit-scrollbar-track{background:transparent}

    /* 吸顶头部 */
    .top{position:sticky;top:0;z-index:5;margin:0 -18px 12px;padding:16px 18px 12px;background:linear-gradient(180deg,rgba(34,34,42,.92) 0%,rgba(26,26,34,.84) 100%);backdrop-filter:blur(20px) saturate(180%);-webkit-backdrop-filter:blur(20px) saturate(180%);border-bottom:1px solid rgba(255,255,255,.1)}
    .head,.bar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
    .title-group{display:flex;align-items:center;gap:9px;min-width:0;flex-wrap:wrap}
    .head strong{font-size:15px;font-weight:650;letter-spacing:-.01em;color:rgba(255,255,255,.97)}
    .status-pill{display:inline-flex;align-items:center;gap:6px;padding:2px 9px;border-radius:9999px;font-size:11px;font-weight:500;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.14);color:rgba(255,255,255,.88);white-space:nowrap}
    .status-pill-dot{width:6px;height:6px;border-radius:50%;flex-shrink:0;background:#8e8e93}
    .status-pill.ok{background:rgba(52,199,89,.18);border-color:rgba(52,199,89,.36);color:#8bf0a5}
    .status-pill.ok .status-pill-dot{background:#34c759;box-shadow:0 0 7px #34c759}
    .status-pill.warn{background:rgba(255,214,10,.16);border-color:rgba(255,214,10,.36);color:#ffe478}
    .status-pill.warn .status-pill-dot{background:#ffd60a;box-shadow:0 0 7px #ffd60a}
    .status-pill.err{background:rgba(255,69,58,.18);border-color:rgba(255,69,58,.4);color:#ff9c96}
    .status-pill.err .status-pill-dot{background:#ff453a;box-shadow:0 0 7px #ff453a;animation:dotPulse 1.8s ease-in-out infinite}
    .close-btn{width:28px;height:28px;padding:0;border-radius:9999px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.08);color:rgba(255,255,255,.84);display:inline-flex;align-items:center;justify-content:center;flex-shrink:0}
    .close-btn:hover:not(:disabled){background:rgba(255,255,255,.2);color:#fff;transform:scale(1.06)}
    .header-meta{margin-top:6px;display:flex;flex-direction:column;gap:2px}
    .sub-caption{color:rgba(255,255,255,.52);font-size:11.5px}
    .status-line{color:rgba(255,255,255,.72);font-size:12px;font-variant-numeric:tabular-nums}

    /* 分段胶囊导航 */
    .tabs{display:flex;gap:4px;margin:11px 0 0;padding:4px;border-radius:9999px;background:rgba(0,0,0,.28);border:1px solid rgba(255,255,255,.1);box-shadow:inset 0 1px 2px rgba(0,0,0,.28)}
    .tabs button{flex:1;min-width:0;border:0;border-radius:9999px;padding:6px 8px;background:transparent;color:rgba(255,255,255,.68);font-size:12.5px;font-weight:500;white-space:nowrap}
    .tabs button:hover:not(:disabled){background:rgba(255,255,255,.08);color:rgba(255,255,255,.92)}
    .tabs button.selected{background:rgba(255,255,255,.18);color:#fff;font-weight:600;box-shadow:inset 0 1px 0 rgba(255,255,255,.28),0 2px 8px rgba(0,0,0,.26)}

    /* 内联提示栏 */
    .notice{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;border-radius:14px;padding:8px 12px;margin:10px 0 0;font-size:12.5px;line-height:1.45;background:rgba(255,214,10,.14);border:1px solid rgba(255,214,10,.34);color:#ffe999;white-space:pre-wrap;overflow-wrap:anywhere}
    .notice.kind-ok{background:rgba(52,199,89,.14);border-color:rgba(52,199,89,.36);color:#9df2b3}
    .notice.kind-error{background:rgba(255,69,58,.16);border-color:rgba(255,69,58,.4);color:#ffb0aa}
    .notice-close{width:20px;height:20px;padding:0;border:0;border-radius:9999px;background:transparent;color:inherit;opacity:.75;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0}
    .notice-close:hover:not(:disabled){background:rgba(255,255,255,.14);opacity:1}

    /* 统计玻璃卡 */
    .stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:2px 0 12px}
    .stat-card{padding:10px 8px;border-radius:18px;text-align:center;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.11);box-shadow:inset 0 1px 0 rgba(255,255,255,.14)}
    .stat-val{font-size:19px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:-.02em;color:#fff;line-height:1.2}
    .stat-card.active .stat-val{color:#64d2ff}
    .stat-card.success .stat-val{color:#34c759}
    .stat-card.cancelled .stat-val{color:rgba(255,255,255,.62)}
    .stat-label{margin-top:2px;font-size:11px;color:rgba(255,255,255,.62)}

    /* 内凹玻璃分组 */
    .section{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);border-radius:20px;padding:14px;margin:12px 0;min-width:0;box-shadow:inset 0 1px 0 rgba(255,255,255,.1)}
    .section-title{display:flex;align-items:center;gap:8px;font-size:13.5px;font-weight:600;margin:0 0 6px;color:rgba(255,255,255,.95)}
    .section-title + .muted{margin:0 0 10px}
    .step{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;flex:none;border-radius:9999px;background:rgba(10,132,255,.24);border:1px solid rgba(100,210,255,.35);color:#7cd4ff;font-size:11.5px;font-weight:700;font-variant-numeric:tabular-nums}
    .section .picks{margin:10px 0}
    .section label:last-child{margin-bottom:0}
    .section .grid label{margin:6px 0}
    .section fieldset{border:0;padding:0;margin:0;min-width:0}
    .section fieldset:disabled{opacity:.52}
    .section-footer{border-top:1px solid rgba(255,255,255,.1);padding-top:12px;margin-top:12px}
    .section-footer button{width:100%;padding:10px 16px;font-size:13.5px}
    .picker-title{color:rgba(255,255,255,.66);font-size:11.5px;font-weight:500}
    .muted{color:rgba(255,255,255,.62);font-size:12px;line-height:1.5;white-space:pre-line;margin:4px 0}

    /* 表单控件 */
    label,.field{display:flex;flex-direction:column;gap:5px;margin:10px 0}
    .field-label{font-size:11.5px;font-weight:500;color:rgba(255,255,255,.68);padding-left:6px}
    input,select{width:100%;border:1px solid rgba(255,255,255,.16);border-radius:12px;padding:7px 12px;background:rgba(0,0,0,.28);color:#f5f5f7;font-size:13px;outline:none;transition:border-color .18s ease,background .18s ease,box-shadow .18s ease;font-variant-numeric:tabular-nums}
    input::placeholder{color:rgba(255,255,255,.35)}
    input:focus,select:focus{border-color:rgba(90,200,250,.72);background:rgba(0,0,0,.38);box-shadow:0 0 0 3px rgba(90,200,250,.18)}
    input:disabled,select:disabled{opacity:.5;cursor:not-allowed}
    select{appearance:none;-webkit-appearance:none;padding-right:32px;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='rgba(255,255,255,0.72)' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 11px center}
    select option{background:#1c1c24;color:#f5f5f7}
    input[type=checkbox]{width:15px;height:15px;margin:0;accent-color:#0a84ff;flex:none}
    .input-wrap{position:relative;display:flex;align-items:center}
    .has-eye{padding-right:38px}
    .eye-btn{position:absolute;right:6px;width:26px;height:26px;padding:0;border:0;border-radius:9999px;background:transparent;color:rgba(255,255,255,.62);display:inline-flex;align-items:center;justify-content:center}
    .eye-btn:hover:not(:disabled){background:rgba(255,255,255,.14);color:#fff}

    /* iOS 胶囊开关 */
    .switch-row{display:flex;flex-direction:row;align-items:center;justify-content:space-between;gap:12px;margin:8px 0;padding:3px 4px;cursor:pointer;user-select:none}
    .switch-text{font-size:13px;color:rgba(255,255,255,.92)}
    .switch{position:relative;display:inline-block;width:42px;height:24px;flex-shrink:0}
    .switch input{opacity:0;width:0;height:0;position:absolute;margin:0}
    .slider{position:absolute;inset:0;border-radius:9999px;background:rgba(255,255,255,.2);border:1px solid rgba(255,255,255,.14);transition:background .22s ease,border-color .22s ease}
    .slider::before{content:"";position:absolute;width:18px;height:18px;left:2px;top:2px;border-radius:9999px;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.3);transition:transform .24s cubic-bezier(.22,1,.36,1)}
    .switch input:checked + .slider{background:#34c759;border-color:rgba(255,255,255,.24)}
    .switch input:checked + .slider::before{transform:translateX(18px)}
    .switch input:focus-visible + .slider{box-shadow:0 0 0 3px rgba(90,200,250,.32)}

    /* 选择器与实例卡片 */
    .check{display:flex;flex-direction:row;align-items:center;margin:8px 0;cursor:pointer}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
    .picks{display:flex;gap:7px;flex-wrap:wrap;max-height:164px;overflow-y:auto;padding:2px 0}
    .picks button{padding:5px 12px;font-size:12.5px;border-radius:9999px;background:rgba(255,255,255,.07);border-color:rgba(255,255,255,.14)}
    .picks button.selected{background:rgba(10,132,255,.26);border-color:rgba(100,210,255,.55);color:#bfeaff;font-weight:600;box-shadow:inset 0 1px 0 rgba(255,255,255,.2)}
    .ordered{margin:6px 0;display:flex;gap:6px;align-items:center;background:rgba(0,0,0,.22);border:1px solid rgba(255,255,255,.09);border-radius:9999px;padding:4px 6px 4px 12px;font-size:12.5px}
    .ordered span{flex:1;color:rgba(255,255,255,.92);font-variant-numeric:tabular-nums}
    .ordered button{padding:2px 9px;font-size:12px;border-radius:9999px}
    .instance-option{background:rgba(0,0,0,.2);border:1px solid rgba(255,255,255,.11);border-radius:14px;padding:10px 12px;gap:10px;transition:background .18s ease,border-color .18s ease}
    .instance-option:hover{background:rgba(255,255,255,.07);border-color:rgba(255,255,255,.2)}
    .instance-option:has(input:checked){background:rgba(10,132,255,.18);border-color:rgba(100,210,255,.46)}
    .instance-detail{display:flex;flex-direction:column;gap:4px;min-width:0;flex:1}
    .instance-detail strong{font-size:13px;color:rgba(255,255,255,.96);overflow-wrap:anywhere}
    .instance-meta{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:12px;color:rgba(255,255,255,.78);font-variant-numeric:tabular-nums}
    .state-badge{border-radius:9999px;padding:1px 8px;font-size:11px;font-weight:600;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.16);color:rgba(255,255,255,.78)}
    .state-running{background:rgba(52,199,89,.18);border-color:rgba(52,199,89,.4);color:#8bf0a5}
    .state-shutdown{background:rgba(255,69,58,.18);border-color:rgba(255,69,58,.4);color:#ff9c96}
    .state-pending{background:rgba(255,214,10,.16);border-color:rgba(255,214,10,.36);color:#ffe478}
    .driver-choices{display:grid;grid-template-columns:repeat(auto-fill,minmax(136px,1fr));gap:8px;margin:10px 0}
    .driver-choices label.check{display:flex;align-items:center;gap:8px;margin:0;padding:7px 11px;min-height:36px;background:rgba(0,0,0,.22);border:1px solid rgba(255,255,255,.13);border-radius:12px;font-size:12.5px;font-variant-numeric:tabular-nums;transition:background .18s ease,border-color .18s ease}
    .driver-choices label.check:hover{background:rgba(255,255,255,.08)}
    .driver-choices label:has(input:checked){background:rgba(10,132,255,.24);border-color:rgba(100,210,255,.52);color:#d6f1ff}

    /* 任务卡片与日志 */
    .card{border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.06);border-radius:18px;padding:13px 14px;margin:10px 0;overflow-wrap:anywhere;box-shadow:inset 0 1px 0 rgba(255,255,255,.1);transition:border-color .2s ease,background .2s ease}
    .card.active{border-color:rgba(100,210,255,.32);background:linear-gradient(155deg,rgba(16,44,68,.38),rgba(255,255,255,.05))}
    .card.success{border-color:rgba(52,199,89,.42);background:linear-gradient(155deg,rgba(22,68,40,.42),rgba(255,255,255,.05))}
    .card.cancelled{border-color:rgba(255,255,255,.12);background:rgba(255,255,255,.04);opacity:.9}
    .card.reconciling{border-color:rgba(255,214,10,.4);background:linear-gradient(155deg,rgba(68,54,20,.38),rgba(255,255,255,.04))}
    .card-title{font-size:13.5px;font-weight:600;color:rgba(255,255,255,.97)}
    .card-message{font-size:12.5px;color:rgba(255,255,255,.88);margin:4px 0 6px}
    .task-meta{display:flex;flex-direction:column;gap:2px;padding-top:6px;margin-top:6px;border-top:1px solid rgba(255,255,255,.08)}
    .task-actions-footer{margin-top:9px}
    .status-chip{display:inline-flex;align-items:center;gap:5px;padding:1px 8px;margin:4px 0 2px;border-radius:9999px;font-size:11px;font-weight:600;background:rgba(100,210,255,.16);border:1px solid rgba(100,210,255,.34);color:#8ad8ff}
    .status-chip::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}
    .card.active .status-chip::before{animation:dotPulse 1.8s ease-in-out infinite}
    .card.success .status-chip{background:rgba(52,199,89,.18);border-color:rgba(52,199,89,.4);color:#8bf0a5}
    .card.cancelled .status-chip{background:rgba(255,255,255,.1);border-color:rgba(255,255,255,.18);color:rgba(255,255,255,.68)}
    .card.reconciling .status-chip{background:rgba(255,214,10,.16);border-color:rgba(255,214,10,.4);color:#ffe478}
    .empty-state{text-align:center;padding:24px 14px;border-radius:18px;background:rgba(255,255,255,.04);border:1px dashed rgba(255,255,255,.14);color:rgba(255,255,255,.62);font-size:12.5px}
    .log-list{display:flex;flex-direction:column;gap:6px}
    .log{font:12px/1.6 ui-monospace,SFMono-Regular,Consolas,monospace;color:rgba(255,255,255,.86);padding:7px 10px;border-radius:12px;background:rgba(0,0,0,.22);border:1px solid rgba(255,255,255,.08);white-space:pre-wrap;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
    .settings-actions{justify-content:flex-end;margin-top:4px}
    .settings-actions .primary{flex:1}

    /* 悬浮圆形气泡按钮 (FAB) */
    .fab{pointer-events:auto;position:relative;width:56px;height:56px;padding:0;border-radius:9999px;border:1px solid rgba(255,255,255,.28);background:radial-gradient(circle at 30% 24%,rgba(255,255,255,.34),rgba(255,255,255,0) 56%),linear-gradient(155deg,rgba(46,46,56,.86),rgba(18,18,22,.84));backdrop-filter:blur(26px) saturate(195%);-webkit-backdrop-filter:blur(26px) saturate(195%);box-shadow:inset 0 1px 1px rgba(255,255,255,.45),inset 0 -2px 6px rgba(0,0,0,.25),0 14px 36px rgba(0,0,0,.38);color:#fff;display:inline-flex;align-items:center;justify-content:center;transition:transform .24s cubic-bezier(.22,1,.36,1),box-shadow .24s ease}
    .fab:hover:not(:disabled){transform:translateY(-2px) scale(1.05);background:radial-gradient(circle at 30% 24%,rgba(255,255,255,.4),rgba(255,255,255,0) 58%),linear-gradient(155deg,rgba(54,54,66,.9),rgba(22,22,28,.88));border-color:rgba(255,255,255,.36);box-shadow:inset 0 1px 1px rgba(255,255,255,.55),inset 0 -2px 6px rgba(0,0,0,.25),0 18px 42px rgba(0,0,0,.44)}
    .fab:active:not(:disabled){transform:scale(.94)}
    .fab-icon{position:absolute;transition:transform .28s cubic-bezier(.22,1,.36,1),opacity .2s ease}
    .fab-icon-close{opacity:0;transform:rotate(-90deg) scale(.6)}
    .root.open .fab-icon-main{opacity:0;transform:rotate(90deg) scale(.6)}
    .root.open .fab-icon-close{opacity:1;transform:rotate(0deg) scale(1)}
    .fab-dot{position:absolute;top:2px;right:2px;width:13px;height:13px;border-radius:9999px;background:#8e8e93;border:2px solid rgba(28,28,32,.9);box-shadow:0 0 8px rgba(0,0,0,.4);transition:background .2s ease,box-shadow .2s ease}
    .fab-dot.ok{background:#34c759;box-shadow:0 0 10px rgba(52,199,89,.9)}
    .fab-dot.warn{background:#ffd60a;box-shadow:0 0 10px rgba(255,214,10,.85)}
    .fab-dot.err{background:#ff453a;box-shadow:0 0 10px rgba(255,69,58,.9);animation:dotPulse 1.8s ease-in-out infinite}
    .fab-badge{position:absolute;left:-3px;bottom:-2px;min-width:20px;height:20px;padding:0 5px;border-radius:9999px;background:linear-gradient(155deg,#248aff,#0a68e6);border:2px solid rgba(24,24,30,.92);color:#fff;font-size:11px;font-weight:700;line-height:16px;text-align:center;font-variant-numeric:tabular-nums;box-shadow:0 3px 10px rgba(10,112,245,.45)}

    @keyframes dotPulse{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(1.16);opacity:.76}}
    @media(max-width:940px){.root.open .chat-stack{top:12px;right:12px;bottom:auto}}
    @media(max-width:560px){:host{right:12px;bottom:14px}.chat-stack{right:12px;bottom:82px;max-width:calc(100vw - 24px)}.root.open .chat-stack{top:12px;right:12px;bottom:auto}.grid{grid-template-columns:1fr;gap:0}.panel{width:calc(100vw - 24px);padding:0 14px 14px;border-radius:24px}.top{margin:0 -14px 10px;padding:14px 14px 10px}}
    @media(prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}
  `);
  const uiRoot = el('div', { class: 'root' });
  const chatStack = el('div', { class: 'chat-stack' });
  const panel = el('section', { class: 'panel', role: 'dialog', 'aria-label': NAME, hidden: true });
  const launcherDot = el('span', { class: 'fab-dot' });
  const launcherBadge = el('span', { class: 'fab-badge', hidden: true });
  let panelOpen = false, hideTimer = null;
  const launcher = el('button', { type: 'button', class: 'fab launcher', 'aria-label': NAME, 'aria-expanded': 'false', title: NAME,
    onclick: () => setPanelOpen(!panelOpen) }, svgNode(ICON_SLIDERS), svgNode(ICON_CLOSE), launcherDot, launcherBadge);
  function setPanelOpen(nextOpen) {
    clearTimeout(hideTimer);
    panelOpen = Boolean(nextOpen);
    launcher.setAttribute('aria-expanded', String(panelOpen));
    launcher.setAttribute('aria-label', panelOpen ? '收起控制面板' : launcher.title);
    if (panelOpen) {
      panel.hidden = false;
      void panel.offsetHeight;
      uiRoot.classList.add('open');
      renderTasks();
    } else {
      uiRoot.classList.remove('open');
      hideTimer = setTimeout(() => { if (!panelOpen) panel.hidden = true; }, 260);
    }
  }
  function pushBubble(text, kind = 'neutral') {
    if (!text) return;
    const maxCount = panelOpen ? BUBBLE_MAX_OPEN : BUBBLE_MAX_CLOSED;
    while (chatStack.children.length >= maxCount) chatStack.firstElementChild.remove();
    const bubble = el('div', { class: `bubble kind-${kind}`, title: '点击关闭' }, text);
    let dismissed = false, timer = null;
    const dismiss = () => {
      if (dismissed) return;
      dismissed = true;
      clearTimeout(timer);
      bubble.classList.add('out');
      setTimeout(() => bubble.remove(), 240);
    };
    const startTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(dismiss, kind === 'error' ? BUBBLE_ERROR_TTL_MS : BUBBLE_TTL_MS);
    };
    bubble.addEventListener('click', dismiss);
    bubble.addEventListener('mouseenter', () => clearTimeout(timer));
    bubble.addEventListener('mouseleave', startTimer);
    chatStack.append(bubble);
    startTimer();
  }
  const noticeText = el('span');
  const noticeBox = el('div', { class: 'notice', hidden: true },
    noticeText, el('button', { type: 'button', class: 'notice-close', title: '关闭提示', 'aria-label': '关闭提示',
      onclick: () => notice('') }, svgNode(ICON_CLOSE_SM)));
  function notice(text, kind = 'warn') {
    noticeText.textContent = text;
    noticeBox.className = `notice kind-${kind}`;
    noticeBox.hidden = !text;
    if (text) pushBubble(text, kind);
  }
  const statusPillText = el('span', {}, '等待登录');
  const statusPill = el('span', { class: 'status-pill' }, el('span', { class: 'status-pill-dot' }), statusPillText);
  const statusLine = el('div', { class: 'status-line' });
  const views = {}, tabs = el('nav', { class: 'tabs' });
  function show(name) {
    for (const [key, view] of Object.entries(views)) view.hidden = key !== name;
    for (const b of tabs.children) b.classList.toggle('selected', b.dataset.name === name);
    renderTasks();
    if (name === 'existing') autoLoad('instances', loadInstances, 0);
    if (name === 'new' && !regionsLoaded) autoLoad('regions', loadRegions, 0);
  }
  for (const [name, title] of [['tasks', '任务'], ['existing', '抢开机'], ['new', '抢新实例'], ['settings', '设置'], ['logs', '日志']]) {
    const b = button(title, () => show(name)); b.dataset.name = name; tabs.append(b);
    views[name] = el('div', { hidden: name !== 'tasks' });
  }
  const closeBtn = el('button', { type: 'button', class: 'close-btn', title: '收起', 'aria-label': '收起',
    onclick: () => setPanelOpen(false) }, svgNode(ICON_CLOSE_SM));
  panel.append(el('div', { class: 'top' },
    el('header', { class: 'head' },
      el('div', { class: 'title-group' }, el('strong', {}, `${NAME} v${VERSION}`), statusPill), closeBtn),
    el('div', { class: 'header-meta' },
      el('div', { class: 'sub-caption' }, '普通容器实例 · 按量计费 · 保持本页面打开'), statusLine),
    noticeBox, tabs), ...Object.values(views));
  uiRoot.append(chatStack, panel, launcher);
  root.append(style, uiRoot);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && panelOpen) setPanelOpen(false); });
  let taskStatusSnapshot = null;
  function renderTasks() {
    const s = read(), account = session().account;
    const current = s.tasks.filter(t => t.account === account);
    const count = current.filter(active).length;
    const successCount = current.filter(t => t.status === 'success').length;
    const cancelledCount = current.filter(t => t.status === 'cancelled').length;
    const nextSnapshot = new Map(s.tasks.map(t => [t.id, t.status]));
    if (taskStatusSnapshot) {
      for (const t of current) {
        if (taskStatusSnapshot.get(t.id) === 'active' && t.status === 'success') pushBubble(`抢卡成功：${t.name}`, 'ok');
      }
    }
    taskStatusSnapshot = nextSnapshot;
    const loggedIn = !!session().token;
    const dotTone = !loggedIn ? 'err' : count > 0 ? (runner ? 'ok' : 'warn') : 'ok';
    const pillLabel = !loggedIn ? '等待登录' : count > 0 ? (runner ? '监控中' : '等待轮次') : '已就绪';
    launcherDot.className = `fab-dot ${dotTone}`;
    statusPill.className = `status-pill ${dotTone}`;
    statusPillText.textContent = pillLabel;
    launcherBadge.textContent = String(count);
    launcherBadge.hidden = count === 0;
    launcher.title = `${NAME} · ${count} 待完成`;
    launcher.setAttribute('aria-label', panelOpen ? '收起控制面板' : launcher.title);
    statusLine.textContent = !loggedIn ? '等待登录；已保存的任务继续保留' :
      `${count} 个任务待完成 · ${runner ? '此页面执行监控' : '等待执行轮次 / 其他页面监控'} · ${s.settings.intervalSeconds} 秒间隔`;
    const statsRow = el('div', { class: 'stats' },
      el('div', { class: 'stat-card active' }, el('div', { class: 'stat-val' }, String(count)), el('div', { class: 'stat-label' }, '监控中')),
      el('div', { class: 'stat-card success' }, el('div', { class: 'stat-val' }, String(successCount)), el('div', { class: 'stat-label' }, '已成功')),
      el('div', { class: 'stat-card cancelled' }, el('div', { class: 'stat-val' }, String(cancelledCount)), el('div', { class: 'stat-label' }, '已取消')));
    views.tasks.replaceChildren(statsRow, el('p', { class: 'muted' }, '两种模式独立完成。创建请求发出后，取消任务不会撤回请求或关闭实例。'));
    if (!current.length) views.tasks.append(el('div', { class: 'empty-state' }, '还没有任务，选择“抢开机”或“抢新实例”开始。'));
    for (const t of current) {
      const reconciling = awaitingReconciliation(t);
      const card = el('article', { class: `card ${t.status}${reconciling ? ' reconciling' : ''}` });
      const actions = el('div', { class: 'bar' }, el('strong', { class: 'card-title' }, t.name));
      if (active(t)) actions.append(button('取消任务', safeAction(async () => {
        let hadIntent = false;
        await update(s => { const task = s.tasks.find(x => x.id === t.id); if (active(task)) {
          hadIntent = !!task.intent;
          task.status = 'cancelled'; task.message = task.intent ? '已取消，已发送创建请求请核对控制台' : '已由你取消';
        } });
        pushBubble(hadIntent ? `已取消：${t.name}，请核对控制台创建结果` : `已取消任务：${t.name}`, hadIntent ? 'warn' : 'neutral');
      }), 'danger'));
      else {
        const remove = button('移除记录', safeAction(async () => {
          await update(s => removeTask(s, t.id));
          pushBubble(`已移除记录：${t.name}`, 'neutral');
        }));
        remove.disabled = !canRemoveTask(t); actions.append(remove);
      }
      const meta = el('div', { class: 'task-meta' });
      if (t.kind === 'new') meta.append(el('div', { class: 'muted' },
        `${t.config.gpus.join(' → ')} · ${t.config.gpuCount} 卡 · ${t.config.regions.map(r => r.name).join(' → ')}${t.config.minMemoryGb ? ` · 内存≥${t.config.minMemoryGb}GB` : ''}\n镜像：${t.config.image.name}`));
      if (t.kind === 'new') meta.append(el('div', { class: 'muted' },
        `实际额外扩容：${t.config.expandGb}GB · 主机可扩容≥${t.config.minExpandGb}GB` +
        `${t.config.minCpuCores ? ` · 实例 CPU≥${t.config.minCpuCores}核` : ''}${t.config.minCpuPerGpu ? ` · 每卡 CPU≥${t.config.minCpuPerGpu}核` : ''}`));
      if (t.kind === 'new') {
        const { min, max } = priceRange(t.config);
        if (min || max) meta.append(el('div', { class: 'muted' }, `折后单卡价格：${min}–${max || '不限'}元/小时`));
      }
      if (t.quote) meta.append(el('div', { class: 'muted' },
        `下单前报价：${yuan(t.quote.gpuHourlyMilli / t.config.gpuCount)}元/卡/小时 · GPU 合计${yuan(t.quote.gpuHourlyMilli)}元/小时 · 数据盘${yuan(t.quote.diskDailyMilli)}元/天`));
      if (t.kind === 'clone') meta.append(el('div', { class: 'muted' }, `克隆源：${t.sourceUuid}\n系统盘＋数据盘 · 地区固定为源实例地区 · 原实例保留\n目标：${t.targetFilters ? `${t.targetFilters.gpus.join(' → ')} · ${t.targetFilters.gpuCount} 卡${t.targetFilters.minMemoryGb ? ` · 内存≥${t.targetFilters.minMemoryGb}GB` : ''}` : '沿用原型号和卡数'}`));
      if (t.instanceUuid) meta.append(el('div', { class: 'muted' }, `实例：${t.instanceUuid}`));
      if (t.marker) meta.append(el('div', { class: 'muted' }, `创建核对名称：${t.marker}`));
      const event = s.events.find(e => e.id === t.id);
      if (event?.error) meta.append(el('div', { class: 'muted' }, `${event.error}；通知稍后重试`));
      card.append(actions,
        el('div', { class: 'status-chip' }, reconciling ? '待核对' : { active: '监控中', success: '已成功', cancelled: '已取消' }[t.status]),
        el('div', { class: 'card-message' }, t.message || '等待首次检查'),
        ...(meta.children.length ? [meta] : []));
      if ((active(t) || t.status === 'cancelled') && t.intent && Date.now() - t.intent.at > 120_000) {
        card.append(el('div', { class: 'task-actions-footer' }, button(active(t) ? '已核对未创建，重新尝试' : '已核对未创建，结束核对', safeAction(async () => {
          if (!window.confirm(`请先到控制台核对不存在名称为 ${t.marker} 的实例和正在创建的实例。${active(t) ? '确认后重新发送创建请求？' : '确认后结束核对？不会重新下单。'}`)) return;
          await update(s => { const task = s.tasks.find(x => x.id === t.id); if (task && !task.instanceUuid && task.intent?.at === t.intent.at) {
            task.intent = null; task.nextAt = 0; task.message = active(task) ? '你已核对未创建，继续抢卡' : '已取消；你已核对未创建';
          } });
          pushBubble(`已清除核对标记：${t.name}`, 'neutral');
        }))));
      }
      views.tasks.append(card);
    }
    const foreign = s.tasks.filter(t => t.account !== account && active(t)).length;
    if (foreign) views.tasks.append(el('p', { class: 'muted' }, `其他账号有 ${foreign} 个待完成任务；切回对应账号后自动继续。`));
    views.logs.replaceChildren(s.logs.length
      ? el('div', { class: 'log-list' }, ...s.logs.map(l => el('div', { class: 'log' }, `${new Date(l.at).toLocaleString()}  ${l.text}`)))
      : el('div', { class: 'empty-state' }, '暂无日志记录。'));
  }
  onState = renderTasks;
  GM_addValueChangeListener(KEY, () => renderTasks());

  const autoTimers = new Map();
  function cancelAuto(key) { clearTimeout(autoTimers.get(key)); autoTimers.delete(key); }
  function autoLoad(key, fn, delay = 200) {
    cancelAuto(key);
    autoTimers.set(key, setTimeout(async () => {
      autoTimers.delete(key);
      try { await fn(); } catch (error) {
        notice(error.message, 'error');
        if (error instanceof ApiError && session().token && error.code !== 'AccountChanged') autoLoad(key, fn, 10000);
      }
    }, delay));
  }
  let regionsLoaded = false, instancesGeneration = 0;
  const instanceList = el('div'), selectedInstances = new Map();
  async function loadInstances() {
    const generation = ++instancesGeneration, account = session().account;
    const rows = await api.instances(account);
    if (generation !== instancesGeneration || account !== session().account) return;
    const previouslySelected = new Set(selectedInstances.keys());
    instanceList.replaceChildren(); selectedInstances.clear();
    for (const r of rows) {
      if (previouslySelected.has(r.uuid)) selectedInstances.set(r.uuid, r);
      const cb = input('checkbox', '', { checked: previouslySelected.has(r.uuid), onchange: () => {
        if (cb.checked) selectedInstances.set(r.uuid, r); else selectedInstances.delete(r.uuid);
        refreshCloneEditor();
      } });
      const display = instanceDisplay(r);
      instanceList.append(el('label', { class: 'check instance-option' }, cb, el('span', { class: 'instance-detail' },
        el('strong', {}, r.name || r.uuid), el('span', { class: 'instance-meta' },
          el('span', { class: `state-badge state-${display.tone}` }, display.status),
          el('span', {}, `${display.gpu} · ${display.count} 卡`), display.mode ? el('span', { class: 'muted' }, display.mode) : null))));
    }
    if (!rows.length) instanceList.append(el('p', {}, '当前账号没有普通容器实例'));
    refreshCloneEditor();
  }
  const existingMode = el('select', {}, el('option', { value: 'existing' }, '原实例开机'),
    el('option', { value: 'clone' }, '克隆为新实例并开机（含数据盘）'));
  const clonePanel = el('div', { hidden: true });
  existingMode.addEventListener('change', () => refreshCloneEditor());
  views.existing.append(section(null, '选择已有实例', '可多选目标，每个实例都需要成功。',
    instanceList),
    section(null, '开始抢开机', '原实例开机：无卡模式会先关机。克隆模式：源实例先关机，在同地区其他主机创建按量计费实例，复制系统盘和数据盘；原实例保留。',
    label('开机方式', existingMode), clonePanel,
    button('启动所选实例抢卡', safeAction(async () => {
      if (!selectedInstances.size) throw new Error('请先选择实例');
      const account = session().account;
      if (!account) throw new Error('请先登录 AutoDL');
      const rows = [...selectedInstances.values()];
      const targetFilters = existingMode.value === 'clone' ? readCloneFilters() : null;
      let added = 0;
      await update(s => { for (const r of rows) {
        if (s.tasks.some(t => t.account === account && active(t) && (t.sourceUuid || t.instanceUuid) === r.uuid)) continue;
        const id = uid(), cloning = existingMode.value === 'clone';
        s.tasks.push({ id, kind: existingMode.value, name: `${cloning ? '克隆：' : ''}${r.name || r.uuid}`, account,
          ...(cloning ? { sourceUuid: r.uuid, marker: `ADLH-${id}`, targetFilters } : { instanceUuid: r.uuid }),
          status: 'active', createdAt: Date.now(), message: cloning ? '等待克隆（含数据盘）' : '等待抢开机', nextAt: 0 });
        added++;
      } });
      pushBubble(added ? `已添加 ${added} 个${existingMode.value === 'clone' ? '克隆' : '抢开机'}任务` : '所选实例已在监控中', added ? 'ok' : 'neutral');
      show('tasks'); loop();
    }), 'primary')));

  function orderedPicker(title, onChange = () => {}) {
    const selected = [], available = el('div', { class: 'picks' }), ordered = el('div'); let options = [];
    function render() {
      available.replaceChildren(...options.map(o => button(o.name, () => {
        const i = selected.findIndex(x => x.id === o.id);
        if (i >= 0) selected.splice(i, 1); else selected.push(o);
        render(); onChange();
      }, selected.some(x => x.id === o.id) ? 'selected' : '')));
      ordered.replaceChildren(...selected.map((o, i) => el('div', { class: 'ordered' }, el('span', {}, `${i + 1}. ${o.name}`),
        button('↑', () => { if (i > 0) { [selected[i - 1], selected[i]] = [selected[i], selected[i - 1]]; render(); } }),
        button('↓', () => { if (i < selected.length - 1) { [selected[i + 1], selected[i]] = [selected[i], selected[i + 1]]; render(); } }))));
    }
    return { node: el('div', {}, el('div', { class: 'picker-title' }, title), available, ordered), get: () => clone(selected),
      setOptions(list) {
        options = list;
        const refreshed = selected.map(s => list.find(o => o.id === s.id)).filter(Boolean);
        selected.splice(0, selected.length, ...refreshed); render(); onChange();
      } };
  }
  const gpuPicker = orderedPicker('可选 GPU 型号 · 多选，↑↓调整优先级', () => {
    resetImages('选择 GPU 后自动加载镜像'); resetDrivers(); refreshNewForm();
    if (gpuPicker.get().length) { autoLoad('drivers', loadDrivers); autoLoad('images', loadImages); }
  });
  const regionPicker = orderedPicker('可选地区 · 多选，↑↓调整地区优先级', () => {
    gpuQueryGeneration++; gpuPicker.setOptions([]);
    cancelAuto('gpus');
    gpuHint.textContent = regionPicker.get().length ? '正在加载所选地区的 GPU…' : '请先选择地区。';
    refreshNewForm();
    if (regionPicker.get().length) autoLoad('gpus', loadRegionGpus);
  });
  const taskName = input('text', '', { placeholder: '例如：训练任务 A' });
  const gpuCount = input('number', 1, { min: 1, step: 1 });
  const minMemory = input('number', 0, { min: 0, step: 'any' });
  const minCpu = input('number', 0, { min: 0, step: 'any' });
  const minCpuPerGpu = input('number', 0, { min: 0, step: 'any' });
  const minGpuPrice = input('number', 0, { min: 0, step: '0.001' });
  const maxGpuPrice = input('number', 0, { min: 0, step: '0.001' });
  const minExpand = input('number', 0, { min: 0, step: 1 });
  const expand = input('number', 0, { min: 0, step: 1 });
  const driverMode = el('select', {}, el('option', { value: 'any' }, '不限制'), el('option', { value: 'minimum' }, '最低版本'), el('option', { value: 'exact' }, '指定版本'));
  const driverValue = el('select', {}, el('option', { value: '' }, '先读取已有驱动版本'));
  const driverExact = el('div', { class: 'driver-choices', hidden: true });
  const driverHint = el('p', { class: 'muted' }, '选择 GPU 后读取已有驱动版本。');
  let driverVersions = [], driverQueryGeneration = 0;
  const exactVersions = new Set();
  function renderDriverOptions() {
    driverExact.replaceChildren(...driverVersions.map(v => {
      const cb = input('checkbox', '', { checked: exactVersions.has(v), onchange: () => {
        if (cb.checked) exactVersions.add(v); else exactVersions.delete(v);
      } });
      return el('label', { class: 'check' }, cb, v);
    }));
  }
  function resetDrivers() {
    cancelAuto('drivers');
    driverQueryGeneration++; driverVersions = []; exactVersions.clear();
    driverValue.replaceChildren(el('option', { value: '' }, '等待自动加载驱动版本')); renderDriverOptions();
    driverHint.textContent = '选择 GPU 后自动加载已有驱动版本。';
  }
  async function loadDrivers() {
    const gpus = gpuPicker.get(); if (!gpus.length) throw new Error('先选择 GPU 型号');
    const generation = ++driverQueryGeneration, account = session().account;
    driverHint.textContent = '正在加载主机显卡驱动…';
    try {
      const c = { gpus: gpus.map(g => g.name), regions: regionPicker.get(), gpuCount: 1 };
      const rows = await api.machines(c, account, true);
      if (generation !== driverQueryGeneration || account !== session().account) return;
      driverVersions = availableDrivers(rows.filter(r => c.gpus.includes(r.gpu_name) && c.regions.some(region => region.signs.includes(r.region_sign))));
      exactVersions.clear();
      driverValue.replaceChildren(el('option', { value: '' }, driverVersions.length ? '请选择最低驱动版本' : '没有可用的驱动版本'),
        ...driverVersions.map(v => el('option', { value: v }, v)));
      renderDriverOptions();
      driverHint.textContent = driverVersions.length ? `读取到 ${driverVersions.length} 个已有版本，包含当前无空闲卡主机的驱动。指定版本可多选。` : '未读到有效驱动版本，可保持“不限制”或稍后重试。';
    } catch (error) {
      if (generation !== driverQueryGeneration || account !== session().account) return;
      driverHint.textContent = '驱动读取失败，请重试。'; throw error;
    } finally { if (generation === driverQueryGeneration) refreshNewForm(); }
  }
  const imageType = el('select', {}, el('option', { value: 'base' }, '官方基础镜像'), el('option', { value: 'private' }, '我的私有镜像'));
  const imageSelect = el('select', {}, el('option', { value: '' }, '选择 GPU 后自动加载镜像'));
  let images = [], imageQueryGeneration = 0, gpuQueryGeneration = 0;
  const gpuHint = el('p', { class: 'muted' }, '请先选择地区。');
  function resetImages(text) {
    cancelAuto('images');
    imageQueryGeneration++; images = [];
    imageSelect.replaceChildren(el('option', { value: '' }, text));
  }
  imageType.addEventListener('change', () => { resetImages('正在自动加载镜像…'); refreshNewForm(); if (gpuPicker.get().length) autoLoad('images', loadImages); });
  imageSelect.addEventListener('change', () => refreshNewForm());
  async function loadRegions() {
    const account = session().account;
    const data = await api.call('/api/v1/region/list', undefined, account);
    if (account !== session().account) return;
    if (!Array.isArray(data)) throw new Error('地区列表结构发生变化');
    regionPicker.setOptions(groupRegions(data));
    regionsLoaded = true;
  }
  async function loadRegionGpus() {
    const regions = regionPicker.get(); if (!regions.length) throw new Error('请先选择地区');
    const generation = ++gpuQueryGeneration, account = session().account;
    gpuHint.textContent = '正在加载所选地区的 GPU 型号…';
    try {
      const [regional, catalog] = await Promise.all([
        api.call('/api/v1/machine/region/gpu_type', { region_sign_list: [...new Set(regions.flatMap(r => r.signs))] }, account),
        api.call('/api/v1/machine/gpu_type', undefined, account)
      ]);
      if (generation !== gpuQueryGeneration || account !== session().account) return;
      const options = regionalGpuOptions(regional, catalog);
      gpuPicker.setOptions(options);
      gpuHint.textContent = options.length ? `所选地区共有 ${options.length} 种 GPU 可选，暂时无空闲卡的型号也可以监控。` : '这些地区没有可选 GPU，请更换地区。';
    } catch (error) {
      if (generation !== gpuQueryGeneration || account !== session().account) return;
      gpuHint.textContent = 'GPU 读取失败，请重试。'; throw error;
    } finally { if (generation === gpuQueryGeneration) refreshNewForm(); }
  }
  async function loadImages() {
    const gpus = gpuPicker.get(); if (!gpus.length) throw new Error('先选择 GPU 型号');
    const architectures = new Set(gpus.map(g => `${g.chip_corp}/${g.cpu_arch}`));
    if (architectures.size !== 1) throw new Error('同一任务的 GPU 需使用相同芯片厂商和 CPU 架构，以匹配镜像');
    const generation = ++imageQueryGeneration, type = imageType.value;
    const body = { chip_corp: [gpus[0].chip_corp], cpu_arch: [gpus[0].cpu_arch] };
    const data = await api.call(type === 'base' ? '/api/v1/image/all' : '/api/v1/image/private/get', body, session().account);
    if (generation !== imageQueryGeneration || type !== imageType.value) return;
    if (!Array.isArray(data)) throw new Error('镜像列表结构发生变化');
    images = type === 'base' ? flattenImages(data) : data.map(i => ({ type: 'private', uuid: i.image_uuid,
      name: i.name || i.image_uuid, chip_corp: i.chip_corp, cpu_arch: i.cpu_arch, cuda: i.cuda_v }));
    images = images.map(i => ({ ...i, chip_corp: i.chip_corp || gpus[0].chip_corp, cpu_arch: i.cpu_arch || gpus[0].cpu_arch }));
    imageSelect.replaceChildren(el('option', { value: '' }, images.length ? '请选择镜像' : '没有可用镜像'),
      ...images.map(i => el('option', { value: i.uuid }, i.name)));
    refreshNewForm();
  }
  const minimumDriverField = label('最低驱动版本', driverValue);
  const filtersFields = el('fieldset', {}, el('div', { class: 'grid' }, label('每个实例 GPU 数量', gpuCount), label('实例最低内存（GB，0 不限制）', minMemory)),
    el('p', { class: 'muted' }, '内存按每张 GPU 分配的容量 × 所选卡数计算，筛选实例总内存。'),
    el('div', { class: 'grid' }, label('实例 CPU 至少（核，0 不限制）', minCpu), label('每卡 CPU 至少（核，0 不限制）', minCpuPerGpu)),
    el('div', { class: 'grid' }, label('折后单卡最低价（元/小时，0 不限制）', minGpuPrice), label('折后单卡最高价（元/小时，0 不限制）', maxGpuPrice)),
    el('p', { class: 'muted' }, '使用当前账号的平台报价，计入账号折扣；区间包含上下限，两端填同值即精确匹配。数据盘日费单列，不计入单卡价格。'),
    label('显卡驱动筛选', driverMode), driverHint, minimumDriverField, driverExact,
    el('div', { class: 'grid' }, label('主机可扩容容量至少（GB）', minExpand), label('实际额外扩容（GB，0 使用基础盘）', expand)));
  const imageFields = el('fieldset', {}, label('镜像来源', imageType), label('使用的镜像', imageSelect));
  const startNewButton = button('添加并启动新实例任务', safeAction(async () => {
      const image = images.find(i => i.uuid === imageSelect.value && i.type === imageType.value);
      const selectedGpus = gpuPicker.get();
      if (image && selectedGpus.some(g => g.chip_corp !== image.chip_corp || g.cpu_arch !== image.cpu_arch)) throw new Error('GPU 架构已更改，请重新读取镜像');
      const c = { gpus: selectedGpus.map(g => g.name), regions: regionPicker.get(), gpuCount: Number(gpuCount.value),
        driver: { mode: driverMode.value, value: driverMode.value === 'minimum' ? driverValue.value : driverMode.value === 'exact' ? [...exactVersions].join(',') : '' }, minExpandGb: Number(minExpand.value), expandGb: Number(expand.value), minMemoryGb: Number(minMemory.value),
        minCpuCores: Number(minCpu.value), minCpuPerGpu: Number(minCpuPerGpu.value), minGpuPriceYuan: Number(minGpuPrice.value), maxGpuPriceYuan: Number(maxGpuPrice.value), image };
      validateNew(c);
      const account = session().account; if (!account) throw new Error('请先登录 AutoDL');
      const id = uid(), name = taskName.value.trim();
      await update(s => { s.tasks.push({ id, marker: `ADLH-${id}`, kind: 'new', name: name || `新实例任务 ${s.tasks.length + 1}`,
        account, config: c, status: 'active', createdAt: Date.now(), nextAt: 0, message: '等待空闲 GPU' }); });
      pushBubble(`已启动新实例任务${name ? `：${name}` : ''}`, 'ok');
      show('tasks'); loop();
    }), 'primary');
  function refreshNewForm() {
    const hasGpu = gpuPicker.get().length > 0;
    filtersFields.disabled = !hasGpu; imageFields.disabled = !hasGpu;
    minimumDriverField.hidden = driverMode.value !== 'minimum'; driverExact.hidden = driverMode.value !== 'exact';
    driverValue.disabled = driverMode.value !== 'minimum' || !driverVersions.length;
    startNewButton.disabled = !hasGpu || !imageSelect.value;
  }
  driverMode.addEventListener('change', refreshNewForm);
  views.new.append(el('p', { class: 'muted' }, '每个任务创建一个实例，可添加多个独立任务。按步骤配置；抢卡时仍优先 GPU 型号，再按地区排序。'),
    section(1, '选择地区', '地区自动加载，选择需要监控的机房。', regionPicker.node),
    section(2, '选择 GPU', '只展示所选地区中存在的型号。', gpuHint, gpuPicker.node),
    section(3, '设置筛选条件', '选择 GPU 后，可设置卡数、内存、显卡驱动和磁盘容量。', filtersFields),
    section(4, '选择镜像', '支持官方基础镜像和自己的私有镜像。', imageFields),
    section(5, '创建监控任务', '配置完成后自动监控，抢到一个实例即完成此任务。', label('任务名称', taskName),
      el('div', { class: 'section-footer' }, startNewButton)));
  refreshNewForm();

  // 克隆目标与新实例使用相同筛选结构；地区和镜像固定由源实例提供。
  clonePanel.className = 'clone-filter-editor';
  let cloneScopeKey = '', cloneScopeGeneration = 0, cloneDriverGeneration = 0, cloneRegions = [], cloneScopeReady = false;
  const cloneScopeHint = el('p', { class: 'muted' }, '先选择源实例，自动加载其地区的 GPU。');
  const cloneDriverHint = el('p', { class: 'muted' }, '选择目标 GPU 后自动加载已有驱动。');
  const cloneCount = input('number', 1, { min: 1, step: 1 });
  const cloneMemory = input('number', 0, { min: 0, step: 'any' });
  const cloneMinExpand = input('number', 0, { min: 0, step: 1 });
  const cloneExpand = input('number', 0, { min: 0, step: 1 });
  const cloneDriverMode = el('select', {}, el('option', { value: 'any' }, '不限制'),
    el('option', { value: 'minimum' }, '最低版本'), el('option', { value: 'exact' }, '指定版本'));
  const cloneDriverMinimum = el('select', {}, el('option', { value: '' }, '选择 GPU 后自动加载'));
  const cloneDriverExact = el('div', { class: 'driver-choices', hidden: true });
  const cloneExactVersions = new Set();
  const cloneMinimumField = label('克隆最低驱动版本', cloneDriverMinimum);
  function updateCloneDriverMode() {
    cloneMinimumField.hidden = cloneDriverMode.value !== 'minimum';
    cloneDriverExact.hidden = cloneDriverMode.value !== 'exact';
  }
  cloneDriverMode.addEventListener('change', updateCloneDriverMode);
  const cloneGpuPicker = orderedPicker('目标 GPU · 多选，↑↓调整优先级', () => {
    cloneDriverGeneration++; cancelAuto('clone-drivers'); cloneExactVersions.clear();
    cloneDriverMinimum.replaceChildren(el('option', { value: '' }, '选择 GPU 后自动加载'));
    cloneDriverExact.replaceChildren();
    if (cloneGpuPicker.get().length) autoLoad('clone-drivers', loadCloneDrivers);
    cloneDriverHint.textContent = cloneGpuPicker.get().length ? '正在加载目标 GPU 的驱动…' : '选择目标 GPU 后自动加载已有驱动。';
  });
  async function loadCloneDrivers() {
    const gpus = cloneGpuPicker.get().map(g => g.name); if (!gpus.length || !cloneScopeReady) return;
    const generation = ++cloneDriverGeneration, account = session().account;
    const rows = await api.machines({ gpus, regions: cloneRegions, gpuCount: 1 }, account, true);
    if (generation !== cloneDriverGeneration || account !== session().account) return;
    const versions = availableDrivers(rows.filter(r => gpus.includes(r.gpu_name) && cloneRegions.some(region => region.signs.includes(r.region_sign))));
    cloneDriverMinimum.replaceChildren(el('option', { value: '' }, '请选择最低驱动版本'), ...versions.map(v => el('option', { value: v }, v)));
    cloneDriverExact.replaceChildren(...versions.map(v => el('label', { class: 'check' },
      input('checkbox', '', { onchange: e => { if (e.target.checked) cloneExactVersions.add(v); else cloneExactVersions.delete(v); } }), v)));
    cloneDriverHint.textContent = versions.length ? `已加载 ${versions.length} 个驱动版本，指定版本可多选。` : '暂无有效驱动版本，可选择“不限制”。';
  }
  function refreshCloneEditor() {
    clonePanel.hidden = existingMode.value !== 'clone';
    const rows = [...selectedInstances.values()];
    const key = clonePanel.hidden ? '' : `${session().account}|${rows.map(r => `${r.uuid}:${r.region_sign}`).sort().join('|')}`;
    if (key === cloneScopeKey) return;
    cloneScopeKey = key; cloneScopeGeneration++; cloneScopeReady = false;
    cancelAuto('clone-gpus'); cloneGpuPicker.setOptions([]); cloneRegions = [];
    if (clonePanel.hidden || !rows.length) { cloneScopeHint.textContent = '请先选择源实例，地区固定为源实例地区。'; return; }
    cloneScopeHint.textContent = '正在自动加载源实例地区的 GPU…';
    autoLoad('clone-gpus', loadCloneGpus);
  }
  async function loadCloneGpus() {
    const generation = cloneScopeGeneration, account = session().account, sources = [...selectedInstances.values()];
    if (!sources.length || clonePanel.hidden) return;
    const regions = groupRegions(await api.regions(account));
    const selected = sources.map(source => regions.find(r => r.signs.includes(source.region_sign)));
    if (selected.some(r => !r)) throw new Error('无法确定源实例地区，暂不允许克隆');
    const uniqueRegions = [...new Map(selected.map(r => [r.id, r])).values()];
    const [catalog, ...regional] = await Promise.all([api.call('/api/v1/machine/gpu_type', undefined, account),
      ...uniqueRegions.map(r => api.call('/api/v1/machine/region/gpu_type', { region_sign_list: r.signs }, account))]);
    if (generation !== cloneScopeGeneration || account !== session().account) return;
    const common = regional.map(rows => new Set(regionalGpuOptions(rows, catalog).map(g => g.id)));
    cloneRegions = uniqueRegions; cloneScopeReady = true;
    cloneGpuPicker.setOptions(catalog.filter(g => common.every(set => set.has(g.gpu_name))).map(g => ({ ...g, id: g.gpu_name, name: g.gpu_name })));
    cloneScopeHint.textContent = `地区固定：${uniqueRegions.map(r => r.name).join('、')}。${common.length > 1 ? '仅列出各源地区共同支持的卡型；每个任务在自己的源地区克隆。' : '可选择该地区的其他卡型，暂时无空闲卡的型号也能监控。'}`;
  }
  function readCloneFilters() {
    if (!cloneScopeReady) throw new Error('请等待克隆目标卡型加载完成');
    const c = { gpus: cloneGpuPicker.get().map(g => g.name), gpuCount: Number(cloneCount.value),
      driver: { mode: cloneDriverMode.value, value: cloneDriverMode.value === 'minimum' ? cloneDriverMinimum.value : cloneDriverMode.value === 'exact' ? [...cloneExactVersions].join(',') : '' },
      minExpandGb: Number(cloneMinExpand.value), expandGb: Number(cloneExpand.value), minMemoryGb: Number(cloneMemory.value) };
    validateNew({ ...c, regions: cloneRegions, image: { uuid: 'source-instance' } }); return c;
  }
  clonePanel.append(section(null, '克隆目标筛选', '可更换显卡和卡数；源实例地区及系统盘固定，不提供地区或镜像选择。',
    cloneScopeHint, cloneGpuPicker.node,
    el('div', { class: 'grid' }, label('克隆 GPU 数量', cloneCount), label('克隆实例最低内存（GB，0 不限制）', cloneMemory)),
    el('p', { class: 'muted' }, '按每张 GPU 分配的内存 × 目标卡数筛选实例总内存。'), label('克隆显卡驱动筛选', cloneDriverMode),
    cloneDriverHint, cloneMinimumField, cloneDriverExact,
    el('div', { class: 'grid' }, label('克隆主机可扩容容量至少（GB）', cloneMinExpand), label('克隆实际额外扩容（GB）', cloneExpand)),
    el('p', { class: 'muted' }, '始终复制系统盘和数据盘。若所选扩容小于完整复制所需容量，会自动提高目标盘容量。')));
  updateCloneDriverMode();

  const settings = read().settings;
  const interval = input('number', settings.intervalSeconds, { min: MIN_INTERVAL_SECONDS, step: 1 });
  const sound = input('checkbox', '', { checked: settings.sound });
  const desktop = input('checkbox', '', { checked: settings.desktop });
  const server = input('checkbox', '', { checked: settings.serverChan });
  const sendKey = input('password', settings.sendKey, { placeholder: '可选，填写 Server酱 SendKey', autocomplete: 'off' });
  views.settings.append(section(null, '监控频率', '所有任务共用一个检查间隔。', label('全局检查间隔（秒，最小 5，默认 10）', interval)),
    section(null, '本地提醒', '首次点击“测试提醒”解锁声音；浏览器可能限制后台定时器和声音。',
      switchRow('提示音', sound), switchRow('浏览器桌面通知', desktop)),
    section(null, '微信通知 · 可选', 'SendKey 只保存在本机油猴存储中。请到 Server酱后台绑定微信推送渠道。',
      switchRow('启用 Server酱微信通知（可选）', server), secretField('Server酱 SendKey', sendKey)),
    el('div', { class: 'bar settings-actions' },
    button('保存设置', safeAction(async () => {
      const n = Number(interval.value); if (!Number.isInteger(n) || n < MIN_INTERVAL_SECONDS) throw new Error(`检查间隔应为至少 ${MIN_INTERVAL_SECONDS} 秒的整数`);
      if (server.checked) serverChanUrl(sendKey.value.trim());
      await update(s => { s.settings = { intervalSeconds: n, sound: sound.checked, desktop: desktop.checked,
        serverChan: server.checked, sendKey: sendKey.value.trim() }; }); notice('设置已保存', 'ok');
    }), 'primary'), button('测试提醒', safeAction(async () => {
      if (sound.checked) await beep();
      if (desktop.checked) GM_notification({ title: NAME, text: '测试提醒：通知已启用', timeout: 8000 });
      if (server.checked) await sendServer(sendKey.value.trim(), `${NAME}测试`, 'Server酱可选通知已连接');
      notice('测试提醒已发送', 'ok');
    }))));
  show('tasks'); loop();
  if (session().token) { autoLoad('regions', loadRegions, 0); autoLoad('instances', loadInstances, 0); }
})();
