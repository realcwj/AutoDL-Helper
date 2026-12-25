  function normalizeSettings(raw = {}) {
    const interval = Number(raw?.intervalSeconds);
    const intervalSeconds = Number.isInteger(interval) && interval >= MIN_INTERVAL_SECONDS ? interval : DEFAULT_SETTINGS.intervalSeconds;
    const language = ['auto', 'zh', 'en'].includes(raw?.language) ? raw.language : DEFAULT_SETTINGS.language;
    return {
      intervalSeconds,
      sound: Boolean(raw?.sound),
      desktop: raw?.desktop !== undefined ? Boolean(raw.desktop) : DEFAULT_SETTINGS.desktop,
      language,
      debugMode: Boolean(raw?.debugMode),
      debugMockStock: Boolean(raw?.debugMockStock)
    };
  }
  function buildExportData(state, nowIso = new Date().toISOString()) {
    return {
      format: 'autodl-helper-config',
      version: 1,
      exportedAt: nowIso,
      settings: normalizeSettings(state?.settings),
      tasks: clone(Array.isArray(state?.tasks) ? state.tasks : [])
    };
  }
  function applyImportedConfig(state, payload, now = Date.now()) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error(tr('errImportSchema'));
    const hasSettings = payload.settings !== undefined;
    const hasTasks = payload.tasks !== undefined;
    if (!hasSettings && !hasTasks) throw new Error(tr('errImportSchema'));
    if (payload.format !== undefined && payload.format !== 'autodl-helper-config') throw new Error(tr('errImportSchema'));
    let nextSettings = normalizeSettings(state.settings);
    if (hasSettings) {
      if (!payload.settings || typeof payload.settings !== 'object' || Array.isArray(payload.settings)) throw new Error(tr('errImportSchema'));
      if (payload.settings.intervalSeconds !== undefined) {
        const n = Number(payload.settings.intervalSeconds);
        if (!Number.isInteger(n) || n < MIN_INTERVAL_SECONDS) throw new Error(tr('errInvalidInterval', { min: MIN_INTERVAL_SECONDS }));
      }
      nextSettings = normalizeSettings({ ...state.settings, ...payload.settings });
    }
    const incomingTasks = [];
    if (hasTasks) {
      if (!Array.isArray(payload.tasks)) throw new Error(tr('errImportSchema'));
      for (const t of payload.tasks) {
        const validTask = t && typeof t === 'object' &&
          typeof t.id === 'string' && t.id.trim() &&
          typeof t.name === 'string' && t.name.trim() &&
          typeof t.account === 'string' &&
          ['existing', 'new', 'clone'].includes(t.kind) &&
          ['idle', 'active', 'success', 'cancelled'].includes(t.status);
        if (!validTask) throw new Error(tr('errImportTask', { name: String(t?.name || t?.id || '?') }));
        if (t.kind === 'new') validateNew(t.config);
        incomingTasks.push(clone(t));
      }
    }
    state.settings = nextSettings;
    let added = 0, updated = 0, kept = 0;
    for (const task of incomingTasks) {
      const idx = state.tasks.findIndex(x => x.id === task.id);
      if (idx < 0) { state.tasks.push(task); added++; }
      else if (state.tasks[idx].intent) { kept++; }
      else { state.tasks[idx] = task; updated++; }
    }
    appendLog(state, now, tr('logConfigImported', { added, updated }), 'ok', 'sys', { added, updated, kept });
    return { added, updated, kept };
  }
  function resetConfigState(state) {
    const keptTasks = Array.isArray(state?.tasks) ? state.tasks.filter(t => t && t.intent) : [];
    state.version = 1;
    state.nextCycleAt = 0;
    state.settings = { ...DEFAULT_SETTINGS };
    state.tasks = keptTasks;
    state.events = [];
    state.logs = [];
    return { kept: keptTasks.length };
  }
