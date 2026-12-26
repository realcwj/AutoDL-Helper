import fs from 'node:fs';
import path from 'node:path';
import { createAutoDlSessionManager } from './autodl-session.js';

const ALLOWED_REMOTE_HOSTS = new Set([
  'github.com',
  'raw.githubusercontent.com',
  'cdn.jsdelivr.net',
  'release-assets.githubusercontent.com',
  'objects.githubusercontent.com'
]);

export function isAllowedRemoteUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || ''));
    return parsed.protocol === 'https:' && ALLOWED_REMOTE_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}

export function createEngineHost({ storage, core, repoRoot }) {
  let state = storage.loadState();
  let stateChain = Promise.resolve();
  let loopTimer = null;
  let running = false;
  let stopped = false;
  const sseClients = new Set();
  const stateListeners = new Set();

  function addStateListener(fn) {
    if (typeof fn !== 'function') return () => {};
    stateListeners.add(fn);
    return () => stateListeners.delete(fn);
  }
  function notifyStateListeners() {
    for (const fn of stateListeners) {
      try { fn(state); } catch {}
    }
  }

  function cloneVal(v) {
    return typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v));
  }

  function broadcastSnapshot() {
    if (!sseClients.size) return;
    const payload = JSON.stringify({
      type: 'snapshot',
      state,
      session: sessionMgr.getClientSession()
    });
    const frame = `data: ${payload}\n\n`;
    for (const res of sseClients) {
      try { res.write(frame); }
      catch { sseClients.delete(res); }
    }
  }

  function addSseClient(res) {
    sseClients.add(res);
    res.on('close', () => sseClients.delete(res));
  }

  function read() {
    return cloneVal(state);
  }

  function normalizeIncomingState(next) {
    const base = core.fresh();
    if (!next || typeof next !== 'object') return cloneVal(state);
    const settings = core.normalizeSettings(next.settings);
    const maxLogs = core.LOG_MAX_ENTRIES || 500;
    return {
      ...base,
      tasks: Array.isArray(next.tasks) ? next.tasks : [],
      events: Array.isArray(next.events) ? next.events : [],
      logs: Array.isArray(next.logs) ? next.logs.slice(0, maxLogs) : [],
      settings,
      nextCycleAt: Number(next.nextCycleAt) || 0
    };
  }

  function update(fn) {
    const run = async () => {
      const draft = cloneVal(state);
      const result = fn(draft);
      if (Array.isArray(draft.logs) && draft.logs.length > (core.LOG_MAX_ENTRIES || 500)) {
        draft.logs = draft.logs.slice(0, core.LOG_MAX_ENTRIES || 500);
      }
      state = draft;
      storage.saveState(state);
      broadcastSnapshot();
      notifyStateListeners();
      return result;
    };
    const next = stateChain.then(run, run);
    stateChain = next.catch(() => {});
    return next;
  }

  function eventKey(e) {
    if (!e || typeof e !== 'object') return '';
    return e.eventId ? `ev:${e.eventId}` : `${e.id || ''}:${e.createdAt || 0}`;
  }

  function applyStatePatch(patch) {
    if (!patch || typeof patch !== 'object') return Promise.resolve();
    return update(draft => {
      if (patch.settings && typeof patch.settings === 'object') {
        draft.settings = core.normalizeSettings(patch.settings);
        core.setLang(core.resolveLang(draft.settings.language, { language: 'zh-CN' }));
      }
      if (typeof patch.nextCycleAt === 'number' && Number.isFinite(patch.nextCycleAt)) {
        draft.nextCycleAt = patch.nextCycleAt;
      }
      const allowClear = new Set(Array.isArray(patch.allowClearIntentIds) ? patch.allowClearIntentIds : []);
      if (Array.isArray(patch.removeTaskIds) && patch.removeTaskIds.length) {
        const rm = new Set(patch.removeTaskIds);
        draft.tasks = draft.tasks.filter(t => !(rm.has(t.id) && !t.intent));
      }
      if (Array.isArray(patch.upsertTasks) && patch.upsertTasks.length) {
        for (const incoming of patch.upsertTasks) {
          if (!incoming || !incoming.id) continue;
          const idx = draft.tasks.findIndex(t => t.id === incoming.id);
          if (idx === -1) {
            draft.tasks.unshift(incoming);
          } else {
            const cur = draft.tasks[idx];
            if (cur.intent && !allowClear.has(cur.id)) {
              // 保护服务端刚写入的创建/克隆核对意图，不被滞后的前端补丁覆盖。
              draft.tasks[idx] = {
                ...incoming,
                intent: cur.intent,
                instanceUuid: cur.instanceUuid || incoming.instanceUuid,
                status: cur.status,
                message: cur.message
              };
            } else {
              draft.tasks[idx] = incoming;
            }
          }
        }
      }
      if (Array.isArray(patch.removeEventKeys) && patch.removeEventKeys.length) {
        const rmEv = new Set(patch.removeEventKeys);
        draft.events = draft.events.filter(e => !rmEv.has(eventKey(e)));
      }
      if (Array.isArray(patch.upsertEvents) && patch.upsertEvents.length) {
        for (const ev of patch.upsertEvents) {
          const k = eventKey(ev);
          if (!k) continue;
          const idx = draft.events.findIndex(x => eventKey(x) === k);
          if (idx === -1) draft.events.push(ev);
          else draft.events[idx] = {
            ...draft.events[idx],
            ...ev,
            desktop: Boolean(draft.events[idx].desktop || ev.desktop),
            sound: Boolean(draft.events[idx].sound || ev.sound)
          };
        }
      }
      if (patch.clearLogs) {
        draft.logs = [];
      }
      if (Array.isArray(patch.appendLogs) && patch.appendLogs.length) {
        const existingKeys = new Set(draft.logs.map(l => `${l.at}|${l.scope || ''}|${l.text}`));
        for (let i = patch.appendLogs.length - 1; i >= 0; i--) {
          const entry = patch.appendLogs[i];
          if (!entry || typeof entry !== 'object') continue;
          const key = `${entry.at}|${entry.scope || ''}|${entry.text}`;
          if (existingKeys.has(key)) continue;
          existingKeys.add(key);
          draft.logs.unshift(entry);
        }
      }
    });
  }

  function replaceState(incoming) {
    // 兼容旧式全量提交：保留服务端已有 task.intent，防止并发覆盖丢失核对意图。
    return update(draft => {
      const clean = normalizeIncomingState(incoming);
      const curById = new Map(draft.tasks.map(t => [t.id, t]));
      for (const cur of draft.tasks) {
        if (cur.intent && !clean.tasks.some(t => t.id === cur.id)) {
          clean.tasks.push(cur);
        }
      }
      clean.tasks = clean.tasks.map(t => {
        const cur = curById.get(t.id);
        if (cur?.intent && !t.intent) return { ...t, intent: cur.intent, instanceUuid: cur.instanceUuid || t.instanceUuid };
        return t;
      });
      draft.tasks = clean.tasks;
      draft.events = clean.events;
      draft.logs = clean.logs;
      draft.settings = clean.settings;
      draft.nextCycleAt = clean.nextCycleAt;
      core.setLang(core.resolveLang(draft.settings.language, { language: 'zh-CN' }));
    });
  }

  function logEvent(text, kind = 'neutral', scope = 'sys', meta = null) {
    return update(s => {
      core.appendLog(s, Date.now(), text, kind, scope, meta);
    });
  }

  const traceBuffer = [];
  let traceTimer = null;
  function flushTraces() {
    clearTimeout(traceTimer);
    traceTimer = null;
    if (!traceBuffer.length) return Promise.resolve();
    const batch = traceBuffer.splice(0, traceBuffer.length);
    return update(s => {
      for (const item of batch) {
        core.appendLog(s, item.at, item.text, item.kind || 'neutral', item.scope || 'api', item.meta || null);
      }
    });
  }
  function queueTrace(entry) {
    traceBuffer.push({ at: Date.now(), ...entry });
    if (traceBuffer.length > 80) traceBuffer.splice(0, traceBuffer.length - 80);
    if (!traceTimer) traceTimer = setTimeout(() => { void flushTraces(); }, 250);
  }

  const sessionMgr = createAutoDlSessionManager({
    storage,
    core,
    onTrace: queueTrace,
    onSessionChange: () => broadcastSnapshot()
  });

  const engine = new core.Engine({
    api: sessionMgr.api,
    read,
    update
  });

  async function cycle() {
    if (stopped || running) return;
    running = true;
    try {
      const settings = core.normalizeSettings(state.settings);
      const activeCount = (state.tasks || []).filter(t => ['active', 'starting'].includes(t?.status) || (t?.intent && t?.status !== 'success')).length;
      if (activeCount > 0) {
        queueTrace({ kind: 'neutral', scope: 'engine', text: core.tr('logCycleSummary', { count: activeCount }), meta: { activeCount, loggedIn: Boolean(sessionMgr.getSession().token) } });
      }
      await engine.tick();
      await flushTraces();
      await update(s => {
        s.nextCycleAt = Date.now() + settings.intervalSeconds * 1000;
      });
    } catch (err) {
      queueTrace({ kind: 'error', scope: 'engine', text: err?.message || String(err), meta: { scope: 'engine-host' } });
      await flushTraces();
    } finally {
      running = false;
      if (!stopped) {
        const sec = Math.max(core.MIN_INTERVAL_SECONDS || 5, core.normalizeSettings(state.settings).intervalSeconds);
        loopTimer = setTimeout(() => { void cycle(); }, sec * 1000);
      }
    }
  }

  function start() {
    stopped = false;
    core.setLang(core.resolveLang(state.settings?.language, { language: 'zh-CN' }));
    if (!loopTimer) loopTimer = setTimeout(() => { void cycle(); }, 1500);
  }

  function nudgeCycle() {
    if (stopped || running) return;
    clearTimeout(loopTimer);
    loopTimer = setTimeout(() => { void cycle(); }, 50);
  }

  async function stop() {
    stopped = true;
    clearTimeout(loopTimer);
    loopTimer = null;
    clearTimeout(traceTimer);
    traceTimer = null;
    await flushTraces();
    for (const res of sseClients) {
      try { res.end(); } catch {}
    }
    sseClients.clear();
  }

  async function fetchRemoteJson(rawUrl, timeoutMs = 12_000) {
    if (!isAllowedRemoteUrl(rawUrl)) throw new Error('Remote URL host not allowed');
    const sep = rawUrl.includes('?') ? '&' : '?';
    const res = await globalThis.fetch(`${rawUrl}${sep}t=${Date.now()}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function loadRankingManifest() {
    // 实测 raw.githubusercontent.com 偶发 503，服务端优先 jsDelivr，其次 Raw，再回退 /data 缓存与镜像内置副本
    const urls = [core.RANKING_JSON_FALLBACK_URL, core.RANKING_JSON_URL].filter(Boolean);
    for (const u of urls) {
      try {
        const raw = await fetchRemoteJson(u, 10_000);
        const norm = core.normalizeRankingManifest(raw);
        if (norm.items.length) {
          storage.saveRankingCache(raw);
          return norm;
        }
      } catch {}
    }
    const cached = storage.loadRankingCache();
    if (cached?.data) {
      const norm = core.normalizeRankingManifest(cached.data);
      if (norm.items.length) return norm;
    }
    const localPath = path.join(repoRoot, 'data/gpu-ranking.json');
    if (fs.existsSync(localPath)) {
      const raw = JSON.parse(fs.readFileSync(localPath, 'utf8'));
      return core.normalizeRankingManifest(raw);
    }
    return core.normalizeRankingManifest({ items: [] });
  }

  async function getRanking({ onlyInStock = false, query = '', vram = 'all', region = 'all', tag = 'all', priceMode = '' } = {}) {
    const manifest = await loadRankingManifest();
    const sess = sessionMgr.getSession();
    let hasMarket = false;
    let regions = [], machines = [], machineTags = [], member = null;
    if (sess.token && sess.account) {
      try {
        const [regionRows, tagRows, memberData] = await Promise.all([
          sessionMgr.api.regions(sess.account),
          sessionMgr.api.machineTags(sess.account).catch(() => []),
          sessionMgr.api.memberDetail(sess.account).catch(() => null)
        ]);
        regions = Array.isArray(regionRows) ? regionRows : [];
        machineTags = Array.isArray(tagRows) ? tagRows : [];
        member = memberData;
        const signs = [...new Set(regions.filter(r => r?.visible === 'all' && r?.used_for === 'all' && r?.region_sign).map(r => r.region_sign))];
        if (signs.length) {
          machines = await sessionMgr.api.marketMachines(signs, sess.account);
          hasMarket = true;
        }
      } catch (err) {
        queueTrace({ kind: 'warn', scope: 'api', text: `ranking market fetch skipped: ${err?.message || err}` });
      }
    }
    const agg = core.aggregateMarketRanking({ manifest, regions, gpuSummaries: [], machines, machineTags, hasMarket });
    const mode = priceMode === 'member' || priceMode === 'normal'
      ? priceMode
      : core.defaultPriceModeFromProfile(Boolean(sess.token && sess.account), member);
    const items = core.filterRankingEntries(agg.items, { query, onlyInStock, vram, region, tag, priceMode: mode });
    return { updatedAt: manifest.updatedAt || '', hasMarket, priceMode: mode, totalListed: items.length, summary: agg.summary, items };
  }

  return {
    sessionMgr,
    engine,
    read,
    update,
    replaceState,
    applyStatePatch,
    logEvent,
    addSseClient,
    addStateListener,
    broadcastSnapshot,
    start,
    nudgeCycle,
    stop,
    fetchRemoteJson,
    loadRankingManifest,
    getRanking,
    getStateSnapshot: () => ({ state: read(), session: sessionMgr.getClientSession() })
  };
}
