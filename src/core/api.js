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
    async call(path, body, account) {
      const session = this.session();
      if (!session.token || !session.account) throw new ApiError(tr('errNeedLogin'), 'AuthorizeFailed');
      if (account && account !== session.account) throw new ApiError(tr('errAccountChanged'), 'AccountChanged');
      if (session.subUser) path = path.replace('/api/v1/', '/api/v1/sub_user/');
      const method = body === undefined ? 'GET' : 'POST';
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
      if (!(gpuHourlyMilli >= 0)) throw new ApiError(tr('errInvalidPrice'), 'InvalidPrice');
      return { gpuHourlyMilli, diskDailyMilli: data.data_disk_info?.data_disk_deal_daily_price || 0 };
    }
    create(task, m) { return this.call('/api/v1/order/instance/create/payg', createPayload(task, m), task.account); }
    clone(task, m) { return this.call('/api/v1/order/instance/clone/payg', clonePayload(task, m), task.account); }
    snapshot(uuid, account) { return this.call(`/api/v1/instance/snapshot?instance_uuid=${encodeURIComponent(uuid)}`, undefined, account); }
    regions(account) { return this.call('/api/v1/region/list', undefined, account); }
    userDetail(account) { return this.call('/api/v1/user/detail', undefined, account); }
    memberDetail(account) { return this.call('/api/v1/user/member/detail', undefined, account); }
    wallet(account) { return this.call('/api/v1/wallet', undefined, account); }
    retryClone(uuid, account) { return this.call('/api/v1/instance/clone/retry', { instance_uuid: uuid }, account); }
    init(uuid, account) { return this.call('/api/v1/instance/init', { instance_uuid: uuid }, account); }
  }
