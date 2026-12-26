import crypto from 'node:crypto';

const COOKIE_NAME = 'adlh_session';
const SESSION_TTL_SEC = 30 * 24 * 3600;
const RATE_WINDOW_MS = 60_000;
const MAX_FAILS_PER_WINDOW = 10;
const MAX_FAIL_BUCKETS = 1000;

function hashPassword(password, saltHex = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(password), Buffer.from(saltHex, 'hex'), 64).toString('hex');
  return { salt: saltHex, hash };
}

function safeEqualText(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (!bufA.length || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

export function createAuthManager(storage, env = process.env) {
  const authDisabled = String(env.AUTH_DISABLED || '').trim() === '1';
  const envUser = String(env.ADMIN_USERNAME || '').trim();
  const envPass = String(env.ADMIN_PASSWORD || '');
  const failBuckets = new Map();

  let authData = storage.loadAuth();
  if (envUser && envPass) {
    const { salt, hash } = hashPassword(envPass);
    authData = {
      username: envUser,
      salt,
      hash,
      sessionSecret: authData?.sessionSecret || crypto.randomBytes(32).toString('hex'),
      updatedAt: Date.now(),
      envManaged: true
    };
    storage.saveAuth(authData);
  } else if (authData && !authData.sessionSecret) {
    authData = { ...authData, sessionSecret: crypto.randomBytes(32).toString('hex') };
    storage.saveAuth(authData);
  }

  function needsSetup() {
    return !authDisabled && !(authData && authData.username && authData.hash && authData.salt);
  }

  function pruneFailBuckets(now = Date.now()) {
    for (const [k, rec] of failBuckets.entries()) {
      if (now - rec.start > RATE_WINDOW_MS) failBuckets.delete(k);
    }
    while (failBuckets.size > MAX_FAIL_BUCKETS) {
      const oldest = failBuckets.keys().next().value;
      if (oldest === undefined) break;
      failBuckets.delete(oldest);
    }
  }

  function checkRateLimit(ip) {
    const now = Date.now();
    pruneFailBuckets(now);
    const key = ip || 'unknown';
    const rec = failBuckets.get(key);
    if (!rec || now - rec.start > RATE_WINDOW_MS) return true;
    return rec.count < MAX_FAILS_PER_WINDOW;
  }

  function recordFailure(ip) {
    const now = Date.now();
    pruneFailBuckets(now);
    const key = ip || 'unknown';
    const rec = failBuckets.get(key);
    if (!rec || now - rec.start > RATE_WINDOW_MS) {
      failBuckets.set(key, { start: now, count: 1 });
    } else {
      rec.count += 1;
    }
  }

  function clearFailure(ip) {
    failBuckets.delete(ip || 'unknown');
  }

  function signSessionToken(username) {
    if (!authData?.sessionSecret) return '';
    const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SEC;
    const payload = Buffer.from(JSON.stringify({ u: username, exp }), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', authData.sessionSecret).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  }

  function verifySessionToken(token) {
    if (!token || !authData?.sessionSecret) return null;
    const parts = String(token).split('.');
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    const expected = crypto.createHmac('sha256', authData.sessionSecret).update(payload).digest('base64url');
    if (!safeEqualText(sig, expected)) return null;
    try {
      const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      if (!data?.u || !data?.exp || data.exp < Math.floor(Date.now() / 1000)) return null;
      if (data.u !== authData.username) return null;
      return data;
    } catch {
      return null;
    }
  }

  function makeCookie(token, req, maxAge = SESSION_TTL_SEC) {
    const proto = String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim();
    const secure = proto === 'https' ? '; Secure' : '';
    return `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
  }

  function makeClearCookie(req) {
    return makeCookie('', req, 0);
  }

  function isAuthenticated(req) {
    if (authDisabled) return true;
    if (needsSetup()) return false;
    const cookies = parseCookies(req?.headers?.cookie);
    return Boolean(verifySessionToken(cookies[COOKIE_NAME]));
  }

  function getStatus(req) {
    return {
      authDisabled,
      needsSetup: needsSetup(),
      authenticated: isAuthenticated(req),
      username: isAuthenticated(req) ? (authData?.username || (authDisabled ? 'disabled' : '')) : ''
    };
  }

  function setup({ username, password }) {
    if (authDisabled) throw new Error('Auth is disabled');
    if (!needsSetup()) throw new Error('Admin already configured');
    const u = String(username || '').trim();
    const p = String(password || '');
    if (!u || p.length < 6) throw new Error('Username required and password must be at least 6 characters');
    const { salt, hash } = hashPassword(p);
    authData = {
      username: u,
      salt,
      hash,
      sessionSecret: crypto.randomBytes(32).toString('hex'),
      updatedAt: Date.now(),
      envManaged: false
    };
    storage.saveAuth(authData);
    return signSessionToken(u);
  }

  function login({ username, password, ip }) {
    if (authDisabled) return '';
    if (needsSetup()) throw new Error('Admin not initialized');
    if (!checkRateLimit(ip)) throw new Error('Too many failed attempts; try again later');
    const u = String(username || '').trim();
    const p = String(password || '');
    const { hash } = hashPassword(p, authData.salt);
    if (!safeEqualText(u, authData.username) || !safeEqualText(hash, authData.hash)) {
      recordFailure(ip);
      throw new Error('Invalid username or password');
    }
    clearFailure(ip);
    return signSessionToken(u);
  }

  function verifyMcpBearer(req) {
    const authHeader = String(req?.headers?.authorization || '').trim();
    if (!authHeader.toLowerCase().startsWith('bearer ')) return false;
    const supplied = authHeader.slice(7).trim();
    const cfg = storage.loadMcpConfig();
    if (!cfg?.token) return false;
    return safeEqualText(supplied, cfg.token);
  }

  return {
    authDisabled,
    trustProxy: String(env.TRUST_PROXY || '').trim() === '1',
    needsSetup,
    isAuthenticated,
    getStatus,
    setup,
    login,
    makeCookie,
    makeClearCookie,
    verifyMcpBearer
  };
}
