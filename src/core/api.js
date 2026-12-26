  // API
  class ApiError extends Error {
    constructor(message, code = 'NetworkError', uncertain = false) {
      super(message); this.code = code; this.uncertain = uncertain;
    }
  }
  class Api {
    constructor(session, fetcher = (...args) => globalThis.fetch(...args), onTrace = null) {
      this.session = session; this.fetcher = fetcher; this.onTrace = typeof onTrace === 'function' ? onTrace : null;
    }
    emitTrace(entry) {
      if (!this.onTrace) return;
      try { this.onTrace(entry); } catch { /* 诊断回调异常不影响主请求流程 */ }
    }
    async call(path, body, account, methodOverride = null) {
      const session = this.session();
      if (!session.token || !session.account) throw new ApiError(tr('errNeedLogin'), 'AuthorizeFailed');
      if (account && account !== session.account) throw new ApiError(tr('errAccountChanged'), 'AccountChanged');
      if (session.subUser) path = path.replace('/api/v1/', '/api/v1/sub_user/');
      const method = methodOverride || (body === undefined ? 'GET' : 'POST');
      const safePath = summarizeApiPath(path);
      const t0 = Date.now();
      const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 15_000);
      try {
        const res = await this.fetcher(path, { method, credentials: 'include',
          headers: { Authorization: session.token, AppVersion: session.appVersion, 'Content-Type': 'application/json' },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: controller.signal });
        const ms = Date.now() - t0;
        if (!res.ok) {
          const err = new ApiError(tr('errHttp', { status: res.status }), `HTTP${res.status}`, ![401, 403].includes(res.status));
          this.emitTrace({ kind: 'error', scope: 'api', text: `${method} ${safePath} · HTTP ${res.status} (${ms}ms)`, meta: { method, path: safePath, status: res.status, ms, code: err.code, uncertain: err.uncertain } });
          throw err;
        }
        const json = await res.json();
        if (json.code !== 'Success') {
          const err = new ApiError(String(json.msg || json.code || tr('errInvalidResponse')).slice(0, 240), json.code || 'InvalidResponse', !rejectedCodes.has(json.code));
          this.emitTrace({ kind: 'warn', scope: 'api', text: `${method} ${safePath} · ${err.code} (${ms}ms)`, meta: { method, path: safePath, status: res.status, ms, code: err.code, msg: err.message, uncertain: err.uncertain } });
          throw err;
        }
        const count = Array.isArray(json.data?.list) ? json.data.list.length : Array.isArray(json.data) ? json.data.length : undefined;
        const total = json.data?.result_total;
        const suffix = count !== undefined ? ` · ${count}${total != null ? `/${total}` : ''}` : '';
        this.emitTrace({ kind: 'neutral', scope: 'api', text: `${method} ${safePath} · OK${suffix} (${ms}ms)`, meta: { method, path: safePath, status: res.status, ms, ...(count !== undefined ? { count } : {}), ...(total != null ? { total } : {}) } });
        return json.data;
      } catch (error) {
        if (error instanceof ApiError) throw error;
        const ms = Date.now() - t0;
        this.emitTrace({ kind: 'error', scope: 'api', text: `${method} ${safePath} · NetworkError (${ms}ms)`, meta: { method, path: safePath, ms, error: error?.message || String(error) } });
        throw new ApiError(tr('errNetwork'), 'NetworkError', true);
      } finally { clearTimeout(timer); }
    }
    async pages(path, body, account) {
      const result = [];
      for (let page = 1; ; page++) {
        const data = await this.call(path, { ...body, page_index: page, page_size: 90 }, account);
        const list = Array.isArray(data?.list) ? data.list : [];
        const pageSize = Number(data?.page_size) || 90;
        const resultTotal = data?.result_total;
        result.push(...list);
        if (!list.length || (resultTotal != null ? result.length >= resultTotal : list.length < pageSize)) return result;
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
      const discounts = Array.isArray(data?.discount_list) ? data.discount_list : [];
      const instance = discounts.filter(d => d && d.product_type === 'instance').at(-1);
      const gpuHourlyMilli = instance ? instance.origin_price - instance.total_reduction : data?.origin_price;
      if (!(gpuHourlyMilli >= 0)) throw new ApiError(tr('errInvalidPrice'), 'InvalidPrice');
      return { gpuHourlyMilli, diskDailyMilli: data.data_disk_info?.data_disk_deal_daily_price || 0 };
    }
    create(task, m) { return this.call('/api/v1/order/instance/create/payg', createPayload(task, m), task.account); }
    clone(task, m) { return this.call('/api/v1/order/instance/clone/payg', clonePayload(task, m), task.account); }
    snapshot(uuid, account) { return this.call(`/api/v1/instance/snapshot?instance_uuid=${encodeURIComponent(uuid)}`, undefined, account); }
    regions(account) { return this.call('/api/v1/region/list', undefined, account); }
    machineTags(account) { return this.call('/api/v1/machine/tag', undefined, account); }
    regionGpuTypes(signs, account) { return this.call('/api/v1/machine/region/gpu_type', { region_sign_list: signs }, account); }
    async marketMachines(regionSigns, account, pageSize = 500, concurrency = 4, gpuNames = []) {
      if (!Array.isArray(regionSigns) || !regionSigns.length) return [];
      const base = {
        charge_type: 'payg', gpu_type_name: Array.isArray(gpuNames) ? gpuNames : [], gpu_idle_num: 0,
        region_sign_list: regionSigns, default_order: true,
        machine_tag_name: [], mount_net_disk: false, cpu_arch: [], chip_corp: [],
        instance_disk_size_order: '', date_range: '', date_from: '', date_to: '',
        pay_price_order: '', gpu_idle_type: ''
      };
      const first = await this.call('/api/v1/user/machine/list', { ...base, page_index: 1, page_size: pageSize }, account);
      const result = Array.isArray(first?.list) ? [...first.list] : [];
      const actualSize = Number(first?.page_size) || pageSize;
      const total = first?.result_total != null ? Number(first.result_total) : null;
      if (!result.length) return result;
      if (total != null && result.length >= total) return result;
      if (total == null) {
        if (result.length < actualSize) return result;
        for (let page = 2; ; page++) {
          const next = await this.call('/api/v1/user/machine/list', { ...base, page_index: page, page_size: actualSize }, account);
          const rows = Array.isArray(next?.list) ? next.list : [];
          result.push(...rows);
          if (!rows.length || rows.length < actualSize) return result;
        }
      }
      const totalPages = Math.ceil(total / actualSize);
      const pendingPages = [];
      for (let page = 2; page <= totalPages; page++) pendingPages.push(page);
      const pageBuckets = new Map();
      let cursor = 0;
      const workerCount = Math.min(Math.max(1, concurrency), pendingPages.length);
      await Promise.all(Array.from({ length: workerCount }, async () => {
        while (cursor < pendingPages.length) {
          const page = pendingPages[cursor++];
          const data = await this.call('/api/v1/user/machine/list', { ...base, page_index: page, page_size: actualSize }, account);
          pageBuckets.set(page, Array.isArray(data?.list) ? data.list : []);
        }
      }));
      for (const page of pendingPages) result.push(...(pageBuckets.get(page) || []));
      return result;
    }
    userDetail(account) { return this.call('/api/v1/user/detail', undefined, account); }
    memberDetail(account) { return this.call('/api/v1/user/member/detail', undefined, account); }
    wallet(account) { return this.call('/api/v1/wallet', undefined, account); }
    retryClone(uuid, account) { return this.call('/api/v1/instance/clone/retry', { instance_uuid: uuid }, account); }
    init(uuid, account) { return this.call('/api/v1/instance/init', { instance_uuid: uuid }, account); }
    instanceMonitor(uuid, account) { return this.call(`/api/v1/instance/monitor?instance_uuid=${encodeURIComponent(uuid)}`, undefined, account); }
    renameInstance(uuid, instanceName, account) { return this.call('/api/v1/instance/name', { instance_uuid: uuid, instance_name: String(instanceName ?? '') }, account, 'PUT'); }
    setInstanceSshPwd(uuid, newPwd, account) { return this.call('/api/v1/instance/ssh_pwd', { instance_uuid: uuid, new_pwd: String(newPwd ?? '') }, account, 'PUT'); }
    setTimedShutdown(uuid, shutdownAt, account) { return this.call('/api/v1/instance/timed/shutdown', { instance_uuid: uuid, shutdown_at: String(shutdownAt ?? '') }, account, 'POST'); }
    releaseInstance(uuid, account) { return this.call('/api/v1/instance/release', { instance_uuid: uuid }, account, 'POST'); }
    async callPublic(path, body) {
      const session = this.session();
      const method = body === undefined ? 'GET' : 'POST';
      const safePath = summarizeApiPath(path);
      const t0 = Date.now();
      const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 15_000);
      try {
        const headers = { 'Content-Type': 'application/json' };
        if (session?.appVersion) headers.AppVersion = session.appVersion;
        const res = await this.fetcher(path, {
          method, credentials: 'include', headers,
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          signal: controller.signal
        });
        const ms = Date.now() - t0;
        if (!res.ok) {
          const err = new ApiError(tr('errHttp', { status: res.status }), `HTTP${res.status}`, ![401, 403].includes(res.status));
          this.emitTrace({ kind: 'error', scope: 'api', text: `${method} ${safePath} · HTTP ${res.status} (${ms}ms)`, meta: { method, path: safePath, status: res.status, ms, code: err.code } });
          throw err;
        }
        const json = await res.json();
        if (json.code !== 'Success') {
          const err = new ApiError(String(json.msg || json.code || tr('errInvalidResponse')).slice(0, 240), json.code || 'InvalidResponse', false);
          this.emitTrace({ kind: 'warn', scope: 'api', text: `${method} ${safePath} · ${err.code} (${ms}ms)`, meta: { method, path: safePath, status: res.status, ms, code: err.code } });
          throw err;
        }
        this.emitTrace({ kind: 'neutral', scope: 'api', text: `${method} ${safePath} · OK (${ms}ms)`, meta: { method, path: safePath, status: res.status, ms } });
        return json.data;
      } catch (error) {
        if (error instanceof ApiError) throw error;
        const ms = Date.now() - t0;
        this.emitTrace({ kind: 'error', scope: 'api', text: `${method} ${safePath} · NetworkError (${ms}ms)`, meta: { method, path: safePath, ms } });
        throw new ApiError(tr('errNetwork'), 'NetworkError', true);
      } finally { clearTimeout(timer); }
    }
    async wxLoginStart() {
      const data = await this.callPublic('/api/v1/wx/login');
      return normalizeWxLoginData(data);
    }
    async wxLoginPoll(uuid, deviceFingerprint = '') {
      const data = await this.callPublic('/api/v1/wx/polling/query', { uuid, device_fingerprint: String(deviceFingerprint || '') });
      return data && typeof data === 'object' ? data : null;
    }
    async wxPassport(ticket, device = {}) {
      const data = await this.callPublic('/api/v1/passport', { ticket, device: device && typeof device === 'object' ? device : {} });
      const token = typeof data?.token === 'string' ? data.token.trim() : '';
      if (!token) throw new ApiError(tr('profileWxTokenErr'), 'InvalidToken', false);
      return { token };
    }
  }
