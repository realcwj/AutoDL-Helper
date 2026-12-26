#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const CORE_MODULES = [
  'src/config/constants.js',
  'src/config/i18n.js',
  'src/core/state.js',
  'src/core/logger.js',
  'src/core/market.js',
  'src/core/payload.js',
  'src/core/api.js',
  'src/core/engine.js',
  'src/core/settings.js',
  'src/core/ranking.js',
  'src/core/profile.js',
  'src/core/instances.js'
];

const UI_MODULES = [
  'src/ui/icons.js',
  'src/ui/dom.js',
  'src/ui/styles.js',
  'src/ui/shell.js',
  'src/ui/liquid-glass.js',
  'src/ui/views/ranking.js',
  '__MCP_VIEW__',
  'src/ui/views/profile.js',
  'src/ui/views/tasks.js',
  'src/ui/views/logs.js',
  'src/ui/views/create.js',
  'src/ui/views/instances.js',
  'src/ui/views/settings.js',
  'src/ui/boot.js'
];

function getModuleOrder(target) {
  const mcpView = target === 'web' ? 'src/ui/views/mcp-web.js' : 'src/ui/views/mcp.js';
  const runtimeMod = target === 'web' ? 'src/runtime/web-client.js' : 'src/runtime/browser.js';
  if (target === 'server-core') return [...CORE_MODULES];
  return [
    ...CORE_MODULES,
    'src/core/exports.js',
    runtimeMod,
    ...UI_MODULES.map(m => (m === '__MCP_VIEW__' ? mcpView : m))
  ];
}

function parseArgs(argv) {
  const opts = { target: 'userscript', channel: 'stable', out: '', alphaSeq: '', sha: '', check: false };
  for (const arg of argv) {
    if (arg.startsWith('--target=')) opts.target = arg.slice('--target='.length);
    else if (arg.startsWith('--channel=')) opts.channel = arg.slice('--channel='.length);
    else if (arg.startsWith('--out=')) opts.out = arg.slice('--out='.length);
    else if (arg.startsWith('--alpha-seq=')) opts.alphaSeq = arg.slice('--alpha-seq='.length);
    else if (arg.startsWith('--sha=')) opts.sha = arg.slice('--sha='.length);
    else if (arg === '--check') opts.check = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!['userscript', 'web', 'server-core'].includes(opts.target)) {
    throw new Error(`Invalid --target "${opts.target}". Expected "userscript", "web", or "server-core".`);
  }
  if (!['stable', 'alpha'].includes(opts.channel)) {
    throw new Error(`Invalid --channel "${opts.channel}". Expected "stable" or "alpha".`);
  }
  if (!opts.out) {
    opts.out = opts.target === 'web'
      ? 'dist/web/app.js'
      : opts.target === 'server-core'
        ? 'dist/server/core.mjs'
        : 'dist/autodl-helper.user.js';
  }
  return opts;
}

