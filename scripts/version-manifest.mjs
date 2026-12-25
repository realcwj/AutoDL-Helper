#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const opts = { channel: 'stable', version: '', base: '', sha: '', from: '', to: 'HEAD', prev: '', seedFrom: '', out: '', metaOut: '', max: 100 };
  for (const arg of argv) {
    if (arg.startsWith('--channel=')) opts.channel = arg.slice('--channel='.length);
    else if (arg.startsWith('--version=')) opts.version = arg.slice('--version='.length);
    else if (arg.startsWith('--base=')) opts.base = arg.slice('--base='.length);
    else if (arg.startsWith('--sha=')) opts.sha = arg.slice('--sha='.length);
    else if (arg.startsWith('--from=')) opts.from = arg.slice('--from='.length);
    else if (arg.startsWith('--to=')) opts.to = arg.slice('--to='.length);
    else if (arg.startsWith('--prev=')) opts.prev = arg.slice('--prev='.length);
    else if (arg.startsWith('--seed-from=')) opts.seedFrom = arg.slice('--seed-from='.length);
    else if (arg.startsWith('--out=')) opts.out = arg.slice('--out='.length);
    else if (arg.startsWith('--meta-out=')) opts.metaOut = arg.slice('--meta-out='.length);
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

function isAncestor(ancestor, descendant) {
  if (!refExists(ancestor) || !refExists(descendant)) return false;
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', ancestor, descendant], { cwd: ROOT, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function parseAlphaVersion(v) {
  const m = String(v || '').trim().match(/^(\d+\.\d+\.\d+)-alpha\.(\d+)$/i);
  return m ? { base: m[1], seq: Number(m[2]) } : null;
}

function nextPatch(version) {
  const m = String(version).trim().match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!m) throw new Error(`Invalid SemVer version: ${version}`);
  return `${m[1]}.${m[2]}.${Number(m[3]) + 1}`;
}

function collectCommits(fromRef, toRef, repoUrl, reverse = false) {
  if (fromRef === 'NONE') return [];
  const range = fromRef && refExists(fromRef) ? `${fromRef}..${toRef}` : toRef;
  const args = ['log', range, '--no-merges', '--pretty=format:%h%x1f%cs%x1f%s'];
  if (reverse) args.push('--reverse');
  let raw = '';
  try { raw = git(args); } catch { return []; }
  if (!raw) return [];
  return raw.split('\n').filter(Boolean).map(line => {
    const [sha, date, ...rest] = line.split('\x1f');
    const message = rest.join(' ').trim();
    return { sha, date: date || beijingDate(), message, url: `${repoUrl}/commit/${sha}` };
  });
}

function isEntryForChannel(entry, channel) {
  if (!entry || typeof entry !== 'object' || typeof entry.version !== 'string') return false;
  const v = entry.version.trim();
  return channel === 'alpha' ? Boolean(parseAlphaVersion(v)) : /^\d+\.\d+\.\d+$/.test(v);
}

function loadPreviousManifest(prevPath, channel) {
  if (!prevPath) return { latest: null, versions: [] };
  const abs = path.resolve(ROOT, prevPath);
  if (!fs.existsSync(abs)) return { latest: null, versions: [] };
  try {
    const parsed = JSON.parse(fs.readFileSync(abs, 'utf8'));
    if (parsed && parsed.channel && parsed.channel !== channel) return { latest: null, versions: [] };
    const versions = (Array.isArray(parsed?.versions) ? parsed.versions : []).filter(e => isEntryForChannel(e, channel));
    const latest = isEntryForChannel(parsed?.latest, channel) ? parsed.latest : (versions[0] || null);
    return { latest, versions };
  } catch {
    return { latest: null, versions: [] };
  }
}

function buildStableManifest(opts, pkg, repoUrl) {
  const version = String(opts.version || pkg.version).trim();
  const sha = String(opts.sha || (() => { try { return git(['rev-parse', '--short', opts.to]); } catch { return ''; } })()).trim();
  const date = beijingDate();
  const commits = collectCommits(opts.from, opts.to, repoUrl, false);
  const changes = commits.length
    ? commits.map(({ sha: cSha, message, url }) => ({ sha: cSha, message, url }))
    : [{
      sha,
      message: `Initial stable release ${version}.`,
      url: sha ? `${repoUrl}/commit/${sha}` : `${repoUrl}/releases/tag/${version}`
    }];

  const channelDownloadUrl = `${repoUrl}/releases/download/latest/autodl-helper.user.js`;
  const entryDownloadUrl = `${repoUrl}/releases/download/${version}/autodl-helper.user.js`;
  const releaseUrl = `${repoUrl}/releases/tag/${version}`;
  const historyEntry = { version, date, sha, downloadUrl: entryDownloadUrl, releaseUrl, changes };
  const latestEntry = { ...historyEntry, downloadUrl: channelDownloadUrl };

  const prev = loadPreviousManifest(opts.prev, 'stable');
  const versions = [historyEntry, ...prev.versions.filter(item => item.version !== version)].slice(0, opts.max);
  return {
    manifest: { schemaVersion: 1, channel: 'stable', updatedAt: beijingIso(), latest: latestEntry, versions },
    meta: { version, sha, entries: versions.length }
  };
}

