import fs from 'node:fs';
import path from 'node:path';

const MAX_BODY_BYTES = 2 * 1024 * 1024;

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer'
};

function sendJson(res, status, data, headers = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...SECURITY_HEADERS,
    ...headers
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', chunk => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      if (!text.trim()) { resolve({}); return; }
      try { resolve(JSON.parse(text)); }
      catch { reject(new Error('Invalid JSON body')); }
    });
    req.on('error', reject);
  });
}

function clientIp(req, trustProxy = false) {
  if (trustProxy) {
    const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (fwd) return fwd;
  }
  return req.socket?.remoteAddress || '';
}

function isSameOriginRequest(req) {
  const origin = String(req.headers.origin || '').trim();
  if (!origin) return true;
  const host = String(req.headers.host || '').trim();
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function isAllowedQrImageUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || ''));
    return parsed.protocol === 'https:' && parsed.hostname === 'mp.weixin.qq.com' && parsed.pathname === '/cgi-bin/showqrcode';
  } catch {
    return false;
  }
}

export function createRouter({ core, storage, auth, engineHost, webDistDir, mcpHandler = null, getMcpMeta = null, onMcpConfigChange = null }) {
  const htmlPath = path.join(webDistDir, 'index.html');
  const appJsPath = path.join(webDistDir, 'app.js');

  function serveFile(res, filePath, contentType) {
    if (!fs.existsSync(filePath)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not built');
      return;
    }
    const content = fs.readFileSync(filePath);
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-cache',
      ...SECURITY_HEADERS
    });
    res.end(content);
  }

  function requireAdmin(req, res) {
    if (auth.isAuthenticated(req)) return true;
    sendJson(res, 401, { error: 'Unauthorized', needsSetup: auth.needsSetup() });
    return false;
  }

  return async function handleRequest(req, res) {
    const urlObj = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
    const pathname = urlObj.pathname;
    const method = (req.method || 'GET').toUpperCase();

    try {
      // 1. Health check (unauthenticated, no sensitive info)
      if (pathname === '/healthz' && method === 'GET') {
        sendJson(res, 200, {
          ok: true,
          version: core.SCRIPT_VERSION,
          channel: core.CHANNEL,
          loggedIn: Boolean(engineHost.sessionMgr.getSession().token)
        });
        return;
      }

      // 2. MCP endpoint (always mandatory Bearer Token!)
      if (pathname === '/mcp') {
        if (!mcpHandler) {
          sendJson(res, 503, { error: 'MCP service not initialized' });
          return;
        }
        await mcpHandler(req, res);
        return;
      }

      // 3. Static web shell
      if ((pathname === '/' || pathname === '/index.html') && method === 'GET') {
        serveFile(res, htmlPath, 'text/html; charset=utf-8');
        return;
      }
      if (pathname === '/app.js' && method === 'GET') {
        serveFile(res, appJsPath, 'application/javascript; charset=utf-8');
        return;
      }

      if (pathname.startsWith('/api/') && ['POST', 'PUT', 'DELETE'].includes(method) && !isSameOriginRequest(req)) {
        sendJson(res, 403, { error: 'Cross-origin request denied' });
        return;
      }

      // 4. Web Admin Auth endpoints
      if (pathname === '/api/admin/status' && method === 'GET') {
        sendJson(res, 200, auth.getStatus(req));
        return;
      }
      if (pathname === '/api/admin/setup' && method === 'POST') {
        const body = await readBody(req);
        try {
          const token = auth.setup({ username: body.username, password: body.password });
          sendJson(res, 200, { ok: true, username: String(body.username || '').trim() }, { 'Set-Cookie': auth.makeCookie(token, req) });
        } catch (err) {
          sendJson(res, 400, { error: err.message });
        }
        return;
      }
      if (pathname === '/api/admin/login' && method === 'POST') {
        const body = await readBody(req);
        try {
          const token = auth.login({ username: body.username, password: body.password, ip: clientIp(req, auth.trustProxy) });
          const headers = token ? { 'Set-Cookie': auth.makeCookie(token, req) } : {};
          sendJson(res, 200, { ok: true }, headers);
        } catch (err) {
          sendJson(res, err.message.includes('Too many') ? 429 : 401, { error: err.message });
        }
        return;
      }
      if (pathname === '/api/admin/logout' && method === 'POST') {
        sendJson(res, 200, { ok: true }, { 'Set-Cookie': auth.makeClearCookie(req) });
        return;
      }

      // 5. All remaining /api/* endpoints require Web Admin session
      if (!pathname.startsWith('/api/')) {
        sendJson(res, 404, { error: 'Not found' });
        return;
      }
      if (!requireAdmin(req, res)) return;

      if (pathname === '/api/events' && method === 'GET') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no'
        });
        res.write(`data: ${JSON.stringify({ type: 'snapshot', ...engineHost.getStateSnapshot() })}\n\n`);
        engineHost.addSseClient(res);
        const hb = setInterval(() => {
          try { res.write(': ping\n\n'); } catch { clearInterval(hb); }
        }, 25_000);
        res.on('close', () => clearInterval(hb));
        return;
      }

      if (pathname === '/api/state' && method === 'GET') {
        sendJson(res, 200, engineHost.getStateSnapshot());
        return;
      }
      if (pathname === '/api/state' && method === 'POST') {
        const body = await readBody(req);
        if (body?.patch && typeof body.patch === 'object') {
          await engineHost.applyStatePatch(body.patch);
        } else if (body?.state && typeof body.state === 'object') {
          await engineHost.replaceState(body.state);
        }
        sendJson(res, 200, engineHost.getStateSnapshot());
        return;
      }

      if (pathname === '/api/auth/session' && method === 'GET') {
        sendJson(res, 200, { session: engineHost.sessionMgr.getClientSession() });
        return;
      }
      if (pathname === '/api/auth/logout' && method === 'POST') {
        engineHost.sessionMgr.clear();
        sendJson(res, 200, { ok: true, session: engineHost.sessionMgr.getClientSession() });
        return;
      }
      if (pathname === '/api/auth/wx/qr-image' && method === 'GET') {
        const target = urlObj.searchParams.get('url') || '';
        if (!isAllowedQrImageUrl(target)) {
          sendJson(res, 400, { error: 'Invalid QR image URL' });
          return;
        }
        const imgRes = await globalThis.fetch(target, { signal: AbortSignal.timeout(12_000) });
        if (!imgRes.ok) {
          sendJson(res, 502, { error: `QR upstream HTTP ${imgRes.status}` });
          return;
        }
        const buf = Buffer.from(await imgRes.arrayBuffer());
        res.writeHead(200, {
          'Content-Type': imgRes.headers.get('content-type') || 'image/jpeg',
          'Cache-Control': 'private, max-age=120'
        });
        res.end(buf);
        return;
      }

      if (pathname === '/api/autodl/proxy' && method === 'POST') {
        const body = await readBody(req);
        const result = await engineHost.sessionMgr.proxy({
          path: body?.path,
          method: body?.method,
          body: body?.body
        });
        sendJson(res, result.status || 200, result.json);
        return;
      }

      if (pathname === '/api/remote-json' && method === 'GET') {
        const target = urlObj.searchParams.get('url') || '';
        try {
          const data = await engineHost.fetchRemoteJson(target);
          sendJson(res, 200, data);
        } catch (err) {
          // If ranking manifest fails via raw URL, fall back to cached/built-in manifest
          if (target.includes('gpu-ranking.json')) {
            try {
              const fallback = await engineHost.loadRankingManifest();
              if (fallback?.items?.length) {
                sendJson(res, 200, fallback);
                return;
              }
            } catch {}
          }
          sendJson(res, 502, { error: err?.message || 'Remote fetch failed' });
        }
        return;
      }

      if (pathname === '/api/mcp/config' && method === 'GET') {
        const cfg = storage.loadMcpConfig();
        const meta = getMcpMeta ? getMcpMeta() : { endpointPath: '/mcp', readTools: [], writeTools: [] };
        sendJson(res, 200, { ...cfg, ...meta });
        return;
      }
      if (pathname === '/api/mcp/config' && method === 'POST') {
        const body = await readBody(req);
        const cur = storage.loadMcpConfig();
        const next = storage.saveMcpConfig({
          enabled: body.enabled !== undefined ? Boolean(body.enabled) : cur.enabled,
          allowMutations: body.allowMutations !== undefined ? Boolean(body.allowMutations) : cur.allowMutations,
          token: body.rotateToken ? '' : cur.token
        });
        if (onMcpConfigChange) onMcpConfigChange(next);
        await engineHost.logEvent(
          body.rotateToken
            ? 'MCP Bearer Token reset'
            : `MCP config updated (enabled=${next.enabled}, allowMutations=${next.allowMutations})`,
          next.allowMutations ? 'warn' : 'neutral',
          'sys',
          { enabled: next.enabled, allowMutations: next.allowMutations, rotated: Boolean(body.rotateToken) }
        );
        const meta = getMcpMeta ? getMcpMeta() : { endpointPath: '/mcp', readTools: [], writeTools: [] };
        sendJson(res, 200, { ...next, ...meta });
        return;
      }

      sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      sendJson(res, 500, { error: err?.message || 'Internal server error' });
    }
  };
}