function buildWebHtml({ title }) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${title}</title>
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%232563eb'/%3E%3Cpath d='M8 11h16M8 16h16M8 21h10' stroke='white' stroke-width='2.4' stroke-linecap='round'/%3E%3C/svg%3E" />
  <style>
    html,body{margin:0;padding:0;height:100%;background:#eef2f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif;transition:background .2s ease}
    html[data-theme="dark"],html[data-theme="dark"] body{background:#0d1117}
    @media(prefers-color-scheme:dark){html:not([data-theme="light"]),html:not([data-theme="light"]) body{background:#0d1117}}
  </style>
</head>
<body>
  <script src="/app.js"></script>
  <script>
    (() => {
      const sync = () => {
        const host = document.getElementById('autodl-helper-host');
        if (!host) return;
        const theme = host.getAttribute('data-theme');
        if (theme) document.documentElement.setAttribute('data-theme', theme);
      };
      const obs = new MutationObserver(sync);
      const timer = setInterval(() => {
        const host = document.getElementById('autodl-helper-host');
        if (!host) return;
        sync();
        obs.observe(host, { attributes: true, attributeFilter: ['data-theme'] });
        clearInterval(timer);
      }, 60);
    })();
  </script>
</body>
</html>
`;
}

function readServerExportNames() {
  const src = fs.readFileSync(path.join(ROOT, 'src/core/exports.js'), 'utf8');
  const m = src.match(/module\.exports\s*=\s*\{([\s\S]*?)\};/);
  if (!m) throw new Error('Could not parse export list from src/core/exports.js');
  return m[1].split(',').map(s => s.trim()).filter(Boolean);
}

function nextPatch(version) {
  const m = String(version).trim().match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!m) throw new Error(`Invalid SemVer version in package.json: ${version}`);
  return `${m[1]}.${m[2]}.${Number(m[3]) + 1}`;
}

function readGitInfo() {
  let sha = '';
  let count = '1';
  try {
    sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {}
  try {
    count = execFileSync('git', ['rev-list', '--count', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim() || '1';
  } catch {}
  return { sha, count };
}

function buildHeader(pkg, meta) {
  const us = pkg.userscript;
  const repoUrl = `https://github.com/${us.repo}`;
  const isAlpha = meta.channel === 'alpha';
  const nameSuffix = isAlpha ? ' (Alpha)' : '';
  const releaseTag = isAlpha ? 'alpha' : 'latest';
  const assetUrl = `${repoUrl}/releases/download/${releaseTag}/autodl-helper.user.js`;
  const lines = [
    '// ==UserScript==',
    `// @name         ${us.name}${nameSuffix}`,
    `// @name:en      ${us.nameEn}${nameSuffix}`,
    `// @namespace    ${us.namespace}`,
    `// @version      ${meta.scriptVersion}`,
    ...(us.author || pkg.author ? [`// @author       ${us.author || pkg.author}`] : []),
    ...(us.license ? [`// @license      ${us.license}`] : []),
    `// @homepageURL  ${repoUrl}`,
    `// @supportURL   ${repoUrl}/issues`,
    `// @updateURL    ${assetUrl}`,
    `// @downloadURL  ${assetUrl}`,
    `// @description  ${us.description}`,
    `// @description:en  ${us.descriptionEn}`,
    ...us.match.map(m => `// @match        ${m}`),
    `// @run-at       ${us.runAt}`,
    ...us.grant.map(g => `// @grant        ${g}`),
    ...(Array.isArray(us.connect) ? us.connect.map(c => `// @connect      ${c}`) : []),
    '// ==/UserScript=='
  ];
  return lines.join('\n');
}

async function readNextRemoteAlphaSeq(repo, expectedBase) {
  const url = `https://github.com/${repo}/releases/download/alpha/version.json?t=${Date.now()}`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return '';
    const data = await res.json();
    const ver = String(data?.latest?.version || '').trim();
    const remoteSha = String(data?.latest?.sha || '').trim();
    const m = ver.match(/^(\d+\.\d+\.\d+)-alpha\.(\d+)$/i);
    if (!m) return '';
    if (m[1] !== expectedBase) return '1';
    const remoteSeq = Number(m[2]);
    let ahead = 0;
    if (remoteSha) {
      try {
        const countStr = execFileSync('git', ['rev-list', '--no-merges', '--count', `${remoteSha}..HEAD`], { cwd: ROOT, encoding: 'utf8' }).trim();
        ahead = Number(countStr) || 0;
      } catch {}
    }
    return String(remoteSeq + (ahead > 0 ? ahead : 1));
  } catch {
    return '';
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const git = readGitInfo();
  const appVersion = String(pkg.version).trim();
  const expectedAlphaBase = nextPatch(appVersion);
  const remoteAlphaSeq = opts.channel === 'alpha' && !opts.alphaSeq && !process.env.GITHUB_RUN_NUMBER
    ? await readNextRemoteAlphaSeq(pkg.userscript.repo, expectedAlphaBase)
    : '';
  const alphaSeq = String(opts.alphaSeq || process.env.GITHUB_RUN_NUMBER || remoteAlphaSeq || git.count).trim();
  const buildSha = String(opts.sha || git.sha).trim();
  const scriptVersion = opts.channel === 'alpha' ? `${expectedAlphaBase}-alpha.${alphaSeq}` : appVersion;
  const repoUrl = `https://github.com/${pkg.userscript.repo}`;

  const replacements = {
    __TARGET__: opts.target,
    __APP_VERSION__: appVersion,
    __SCRIPT_VERSION__: scriptVersion,
    __CHANNEL__: opts.channel,
    __BUILD_SHA__: buildSha,
    __SCRIPT_NAME__: pkg.userscript.name,
    __REPO_URL__: repoUrl
  };

  const moduleOrder = getModuleOrder(opts.target);
  const parts = moduleOrder.map(rel => {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) throw new Error(`Missing module: ${rel}`);
    let content = fs.readFileSync(abs, 'utf8').replace(/\r\n/g, '\n').trimEnd();
    if (rel === 'src/config/constants.js') {
      for (const [token, val] of Object.entries(replacements)) {
        content = content.replaceAll(token, val.replace(/\\/g, '\\\\').replace(/'/g, "\\'"));
      }
    }
    return `  // --- ${rel} ---\n${content}`;
  });

  const outPath = path.resolve(ROOT, opts.out);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  if (opts.target === 'server-core') {
    const exportNames = [...new Set([...readServerExportNames(), 'TARGET', 'IS_WEB', 'IS_USERSCRIPT', 'REPO_URL', 'RELEASES_URL', 'VERSION_JSON_URL', 'RANKING_JSON_URL', 'RANKING_JSON_FALLBACK_URL', 'KEY', 'GiB', 'MIN_INTERVAL_SECONDS'])];
    const output = `// Generated server-core ESM bundle (${scriptVersion}, ${opts.channel})\n${parts.join('\n\n')}\n\nexport { ${exportNames.join(', ')} };\n`;
    fs.writeFileSync(outPath, output, 'utf8');
  } else if (opts.target === 'web') {
    const output = `// AutoDL Helper Web Client (${scriptVersion}, ${opts.channel})\n(function () {\n  'use strict';\n\n${parts.join('\n\n')}\n})();\n`;
    fs.writeFileSync(outPath, output, 'utf8');
    const htmlPath = path.join(path.dirname(outPath), 'index.html');
    fs.writeFileSync(htmlPath, buildWebHtml({ title: pkg.userscript.name }), 'utf8');
  } else {
    const header = buildHeader(pkg, { channel: opts.channel, scriptVersion });
    const output = `${header}\n\n(function () {\n  'use strict';\n\n${parts.join('\n\n')}\n})();\n`;
    fs.writeFileSync(outPath, output, 'utf8');
  }

  if (opts.check) {
    execFileSync(process.execPath, ['--check', outPath], { stdio: 'inherit' });
  }
  console.log(`Built ${path.relative(ROOT, outPath)} (target=${opts.target}, channel=${opts.channel}, version=${scriptVersion}, sha=${buildSha || 'n/a'})`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