function loadSeedChanges(seedPath) {
  if (!seedPath) return [];
  const abs = path.resolve(ROOT, seedPath);
  if (!fs.existsSync(abs)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(abs, 'utf8'));
    const raw = Array.isArray(parsed?.latest?.changes) ? parsed.latest.changes : [];
    return raw.filter(c => c && typeof c === 'object' && String(c.message || '').trim())
      .map(c => ({
        sha: String(c.sha || '').trim(),
        message: String(c.message || '').trim(),
        url: String(c.url || '').trim()
      }));
  } catch {
    return [];
  }
}

function buildAlphaManifest(opts, pkg, repoUrl) {
  const base = String(opts.base || nextPatch(pkg.version)).trim();
  const headSha = String(opts.sha || (() => { try { return git(['rev-parse', '--short', opts.to]); } catch { return ''; } })()).trim();
  const downloadUrl = `${repoUrl}/releases/download/alpha/autodl-helper.user.js`;
  const releaseUrl = `${repoUrl}/releases/tag/alpha`;
  const prev = loadPreviousManifest(opts.prev, 'alpha');
  const prevSameBase = prev.versions.filter(item => parseAlphaVersion(item.version)?.base === base);
  const prevLatestParsed = prev.latest ? parseAlphaVersion(prev.latest.version) : null;
  const reusePrevBase = Boolean(prevLatestParsed && prevLatestParsed.base === base);

  let fromRef = opts.from;
  let seq = reusePrevBase ? prevLatestParsed.seq : 0;
  if (reusePrevBase && prev.latest?.sha && isAncestor(prev.latest.sha, opts.to)) {
    fromRef = prev.latest.sha;
  }

  const newCommits = opts.from === 'NONE' ? [] : collectCommits(fromRef, opts.to, repoUrl, true);
  const newEntries = newCommits.map(commit => {
    seq += 1;
    return {
      version: `${base}-alpha.${seq}`,
      date: commit.date || beijingDate(),
      sha: commit.sha,
      downloadUrl,
      releaseUrl,
      changes: [{ sha: commit.sha, message: commit.message, url: commit.url }]
    };
  }).reverse();

  let versions;
  if (opts.from === 'NONE') {
    const baselineVer = opts.version || `${base}-alpha.${Math.max(1, seq + 1)}`;
    const parsedBaseline = parseAlphaVersion(baselineVer);
    seq = parsedBaseline ? parsedBaseline.seq : Math.max(1, seq + 1);
    const seededChanges = loadSeedChanges(opts.seedFrom);
    const entry = {
      version: baselineVer,
      date: beijingDate(),
      sha: headSha,
      ...(seededChanges.length ? {} : { baseline: true }),
      downloadUrl,
      releaseUrl,
      changes: seededChanges.length ? seededChanges : [{
        sha: headSha,
        message: 'No unreleased changes ahead of latest; this build matches the latest stable release.',
        url: headSha ? `${repoUrl}/commit/${headSha}` : releaseUrl
      }]
    };
    versions = [entry];
  } else if (newEntries.length) {
    const seen = new Set(newEntries.map(e => e.version));
    const kept = prevSameBase.filter(item => !item.baseline && !seen.has(item.version));
    versions = [...newEntries, ...kept].slice(0, opts.max);
  } else if (reusePrevBase && prevSameBase.length) {
    versions = prevSameBase.slice(0, opts.max);
  } else {
    seq = Math.max(1, seq + 1);
    const seededChanges = loadSeedChanges(opts.seedFrom);
    versions = [{
      version: `${base}-alpha.${seq}`,
      date: beijingDate(),
      sha: headSha,
      ...(seededChanges.length ? {} : { baseline: true }),
      downloadUrl,
      releaseUrl,
      changes: seededChanges.length ? seededChanges : [{
        sha: headSha,
        message: 'No unreleased changes ahead of latest; this build matches the latest stable release.',
        url: headSha ? `${repoUrl}/commit/${headSha}` : releaseUrl
      }]
    }];
  }

  const latest = versions[0];
  const latestParsed = parseAlphaVersion(latest.version);
  return {
    manifest: { schemaVersion: 1, channel: 'alpha', updatedAt: beijingIso(), latest, versions },
    meta: { version: latest.version, base, seq: String(latestParsed ? latestParsed.seq : seq), sha: latest.sha, entries: versions.length, added: newEntries.length }
  };
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const repoUrl = `https://github.com/${pkg.userscript.repo}`;
  const { manifest, meta } = opts.channel === 'alpha'
    ? buildAlphaManifest(opts, pkg, repoUrl)
    : buildStableManifest(opts, pkg, repoUrl);

  const json = `${JSON.stringify(manifest, null, 2)}\n`;
  if (opts.out) {
    const outPath = path.resolve(ROOT, opts.out);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, json, 'utf8');
    console.log(`Generated ${path.relative(ROOT, outPath)} (channel=${opts.channel}, version=${meta.version}, entries=${meta.entries})`);
  } else {
    process.stdout.write(json);
  }
  if (opts.metaOut) {
    const metaPath = path.resolve(ROOT, opts.metaOut);
    fs.mkdirSync(path.dirname(metaPath), { recursive: true });
    fs.writeFileSync(metaPath, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
  }
}

main();
