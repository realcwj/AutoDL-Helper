const AUTODL_ORIGIN = 'https://www.autodl.com';
const ALLOWED_API_PATH_RE = /^\/api\/v1\/[a-zA-Z0-9_/\-.?=&%]+$/;

export function isAllowedAutoDlPath(apiPath) {
  const s = String(apiPath || '').trim();
  if (!ALLOWED_API_PATH_RE.test(s)) return false;
  if (s.includes('..') || s.includes('//')) return false;
  return true;
}

export function createAutoDlSessionManager({ storage, core, onTrace = null, onSessionChange = null }) {
  let cached = storage.loadSession();

  function deriveAccount(user) {
    const identity = user?.uuid || user?.id;
    return identity ? `${identity}:${user?.sub_name || ''}` : '';
  }

  function getSession() {
    const user = cached.user || null;
    return {
      token: cached.token || '',
      account: deriveAccount(user),
      uid: Number(user?.id) || 0,
      subUser: Boolean(user?.sub_name),
      appVersion: cached.appVersion || '0.0.0'
    };
  }

  function getPublicSession() {
    const s = getSession();
    return {
      loggedIn: Boolean(s.token && s.account),
      account: s.account ? core.maskAccount(s.account) : '',
      rawAccount: s.account,
      uid: s.uid,
      subUser: s.subUser,
      appVersion: s.appVersion,
      nickname: cached.user?.nickname || '',
      updatedAt: cached.updatedAt || 0
    };
  }

  function getClientSession() {
    // Web UI needs the exact account identifier to match task.account, but never the raw JWT!
    const s = getSession();
    return {
      loggedIn: Boolean(s.token && s.account),
      account: s.account,
      uid: s.uid,
      subUser: s.subUser,
      appVersion: s.appVersion,
      updatedAt: cached.updatedAt || 0
    };
  }

  function setSession({ token, user, appVersion }) {
    cached = {
      token: String(token || ''),
      user: user && typeof user === 'object' ? core.formatStoredUser(user) : null,
      appVersion: String(appVersion || cached.appVersion || '0.0.0'),
      updatedAt: Date.now()
    };
    storage.saveSession(cached);
    if (onSessionChange) onSessionChange();
  }

  function clear() {
    cached = { token: '', user: null, appVersion: cached.appVersion || '0.0.0', updatedAt: Date.now() };
    storage.clearSession();
    if (onSessionChange) onSessionChange();
  }

  function buildHeaders(extra = {}) {
    const hdr = { 'Content-Type': 'application/json', ...extra };
    if (cached.appVersion) hdr.AppVersion = cached.appVersion;
    if (cached.token) hdr.Authorization = cached.token;
    return hdr;
  }

  async function autodlFetcher(rawPath, init = {}) {
    const target = /^https?:\/\//i.test(rawPath) ? rawPath : `${AUTODL_ORIGIN}${rawPath}`;
    const headers = { ...(init.headers || {}) };
    const nextInit = {
      method: init.method || 'GET',
      headers,
      signal: init.signal
    };
    if (init.body !== undefined) nextInit.body = init.body;
    return globalThis.fetch(target, nextInit);
  }

  const api = new core.Api(() => getSession(), autodlFetcher, onTrace);

  const wxUsersByTicket = new Map();
  const WX_CACHE_TTL_MS = 10 * 60_000;

  function pruneWxCache() {
    const now = Date.now();
    for (const [k, v] of wxUsersByTicket.entries()) {
      if (now - v.at > WX_CACHE_TTL_MS) wxUsersByTicket.delete(k);
    }
    while (wxUsersByTicket.size > 64) {
      const oldest = wxUsersByTicket.keys().next().value;
      if (oldest === undefined) break;
      wxUsersByTicket.delete(oldest);
    }
  }

  async function fetchUserDetailWithToken(token) {
    const res = await globalThis.fetch(`${AUTODL_ORIGIN}/api/v1/user/detail`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: token,
        ...(cached.appVersion ? { AppVersion: cached.appVersion } : {})
      },
      signal: AbortSignal.timeout(12_000)
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json?.code === 'Success' && json.data ? json.data : null;
  }

  async function proxy({ path: apiPath, method = 'GET', body }) {
    if (!isAllowedAutoDlPath(apiPath)) {
      return { status: 400, json: { code: 'BadPath', msg: 'Disallowed AutoDL API path' } };
    }
    const cleanMethod = String(method || 'GET').toUpperCase();
    if (!['GET', 'POST', 'PUT', 'DELETE'].includes(cleanMethod)) {
      return { status: 400, json: { code: 'BadMethod', msg: 'Unsupported HTTP method' } };
    }
    const isPublic = apiPath.startsWith('/api/v1/wx/') || apiPath === '/api/v1/passport';
    let targetPath = apiPath;
    if (!isPublic && cached.user?.sub_name) {
      targetPath = apiPath.replace('/api/v1/', '/api/v1/sub_user/');
    }
    const headers = isPublic
      ? { 'Content-Type': 'application/json', ...(cached.appVersion ? { AppVersion: cached.appVersion } : {}) }
      : buildHeaders();
    const res = await globalThis.fetch(`${AUTODL_ORIGIN}${targetPath}`, {
      method: cleanMethod,
      headers,
      ...(cleanMethod === 'GET' || body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(15_000)
    });
    const ct = res.headers.get('content-type') || '';
    const json = ct.includes('json') ? await res.json() : { code: `HTTP${res.status}`, msg: await res.text() };

    if (targetPath === '/api/v1/wx/polling/query' && json?.code === 'Success' && json.data?.ticket && json.data?.user) {
      pruneWxCache();
      wxUsersByTicket.set(String(json.data.ticket).trim(), { user: json.data.user, at: Date.now() });
    }
    if (targetPath === '/api/v1/passport' && json?.code === 'Success' && typeof json.data?.token === 'string' && json.data.token.trim()) {
      pruneWxCache();
      const ticketKey = String(body?.ticket || '').trim();
      const cachedEntry = ticketKey ? wxUsersByTicket.get(ticketKey) : null;
      if (ticketKey) wxUsersByTicket.delete(ticketKey);
      const realToken = json.data.token.trim();
      let userObj = cachedEntry?.user || null;
      if (!userObj || !(userObj.id || userObj.uuid)) {
        try { userObj = await fetchUserDetailWithToken(realToken); } catch {}
      }
      setSession({ token: realToken, user: userObj });
      return {
        status: res.status,
        json: {
          ...json,
          data: {
            token: 'server-managed',
            user: userObj ? core.formatStoredUser(userObj) : null
          }
        }
      };
    }
    if (apiPath === '/api/v1/user/logout') {
      clear();
    }
    return { status: res.status, json };
  }

  return {
    api,
    getSession,
    getClientSession,
    getPublicSession,
    setSession,
    clear,
    proxy
  };
}
