#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const opts = { channel: 'stable', version: '', sha: '', from: '', to: 'HEAD', prev: '', out: '', max: 100 };
  for (const arg of argv) {
    if (arg.startsWith('--channel=')) opts.channel = arg.slice('--channel='.length);
    else if (arg.startsWith('--version=')) opts.version = arg.slice('--version='.length);
    else if (arg.startsWith('--sha=')) opts.sha = arg.slice('--sha='.length);
    else if (arg.startsWith('--from=')) opts.from = arg.slice('--from='.length);
    else if (arg.startsWith('--to=')) opts.to = arg.slice('--to='.length);
    else if (arg.startsWith('--prev=')) opts.prev = arg.slice('--prev='.length);
    else if (arg.startsWith('--out=')) opts.out = arg.slice('--out='.length);
    else if (arg.startsWith('--max=')) opts.max = Math.max(1, Number(arg.slice('--max='.length)) || 100);
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!['stable', 'alpha'].includes(opts.channel)) {
    throw new Error(`Invalid --channel "${opts.channel}". Expected "stable" or "alpha".`);
  }
  return opts;
}

function beijingDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map(p => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

function beijingIso(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).formatToParts(date);
  const m = Object.fromEntries(parts.map(p => [p.type, p.value]));
  const hour = m.hour === '24' ? '00' : m.hour;
  return `${m.year}-${m.month}-${m.day}T${hour}:${m.minute}:${m.second}+08:00`;
}

function git(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
}

function refExists(ref) {
  if (!ref) return false;
  try {
    execFileSync('git', ['rev-parse', '--verify', '--quiet', ref], { cwd: ROOT, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function collectChanges(fromRef, toRef, repoUrl, channel, version, sha) {
  if (fromRef !== 'NONE') {
    const range = fromRef && refExists(fromRef) ? `${fromRef}..${toRef}` : toRef;
    let raw = '';
    try {
      raw = git(['log', range, '--no-merges', '--pretty=format:%h%x1f%s']);
    } catch {}
    if (raw) {
      return raw.split('\n').filter(Boolean).map(line => {
        const [cSha, ...rest] = line.split('\x1f');
        const subject = rest.join(' ').trim();
        return { sha: cSha, zh: subject, en: subject, url: `${repoUrl}/commit/${cSha}` };
      });
    }
  }
  if (channel === 'alpha') {
    return [{
      sha,
      zh: '暂无领先于 latest 的未发布提交，当前构建与最新稳定版保持一致。',
      en: 'No unreleased changes ahead of latest; this build matches the latest stable release.',
      url: sha ? `${repoUrl}/commit/${sha}` : `${repoUrl}/releases/tag/alpha`
    }];
  }
  return [{
    sha,
    zh: `初始正式版本 ${version} 发布，包含全部核心抢卡、实例克隆、个人信息、诊断日志与双语液态玻璃界面功能。`,
    en: `Initial stable release ${version} including GPU monitoring, cloning, Profile, diagnostic logs, and bilingual Liquid Glass UI.`,
    url: sha ? `${repoUrl}/commit/${sha}` : `${repoUrl}/releases/tag/${version}`
  }];
}

function isEntryForChannel(entry, channel) {
  if (!entry || typeof entry !== 'object' || typeof entry.version !== 'string') return false;
  const v = entry.version.trim();
  if (channel === 'alpha') return /^\d+\.\d+\.\d+-alpha\.\d+$/i.test(v);
  return /^\d+\.\d+\.\d+$/.test(v);
}

function loadPreviousVersions(prevPath, channel) {
  if (!prevPath) return [];
  const abs = path.resolve(ROOT, prevPath);
  if (!fs.existsSync(abs)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(abs, 'utf8'));
    if (parsed && parsed.channel && parsed.channel !== channel) return [];
    const list = Array.isArray(parsed?.versions) ? parsed.versions : [];
    return list.filter(e => isEntryForChannel(e, channel));
  } catch {
    return [];
  }
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const repoUrl = `https://github.com/${pkg.userscript.repo}`;
  const version = String(opts.version || pkg.version).trim();
  const sha = String(opts.sha || (() => { try { return git(['rev-parse', '--short', opts.to]); } catch { return ''; } })()).trim();
  const date = beijingDate();
  const updatedAt = beijingIso();
  const changes = collectChanges(opts.from, opts.to, repoUrl, opts.channel, version, sha);

  const channelDownloadUrl = opts.channel === 'alpha'
    ? `${repoUrl}/releases/download/alpha/autodl-helper.user.js`
    : `${repoUrl}/releases/download/latest/autodl-helper.user.js`;
  const entryDownloadUrl = opts.channel === 'alpha'
    ? channelDownloadUrl
    : `${repoUrl}/releases/download/${version}/autodl-helper.user.js`;
  const releaseUrl = opts.channel === 'alpha'
    ? `${repoUrl}/releases/tag/alpha`
    : `${repoUrl}/releases/tag/${version}`;

  const historyEntry = { version, date, sha, downloadUrl: entryDownloadUrl, releaseUrl, changes };
  const latestEntry = { ...historyEntry, downloadUrl: channelDownloadUrl };

  const prevVersions = loadPreviousVersions(opts.prev, opts.channel);
  const versions = [historyEntry, ...prevVersions.filter(item => item.version !== version)].slice(0, opts.max);

  const manifest = {
    schemaVersion: 1,
    channel: opts.channel,
    updatedAt,
    latest: latestEntry,
    versions
  };

  const json = `${JSON.stringify(manifest, null, 2)}\n`;
  if (opts.out) {
    const outPath = path.resolve(ROOT, opts.out);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, json, 'utf8');
    console.log(`Generated ${path.relative(ROOT, outPath)} (channel=${opts.channel}, version=${version}, entries=${versions.length})`);
  } else {
    process.stdout.write(json);
  }
}

main();
