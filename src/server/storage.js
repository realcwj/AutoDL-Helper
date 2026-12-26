import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export function ensureDataDir(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  try { fs.chmodSync(dataDir, 0o700); } catch {}
}

export function readJsonFile(filePath, fallback = null) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw.trim()) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function writeJsonAtomic(filePath, data) {
  const dir = path.dirname(filePath);
  ensureDataDir(dir);
  const tmp = `${filePath}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  const payload = JSON.stringify(data, null, 2);
  fs.writeFileSync(tmp, payload, { encoding: 'utf8', mode: 0o600 });
  try { fs.chmodSync(tmp, 0o600); } catch {}
  fs.renameSync(tmp, filePath);
}

export function createStorage(dataDir, freshStateFn) {
  const resolved = path.resolve(dataDir || '/data');
  ensureDataDir(resolved);
  const files = {
    state: path.join(resolved, 'state.json'),
    session: path.join(resolved, 'session.json'),
    mcp: path.join(resolved, 'mcp.json'),
    auth: path.join(resolved, 'auth.json'),
    rankingCache: path.join(resolved, 'gpu-ranking-cache.json')
  };

  function loadState() {
    const base = freshStateFn();
    const saved = readJsonFile(files.state, null);
    if (!saved || typeof saved !== 'object') return base;
    return {
      ...base,
      tasks: Array.isArray(saved.tasks) ? saved.tasks : base.tasks,
      events: Array.isArray(saved.events) ? saved.events : base.events,
      logs: Array.isArray(saved.logs) ? saved.logs : base.logs,
      settings: saved.settings && typeof saved.settings === 'object' ? { ...base.settings, ...saved.settings } : base.settings,
      nextCycleAt: Number(saved.nextCycleAt) || 0
    };
  }

  function saveState(state) {
    writeJsonAtomic(files.state, state);
  }

  function loadSession() {
    const saved = readJsonFile(files.session, null);
    if (!saved || typeof saved !== 'object') return { token: '', user: null, appVersion: '0.0.0', updatedAt: 0 };
    return {
      token: typeof saved.token === 'string' ? saved.token : '',
      user: saved.user && typeof saved.user === 'object' ? saved.user : null,
      appVersion: typeof saved.appVersion === 'string' && saved.appVersion ? saved.appVersion : '0.0.0',
      updatedAt: Number(saved.updatedAt) || 0
    };
  }

  function saveSession(sess) {
    writeJsonAtomic(files.session, {
      token: String(sess?.token || ''),
      user: sess?.user && typeof sess.user === 'object' ? sess.user : null,
      appVersion: String(sess?.appVersion || '0.0.0'),
      updatedAt: Date.now()
    });
  }

  function clearSession() {
    saveSession({ token: '', user: null, appVersion: loadSession().appVersion });
  }

  function loadMcpConfig() {
    const saved = readJsonFile(files.mcp, null);
    if (saved && typeof saved === 'object' && typeof saved.token === 'string' && saved.token.length >= 16) {
      return {
        enabled: saved.enabled !== undefined ? Boolean(saved.enabled) : true,
        allowMutations: Boolean(saved.allowMutations),
        token: saved.token,
        updatedAt: Number(saved.updatedAt) || 0
      };
    }
    const created = {
      enabled: true,
      allowMutations: false,
      token: crypto.randomBytes(32).toString('hex'),
      updatedAt: Date.now()
    };
    writeJsonAtomic(files.mcp, created);
    return created;
  }

  function saveMcpConfig(cfg) {
    const next = {
      enabled: Boolean(cfg.enabled),
      allowMutations: Boolean(cfg.allowMutations),
      token: String(cfg.token || crypto.randomBytes(32).toString('hex')),
      updatedAt: Date.now()
    };
    writeJsonAtomic(files.mcp, next);
    return next;
  }

  function loadAuth() {
    return readJsonFile(files.auth, null);
  }

  function saveAuth(auth) {
    writeJsonAtomic(files.auth, auth);
  }

  function loadRankingCache() {
    return readJsonFile(files.rankingCache, null);
  }

  function saveRankingCache(data) {
    writeJsonAtomic(files.rankingCache, { fetchedAt: Date.now(), data });
  }

  return {
    dataDir: resolved,
    files,
    loadState,
    saveState,
    loadSession,
    saveSession,
    clearSession,
    loadMcpConfig,
    saveMcpConfig,
    loadAuth,
    saveAuth,
    loadRankingCache,
    saveRankingCache
  };
}
