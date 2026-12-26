  function normalizeSettings(raw = {}) {
    const interval = Number(raw?.intervalSeconds);
    const intervalSeconds = Number.isInteger(interval) && interval >= MIN_INTERVAL_SECONDS ? interval : DEFAULT_SETTINGS.intervalSeconds;
    const language = ['auto', 'zh', 'en'].includes(raw?.language) ? raw.language : DEFAULT_SETTINGS.language;
    const theme = ['auto', 'light', 'dark'].includes(raw?.theme) ? raw.theme : DEFAULT_SETTINGS.theme;
    return {
      intervalSeconds,
      sound: Boolean(raw?.sound),
      desktop: raw?.desktop !== undefined ? Boolean(raw.desktop) : DEFAULT_SETTINGS.desktop,
      language,
      theme,
      debugMode: Boolean(raw?.debugMode),
      debugMockStock: Boolean(raw?.debugMockStock),
      debugMockInstances: Boolean(raw?.debugMockInstances)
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
        if (t.kind === 'existing' && (typeof t.instanceUuid !== 'string' || !t.instanceUuid.trim())) {
          throw new Error(tr('errImportTask', { name: String(t?.name || t?.id || '?') }));
        }
        if (t.kind === 'clone') {
          if (typeof t.sourceUuid !== 'string' || !t.sourceUuid.trim()) {
            throw new Error(tr('errImportTask', { name: String(t?.name || t?.id || '?') }));
          }
          if (t.targetFilters) validateNew({ ...t.targetFilters, regions: [{ name: 'src', signs: ['src'] }], image: { uuid: 'source-instance' } });
        }
        if (t.targetRuns !== undefined && (!Number.isInteger(Number(t.targetRuns)) || Number(t.targetRuns) < 1 || Number(t.targetRuns) > 99)) {
          throw new Error(tr('errImportTask', { name: String(t?.name || t?.id || '?') }));
        }
        if (t.completedRuns !== undefined && (!Number.isInteger(Number(t.completedRuns)) || Number(t.completedRuns) < 0)) {
          throw new Error(tr('errImportTask', { name: String(t?.name || t?.id || '?') }));
        }
        incomingTasks.push(clone(t));
      }
    }
    state.settings = nextSettings;
    let added = 0, updated = 0, kept = 0;
    for (const task of incomingTasks) {
      const idx = state.tasks.findIndex(x => x.id === task.id);
      if (idx < 0) { state.tasks.push(task); added++; }
      else if (active(state.tasks[idx]) || state.tasks[idx].intent) { kept++; }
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
  function compareAlphaVersion(remoteVer, currentVer) {
    const parse = v => {
      const m = String(v || '').trim().match(/^(\d+)\.(\d+)\.(\d+)-alpha\.(\d+)$/i);
      return m ? { base: `${m[1]}.${m[2]}.${m[3]}`, seq: Number(m[4]) } : null;
    };
    const r = parse(remoteVer), c = parse(currentVer);
    if (!r || !c) return null;
    const baseCmp = compareVersion(r.base, c.base);
    if (baseCmp !== 0) return baseCmp;
    return Math.sign(r.seq - c.seq);
  }
  function parseVersionManifest(manifest, current = {}) {
    const channel = current.channel === 'alpha' ? 'alpha' : 'stable';
    const defaultUrl = channel === 'alpha' ? ALPHA_DOWNLOAD_URL : STABLE_DOWNLOAD_URL;
    const defaultReleaseUrl = channel === 'alpha' ? `${RELEASES_URL}/tag/alpha` : `${RELEASES_URL}/tag/latest`;
    if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
      return { status: 'error', channel, hasUpdate: false, remoteVersion: '', remoteSha: '', date: '', url: defaultUrl, releaseUrl: defaultReleaseUrl, pendingVersions: [], versions: [] };
    }
    if (manifest.channel && manifest.channel !== channel) {
      return { status: 'error', channel, hasUpdate: false, remoteVersion: '', remoteSha: '', date: '', url: defaultUrl, releaseUrl: defaultReleaseUrl, pendingVersions: [], versions: [] };
    }
    const compareEntry = (remoteVer, localVer) => channel === 'alpha'
      ? compareAlphaVersion(remoteVer, localVer)
      : compareVersion(remoteVer, localVer);
    const normalizeEntry = item => {
      if (!item || typeof item !== 'object' || typeof item.version !== 'string' || !item.version.trim()) return null;
      const rawChanges = Array.isArray(item.changes) ? item.changes : [];
      const changes = rawChanges
        .filter(c => c && typeof c === 'object' && (c.message || c.en || c.zh))
        .map(c => ({
          sha: String(c.sha || '').trim().slice(0, 7),
          message: String(c.message || c.en || c.zh || '').trim(),
          url: String(c.url || '').trim()
        }));
      return {
        version: item.version.trim(),
        date: String(item.date || '').trim(),
        sha: String(item.sha || '').trim().slice(0, 7).toLowerCase(),
        baseline: Boolean(item.baseline),
        downloadUrl: String(item.downloadUrl || defaultUrl).trim(),
        releaseUrl: String(item.releaseUrl || defaultReleaseUrl).trim(),
        changes
      };
    };
    const versions = (Array.isArray(manifest.versions) ? manifest.versions : []).map(normalizeEntry).filter(Boolean);
    const latest = normalizeEntry(manifest.latest) || versions[0] || null;
    if (!latest) {
      return { status: 'error', channel, hasUpdate: false, remoteVersion: '', remoteSha: '', date: '', url: defaultUrl, releaseUrl: defaultReleaseUrl, pendingVersions: [], currentVersions: [], versions: [] };
    }
    const curVer = String(channel === 'alpha' ? (current.scriptVersion || '') : (current.version || '')).trim();
    const curSha = String(current.buildSha || '').trim().toLowerCase();
    const sameSha = channel === 'alpha' && Boolean(curSha) && Boolean(latest.sha) && (latest.sha.startsWith(curSha) || curSha.startsWith(latest.sha));
    const cmp = compareEntry(latest.version, curVer);
    if (!sameSha && cmp === null) {
      return { status: 'error', channel, hasUpdate: false, remoteVersion: '', remoteSha: '', date: '', url: defaultUrl, releaseUrl: defaultReleaseUrl, pendingVersions: [], currentVersions: [], versions };
    }
    const hasUpdate = sameSha ? false : cmp > 0;
    const allVersions = versions.length ? versions : [latest];
    const pendingVersions = hasUpdate
      ? allVersions.filter(v => {
        if (channel === 'alpha' && v.baseline) return false;
        const c = compareEntry(v.version, curVer);
        return c !== null && c > 0;
      })
      : [];
    const alphaBase = v => {
      const m = String(v || '').trim().match(/^(\d+\.\d+\.\d+)-alpha\.\d+$/i);
      return m ? m[1] : '';
    };
    let currentVersions;
    if (channel === 'alpha') {
      const activeBase = alphaBase(latest.version) || alphaBase(curVer);
      const nonBaseline = allVersions.filter(v => !v.baseline && (!activeBase || alphaBase(v.version) === activeBase));
      currentVersions = nonBaseline.length ? nonBaseline : [latest];
    } else {
      currentVersions = [latest];
    }
    return {
      status: hasUpdate ? 'available' : 'up-to-date',
      channel,
      hasUpdate,
      remoteVersion: !hasUpdate && curVer ? curVer : latest.version,
      remoteSha: !hasUpdate && curSha ? curSha : latest.sha,
      date: latest.date,
      url: latest.downloadUrl || defaultUrl,
      releaseUrl: latest.releaseUrl || defaultReleaseUrl,
      pendingVersions: pendingVersions.length ? pendingVersions : (hasUpdate ? [latest] : []),
      currentVersions,
      versions: allVersions
    };
  }
