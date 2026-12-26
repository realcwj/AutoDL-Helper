  if (document.getElementById('autodl-helper-host')) return;

  const CAN_SYNC_CONSOLE_PAGE = false;
  const AUTO_OPEN_PANEL = true;
  let webState = fresh();
  let webSession = { loggedIn: false, account: '', uid: 0, subUser: false, appVersion: '0.0.0' };
  let webAdminStatus = { needsSetup: false, authenticated: false, authDisabled: false, username: '' };
  let webAuthChecked = false;
  let stateListeners = [];
  let eventSource = null;
  let stateWriteChain = Promise.resolve();
  let webAuthOverlay = null;
  let webReady = false;
  let seenEventKeys = new Set();
  let eventsBootstrapped = false;
  let pendingAuthLang = '';
  try {
    const savedLang = localStorage.getItem('adlh_web_lang');
    if (savedLang === 'zh' || savedLang === 'en') {
      pendingAuthLang = savedLang;
      setLang(savedLang);
    }
  } catch {}
  const runner = true;

  function eventKey(e) {
    if (!e || typeof e !== 'object') return '';
    return e.eventId ? `ev:${e.eventId}` : `${e.id || ''}:${e.createdAt || 0}`;
  }
  function logKey(l) {
    return `${l?.at || 0}|${l?.scope || ''}|${l?.text || ''}`;
  }
  function computeStatePatch(before, after) {
    const patch = {};
    let hasAny = false;
    if (JSON.stringify(before.settings) !== JSON.stringify(after.settings)) {
      patch.settings = after.settings;
      hasAny = true;
    }
    if ((Number(before.nextCycleAt) || 0) !== (Number(after.nextCycleAt) || 0)) {
      patch.nextCycleAt = Number(after.nextCycleAt) || 0;
      hasAny = true;
    }
    const bTasks = Array.isArray(before.tasks) ? before.tasks : [];
    const aTasks = Array.isArray(after.tasks) ? after.tasks : [];
    const bTaskMap = new Map(bTasks.map(t => [t.id, t]));
    const aTaskMap = new Map(aTasks.map(t => [t.id, t]));
    const upsertTasks = [];
    const allowClearIntentIds = [];
    for (const t of aTasks) {
      const prev = bTaskMap.get(t.id);
      if (!prev || JSON.stringify(prev) !== JSON.stringify(t)) {
        upsertTasks.push(t);
        if (prev?.intent && !t.intent) allowClearIntentIds.push(t.id);
      }
    }
    const removeTaskIds = bTasks.filter(t => !aTaskMap.has(t.id)).map(t => t.id);
    if (upsertTasks.length) { patch.upsertTasks = upsertTasks; hasAny = true; }
    if (allowClearIntentIds.length) { patch.allowClearIntentIds = allowClearIntentIds; hasAny = true; }
    if (removeTaskIds.length) { patch.removeTaskIds = removeTaskIds; hasAny = true; }

    const bEvents = Array.isArray(before.events) ? before.events : [];
    const aEvents = Array.isArray(after.events) ? after.events : [];
    const bEvMap = new Map(bEvents.map(e => [eventKey(e), e]));
    const aEvMap = new Map(aEvents.map(e => [eventKey(e), e]));
    const upsertEvents = [];
    for (const ev of aEvents) {
      const k = eventKey(ev);
      const prev = bEvMap.get(k);
      if (!prev || JSON.stringify(prev) !== JSON.stringify(ev)) upsertEvents.push(ev);
    }
    const removeEventKeys = bEvents.map(eventKey).filter(k => k && !aEvMap.has(k));
    if (upsertEvents.length) { patch.upsertEvents = upsertEvents; hasAny = true; }
    if (removeEventKeys.length) { patch.removeEventKeys = removeEventKeys; hasAny = true; }

    const bLogs = Array.isArray(before.logs) ? before.logs : [];
    const aLogs = Array.isArray(after.logs) ? after.logs : [];
    if (bLogs.length > 0 && aLogs.length === 0) {
      patch.clearLogs = true;
      hasAny = true;
    } else if (aLogs.length) {
      const bLogKeys = new Set(bLogs.map(logKey));
      const appendLogs = aLogs.filter(l => !bLogKeys.has(logKey(l)));
      if (appendLogs.length) { patch.appendLogs = appendLogs; hasAny = true; }
    }
    return hasAny ? patch : null;
  }
  async function dispatchWebEvents() {
    const events = Array.isArray(webState.events) ? webState.events : [];
    if (!eventsBootstrapped) {
      eventsBootstrapped = true;
      seenEventKeys = new Set(events.map(eventKey));
      return;
    }
    const settings = normalizeSettings(webState.settings);
    const toAckDesktop = [];
    const toAckSound = [];
    for (const ev of events) {
      const k = eventKey(ev);
      if (!k || seenEventKeys.has(k)) continue;
      seenEventKeys.add(k);
      const title = tr(ev.simulated ? 'notifyDebugTitle' : 'notifyTitle', { name: ev.taskName });
      const text = tr(ev.simulated ? 'notifyDebugBody' : 'notifyBody', { uuid: ev.instanceUuid });
      if (!ev.desktop && settings.desktop) {
        const deskRes = await notifyDesktop({ title, text, timeout: 10_000, requestPermission: false, fallbackNotice: true });
        if (deskRes?.delivered) toAckDesktop.push(k);
      }
      if (!ev.sound && settings.sound) {
        try {
          await beep();
          toAckSound.push(k);
        } catch { /* 自动播放限制不阻塞其他事件，保持未确认便于后续已解锁标签页补播。 */ }
      }
    }
    if (toAckDesktop.length || toAckSound.length) {
      const deskSet = new Set(toAckDesktop);
      const sndSet = new Set(toAckSound);
      void update(s => {
        for (const e of Array.isArray(s.events) ? s.events : []) {
          const k = eventKey(e);
          if (deskSet.has(k)) e.desktop = true;
          if (sndSet.has(k)) e.sound = true;
        }
      });
    }
  }

  function cloneVal(v) {
    return typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v));
  }
  function session() {
    return {
      token: webSession.loggedIn ? 'server-managed' : null,
      account: webSession.loggedIn ? (webSession.account || '') : '',
      subUser: Boolean(webSession.subUser),
      appVersion: webSession.appVersion || '0.0.0'
    };
  }
  const read = () => cloneVal(webState);
  function getSessionUid() { return Number(webSession.uid) || 0; }
  function emitStateListeners() {
    for (const cb of stateListeners) {
      try { cb(); } catch {}
    }
  }
  function subscribeState(cb) {
    if (typeof cb === 'function') stateListeners.push(cb);
  }
  function applyServerSnapshot(snap) {
    if (!snap || typeof snap !== 'object') return;
    if (snap.state && typeof snap.state === 'object') webState = snap.state;
    if (snap.session && typeof snap.session === 'object') webSession = { ...webSession, ...snap.session };
    emitStateListeners();
    if (webReady) void dispatchWebEvents();
  }
  async function apiJson(url, opts = {}) {
    const res = await fetch(url, {
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
      ...opts
    });
    const ct = res.headers.get('content-type') || '';
    const data = ct.includes('json') ? await res.json() : null;
    if (res.status === 401 && !url.startsWith('/api/admin/')) {
      webAdminStatus.authenticated = false;
      closeEventStream();
      if (webAuthChecked) showWebAuthGate();
      throw new Error(tr('webAuthLoggedOutHint'));
    }
    if (!res.ok) {
      throw new Error(data?.error || data?.msg || `HTTP ${res.status}`);
    }
    return data;
  }
  function fetchRemoteJson(url, timeoutMs = 12000) {
    const target = `/api/remote-json?url=${encodeURIComponent(url)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    return fetch(target, { credentials: 'same-origin', signal: controller.signal })
      .then(async res => {
        if (res.status === 401) {
          webAdminStatus.authenticated = false;
          closeEventStream();
          if (webAuthChecked) showWebAuthGate();
          throw new Error(tr('webAuthLoggedOutHint'));
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .finally(() => clearTimeout(timer));
  }
  async function fetchRemoteJsonWithFallback(urls, timeoutMs = 12000) {
    const list = (Array.isArray(urls) ? urls : [urls]).filter(Boolean);
    let lastErr = null;
    for (const url of list) {
      try { return await fetchRemoteJson(url, timeoutMs); }
      catch (err) { lastErr = err; }
    }
    throw lastErr || new Error('Network error');
  }
  setLang(resolveLang(read().settings?.language));
  let onState = () => {};
  subscribeState(() => onState());
  async function update(fn) {
    const run = async () => {
      const before = cloneVal(webState);
      const draft = cloneVal(webState);
      const result = fn(draft);
      const patch = computeStatePatch(before, draft);
      webState = draft;
      emitStateListeners();
      if (!patch || (!webAdminStatus.authDisabled && !webAdminStatus.authenticated)) return result;
      try {
        const res = await apiJson('/api/state', {
          method: 'POST',
          body: JSON.stringify({ patch })
        });
        if (res?.state) webState = res.state;
      } catch (err) {
        webState = before;
        emitStateListeners();
        if (typeof notice === 'function') notice(err.message || String(err), 'error');
      }
      return result;
    };
    const next = stateWriteChain.then(run, run);
    stateWriteChain = next.catch(() => {});
    return next;
  }
  const traceBuffer = [];
  let traceTimer = null;
  async function flushTraces() {
    clearTimeout(traceTimer);
    traceTimer = null;
    if (!traceBuffer.length) return;
    if (!webAdminStatus.authDisabled && !webAdminStatus.authenticated) return;
    const batch = traceBuffer.splice(0, traceBuffer.length);
    await update(s => {
      for (const item of batch) appendLog(s, item.at, item.text, item.kind || 'neutral', item.scope || 'api', item.meta || null);
    });
  }
  function queueTrace(entry) {
    traceBuffer.push({ at: Date.now(), ...entry });
    if (traceBuffer.length > 80) traceBuffer.splice(0, traceBuffer.length - 80);
    if (!webAdminStatus.authDisabled && !webAdminStatus.authenticated) return;
    if (!traceTimer) traceTimer = setTimeout(() => { void flushTraces(); }, 220);
  }
  async function webProxyFetcher(path, init = {}) {
    const res = await fetch('/api/autodl/proxy', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        path,
        method: init.method || 'GET',
        body: init.body ? JSON.parse(init.body) : undefined
      }),
      signal: init.signal
    });
    if (res.status === 401) {
      webAdminStatus.authenticated = false;
      closeEventStream();
      showWebAuthGate();
    }
    return res;
  }
  async function saveRuntimeSession({ user } = {}) {
    const data = await apiJson('/api/auth/session');
    if (data?.session) webSession = { ...webSession, ...data.session };
    else if (user) webSession = { ...webSession, loggedIn: true };
    emitStateListeners();
  }
  async function clearRuntimeSession() {
    try { await apiJson('/api/auth/logout', { method: 'POST', body: '{}' }); } catch {}
    webSession = { loggedIn: false, account: '', uid: 0, subUser: false, appVersion: webSession.appVersion || '0.0.0' };
    emitStateListeners();
  }
  function resolveWxQrImageUrl(qrcodeUrl) {
    return qrcodeUrl ? `/api/auth/wx/qr-image?url=${encodeURIComponent(String(qrcodeUrl))}` : '';
  }
  function runtimeClientMeta() {
    return { mode: 'web', viewport: `${window.innerWidth}x${window.innerHeight}` };
  }
  async function requestDesktopPermission() {
    if (typeof Notification !== 'function') return 'unsupported';
    if (window.isSecureContext === false) return 'insecure';
    if (Notification.permission === 'granted' || Notification.permission === 'denied') {
      return Notification.permission;
    }
    try {
      const res = await new Promise(resolve => {
        let settled = false;
        const done = val => { if (!settled) { settled = true; resolve(val); } };
        const p = Notification.requestPermission(done);
        if (p && typeof p.then === 'function') p.then(done, () => done(Notification.permission || 'default'));
      });
      return res || Notification.permission || 'default';
    } catch {
      return Notification.permission || 'default';
    }
  }
  async function notifyDesktop({ title, text, timeout = 8000, requestPermission = false, fallbackNotice = true } = {}) {
    if (typeof Notification !== 'function') {
      if (fallbackNotice && typeof notice === 'function') notice(text || title || '', 'info');
      return { delivered: false, permission: 'unsupported', reason: 'unsupported' };
    }
    if (window.isSecureContext === false) {
      if (fallbackNotice && typeof notice === 'function') notice(text || title || '', 'info');
      return { delivered: false, permission: 'insecure', reason: 'insecure' };
    }
    let perm = Notification.permission;
    if (requestPermission && perm === 'default') {
      perm = await requestDesktopPermission();
    }
    if (perm === 'granted') {
      try {
        const n = new Notification(title || tr('appName'), { body: text || '' });
        if (timeout > 0) setTimeout(() => { try { n.close(); } catch {} }, timeout);
        return { delivered: true, permission: 'granted', reason: 'granted' };
      } catch {
        if (fallbackNotice && typeof notice === 'function') notice(text || title || '', 'info');
        return { delivered: false, permission: 'granted', reason: 'error' };
      }
    }
    if (fallbackNotice && typeof notice === 'function') notice(text || title || '', 'info');
    return { delivered: false, permission: perm, reason: perm };
  }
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
  const api = new Api(session, webProxyFetcher, queueTrace);
  function loop() { /* Web 端由服务端 EngineHost 24/7 执行轮询，前端仅通过 SSE 同步。 */ }
  function closeEventStream() {
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
  }
  function openEventStream() {
    closeEventStream();
    try {
      const es = new EventSource('/api/events');
      eventSource = es;
      es.onmessage = ev => {
        try {
          const msg = JSON.parse(String(ev.data || '{}'));
          if (msg.type === 'snapshot') applyServerSnapshot(msg);
        } catch {}
      };
      es.onerror = () => {
        void fetch('/api/admin/status', { credentials: 'same-origin' })
          .then(r => r.json())
          .then(st => {
            if (st && !st.authDisabled && !st.authenticated) {
              webAdminStatus = { ...webAdminStatus, ...st };
              closeEventStream();
              showWebAuthGate();
            }
          })
          .catch(() => {});
      };
    } catch {}
  }
  function hideWebAuthGate() {
    if (webAuthOverlay) {
      webAuthOverlay.remove();
      webAuthOverlay = null;
    }
  }
  function showWebAuthGate() {
    const isSetup = Boolean(webAdminStatus.needsSetup);
    if (webAuthOverlay && webAuthOverlay.dataset.mode === (isSetup ? 'setup' : 'login')) return;
    hideWebAuthGate();
    const errEl = el('p', { class: 'web-auth-err', hidden: true });
    let lastErrKey = '';
    let lastErrVars = null;
    let authLangDirty = false;
    const userInp = el('input', { type: 'text', autocomplete: 'username', value: isSetup ? 'admin' : '', placeholder: 'admin', required: true });
    const pwdInp = el('input', { type: 'password', autocomplete: isSetup ? 'new-password' : 'current-password', required: true });
    const confirmInp = isSetup ? el('input', { type: 'password', autocomplete: 'new-password', required: true }) : null;
    const submitBtn = el('button', { type: 'submit', class: 'primary' });
    const eyebrow = isSetup ? el('span', { class: 'web-auth-eyebrow' }) : null;
    const titleEl = el('strong');
    const descEl = el('span');
    const userLblText = el('span');
    const pwdLblText = el('span');
    const confirmLblText = confirmInp ? el('span') : null;
    const langZhBtn = el('button', { type: 'button', 'aria-label': '切换为简体中文' }, '中');
    const langEnBtn = el('button', { type: 'button', 'aria-label': 'Switch to English' }, 'EN');
    const langBar = el('div', { class: 'web-auth-lang', role: 'group', 'aria-label': 'Language' }, langZhBtn, langEnBtn);

    function syncAuthTexts() {
      const langNow = resolveLang(pendingAuthLang || read().settings?.language);
      setLang(langNow);
      langZhBtn.classList.toggle('selected', langNow === 'zh');
      langEnBtn.classList.toggle('selected', langNow === 'en');
      if (eyebrow) eyebrow.textContent = tr('webAuthSetupEyebrow');
      titleEl.textContent = tr(isSetup ? 'webAuthSetupTitle' : 'webAuthLoginTitle');
      descEl.textContent = tr(isSetup ? 'webAuthSetupDesc' : 'webAuthLoginDesc');
      userLblText.textContent = tr('webAuthUsername');
      pwdLblText.textContent = tr('webAuthPassword');
      pwdInp.placeholder = isSetup ? tr('webAuthPasswordPh') : '';
      if (confirmLblText) confirmLblText.textContent = tr('webAuthPasswordConfirm');
      if (confirmInp) confirmInp.placeholder = tr('webAuthPasswordConfirmPh');
      submitBtn.textContent = tr(isSetup ? 'webAuthSetupBtn' : 'webAuthLoginBtn');
      if (lastErrKey && !errEl.hidden) errEl.textContent = tr(lastErrKey, lastErrVars || {});
    }
    const pickAuthLang = next => {
      pendingAuthLang = next;
      authLangDirty = true;
      try { localStorage.setItem('adlh_web_lang', next); } catch {}
      syncAuthTexts();
    };
    langZhBtn.addEventListener('click', () => pickAuthLang('zh'));
    langEnBtn.addEventListener('click', () => pickAuthLang('en'));

    const form = el('form', { class: 'web-auth-form' },
      el('label', {}, userLblText, userInp),
      el('label', {}, pwdLblText, pwdInp),
      ...(confirmInp ? [el('label', {}, confirmLblText, confirmInp)] : []),
      errEl,
      submitBtn);
    form.addEventListener('submit', async e => {
      e.preventDefault();
      errEl.hidden = true;
      lastErrKey = '';
      lastErrVars = null;
      const username = userInp.value.trim();
      const password = pwdInp.value;
      if (!username || !password || (isSetup && password.length < 6)) {
        lastErrKey = 'webAuthRequired';
        errEl.textContent = tr('webAuthRequired');
        errEl.hidden = false;
        return;
      }
      if (isSetup && password !== confirmInp.value) {
        lastErrKey = 'webAuthMismatch';
        errEl.textContent = tr('webAuthMismatch');
        errEl.hidden = false;
        return;
      }
      submitBtn.disabled = true;
      try {
        await apiJson(isSetup ? '/api/admin/setup' : '/api/admin/login', {
          method: 'POST',
          body: JSON.stringify({ username, password })
        });
        webAdminStatus.needsSetup = false;
        webAdminStatus.authenticated = true;
        webAdminStatus.username = username;
        hideWebAuthGate();
        await hydrateWebWorkspace({ applyAuthLang: authLangDirty });
      } catch (err) {
        lastErrKey = 'webAuthFailed';
        lastErrVars = { msg: err.message || String(err) };
        errEl.textContent = tr('webAuthFailed', lastErrVars);
        errEl.hidden = false;
      } finally {
        submitBtn.disabled = false;
      }
    });
    const iconBadge = el('div', { class: 'web-auth-icon', 'aria-hidden': 'true' }, biIcon(isSetup ? 'patchCheck' : 'personCircle', 22));
    const card = el('div', { class: 'web-auth-card' },
      langBar,
      el('div', { class: 'web-auth-head' },
        iconBadge,
        eyebrow,
        titleEl,
        descEl),
      form);
    syncAuthTexts();
    webAuthOverlay = el('div', { class: 'web-auth-screen', 'data-mode': isSetup ? 'setup' : 'login' }, card);
    root.append(webAuthOverlay);
    setTimeout(() => (isSetup ? pwdInp : userInp).focus(), 30);
  }
  async function hydrateWebWorkspace({ applyAuthLang = false } = {}) {
    const snap = await apiJson('/api/state');
    applyServerSnapshot(snap);
    if (applyAuthLang && pendingAuthLang && (read().settings?.language === 'auto' || read().settings?.language !== pendingAuthLang)) {
      const chosen = pendingAuthLang;
      await update(s => {
        s.settings = normalizeSettings({ ...(s.settings || {}), language: chosen });
      });
    }
    openEventStream();
    void flushTraces();
    if (!webReady) {
      eventsBootstrapped = true;
      seenEventKeys = new Set((Array.isArray(webState.events) ? webState.events : []).map(eventKey));
      webReady = true;
      applyTheme(read().settings?.theme);
      applyLanguage();
      show('profile');
      if (AUTO_OPEN_PANEL) setPanelOpen(true);
      if (session().token) autoLoad('regions', loadRegions, 0);
      setTimeout(() => { void runUpdateCheck({ silent: true }); }, 1200);
    } else {
      applyTheme(read().settings?.theme);
      applyLanguage();
      if (activeTab === 'mcp') onMcpTabEnter();
    }
  }
  async function lockWebAdmin() {
    if (webAdminStatus.authDisabled) {
      if (typeof notice === 'function') notice(tr('webAuthDisabledWarn'), 'warn');
      return;
    }
    try { await apiJson('/api/admin/logout', { method: 'POST', body: '{}' }); } catch {}
    webAdminStatus.authenticated = false;
    closeEventStream();
    showWebAuthGate();
  }
  async function initWebAuth() {
    try {
      const status = await fetch('/api/admin/status', { credentials: 'same-origin' }).then(r => r.json());
      webAdminStatus = { ...webAdminStatus, ...status };
      webAuthChecked = true;
      if (webAdminStatus.authDisabled || webAdminStatus.authenticated) {
        await hydrateWebWorkspace();
      } else {
        showWebAuthGate();
      }
    } catch {
      webAuthChecked = true;
      showWebAuthGate();
    }
  }
