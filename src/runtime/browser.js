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
  function fetchRemoteJson(url, timeoutMs = 12000) {
    const sep = url.includes('?') ? '&' : '?';
    const target = `${url}${sep}t=${Date.now()}`;
    if (typeof GM_xmlhttpRequest === 'function') {
      return new Promise((resolve, reject) => {
        GM_xmlhttpRequest({
          method: 'GET',
          url: target,
          timeout: timeoutMs,
          headers: { Accept: 'application/json' },
          onload: res => {
            if (res.status < 200 || res.status >= 300) {
              reject(new Error(`HTTP ${res.status}`));
              return;
            }
            try { resolve(JSON.parse(res.responseText)); }
            catch { reject(new Error('Invalid JSON')); }
          },
          onerror: () => reject(new Error('Network error')),
          ontimeout: () => reject(new Error('Timeout')),
          onabort: () => reject(new Error('Aborted'))
        });
      });
    }
    return fetch(target, { headers: { Accept: 'application/json' } }).then(res => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    });
  }
  async function fetchRemoteJsonWithFallback(urls, timeoutMs = 12000) {
    const list = (Array.isArray(urls) ? urls : [urls]).filter(Boolean);
    let lastErr = null;
    for (const url of list) {
      try {
        return await fetchRemoteJson(url, timeoutMs);
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('Network error');
  }
  setLang(resolveLang(read().settings?.language));
  let onState = () => {};
  async function update(fn) {
    return navigator.locks.request(`${KEY}-state`, async () => {
      const s = read(), result = fn(s); GM_setValue(KEY, s); onState(); return result;
    });
  }
  const traceBuffer = [];
  let traceTimer = null;
  async function flushTraces() {
    clearTimeout(traceTimer);
    traceTimer = null;
    if (!traceBuffer.length) return;
    const batch = traceBuffer.splice(0, traceBuffer.length);
    await update(s => {
      for (const item of batch) appendLog(s, item.at, item.text, item.kind || 'neutral', item.scope || 'api', item.meta || null);
    });
  }
  function queueTrace(entry) {
    traceBuffer.push({ at: Date.now(), ...entry });
    if (traceBuffer.length > 80) traceBuffer.splice(0, traceBuffer.length - 80);
    if (!traceTimer) traceTimer = setTimeout(() => { void flushTraces(); }, 180);
  }
  const CAN_SYNC_CONSOLE_PAGE = true;
  const AUTO_OPEN_PANEL = false;
  function saveRuntimeSession({ token, user } = {}) {
    if (token) localStorage.setItem('token', token);
    if (user && typeof user === 'object') {
      localStorage.setItem('user', JSON.stringify(formatStoredUser(user)));
    }
  }
  function clearRuntimeSession() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  }
  function getSessionUid() {
    try { return JSON.parse(localStorage.getItem('user') || '{}').id || 0; } catch { return 0; }
  }
  function notifyDesktop({ title, text, timeout = 8000 } = {}) {
    GM_notification({ title, text, timeout });
    return { delivered: true, permission: 'granted', reason: 'gm' };
  }
  async function requestDesktopPermission() { return 'granted'; }
  function resolveWxQrImageUrl(qrcodeUrl) {
    return String(qrcodeUrl || '');
  }
  function subscribeState(cb) {
    GM_addValueChangeListener(KEY, () => cb());
  }
  function runtimeClientMeta() {
    return { urlPath: location.pathname, viewport: `${window.innerWidth}x${window.innerHeight}` };
  }
  const api = new Api(session, undefined, queueTrace), engine = new Engine({ api, read, update });
  let audio;
  async function enableSound() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) throw new Error(tr('errUnlockAudio'));
    audio ||= new Ctx();
    await audio.resume();
  }
  async function beep() {
    await enableSound();
    if (audio.state !== 'running') throw new Error(tr('errUnlockAudio'));
    for (const offset of [0, 0.25, 0.5]) {
      const o = audio.createOscillator(), gain = audio.createGain();
      o.type = 'sine'; o.frequency.value = 880; gain.gain.value = 0.08;
      o.connect(gain); gain.connect(audio.destination); o.start(audio.currentTime + offset); o.stop(audio.currentTime + offset + 0.15);
    }
  }
  async function dispatchEvents() {
    const matchEvent = (list, target) => target.eventId
      ? list.find(e => e.eventId === target.eventId)
      : list.find(e => e.id === target.id && e.createdAt === target.createdAt);
    const snapshot = read();
    for (const event of Array.isArray(snapshot.events) ? snapshot.events : []) {
      const settings = normalizeSettings(read().settings);
      const title = tr(event.simulated ? 'notifyDebugTitle' : 'notifyTitle', { name: event.taskName });
      const text = tr(event.simulated ? 'notifyDebugBody' : 'notifyBody', { uuid: event.instanceUuid });
      if (!event.desktop && settings.desktop) {
        try {
          GM_notification({ title, text, timeout: 10000 });
          await update(s => { const e = matchEvent(s.events, event); if (e) e.desktop = true; });
        } catch { /* 通知权限异常不影响声音和其他任务。 */ }
      }
      if (!event.sound && settings.sound) {
        try { await beep(); await update(s => { const e = matchEvent(s.events, event); if (e) e.sound = true; }); }
        catch { /* 浏览器的自动播放限制不会影响抢卡；面板提醒用户解锁声音。 */ }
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
        if ((read().nextCycleAt || 0) > Date.now() + 250) return;
        await update(s => { s.nextCycleAt = Date.now() + normalizeSettings(s.settings).intervalSeconds * 1000; });
        const activeCount = read().tasks.filter(monitored).length;
        if (activeCount > 0) queueTrace({ kind: 'neutral', scope: 'engine', text: tr('logCycleSummary', { count: activeCount }), meta: { activeCount, loggedIn: !!session().token, jsHeap: readMemoryInfo() } });
        await engine.tick(); await dispatchEvents();
        await flushTraces();
        await update(s => { s.nextCycleAt = Date.now() + normalizeSettings(s.settings).intervalSeconds * 1000; });
      });
    } catch (error) {
      queueTrace({ kind: 'error', scope: 'engine', text: error.message || String(error), meta: { error } });
      await flushTraces();
      notice(error.message, 'error');
    }
    finally { busy = false; loopTimer = setTimeout(loop, Math.max(MIN_INTERVAL_SECONDS, Number(read().settings?.intervalSeconds) || DEFAULT_SETTINGS.intervalSeconds) * 1000); }
  }
