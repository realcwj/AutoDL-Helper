#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const opts = { channel: 'stable', tag: '', scriptVersion: '', from: '', to: 'HEAD', out: '' };
  for (const arg of argv) {
    if (arg.startsWith('--channel=')) opts.channel = arg.slice('--channel='.length);
    else if (arg.startsWith('--tag=')) opts.tag = arg.slice('--tag='.length);
    else if (arg.startsWith('--script-version=')) opts.scriptVersion = arg.slice('--script-version='.length);
    else if (arg.startsWith('--from=')) opts.from = arg.slice('--from='.length);
    else if (arg.startsWith('--to=')) opts.to = arg.slice('--to='.length);
    else if (arg.startsWith('--out=')) opts.out = arg.slice('--out='.length);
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

function collectCommits(fromRef, toRef, repoUrl) {
  const range = fromRef && refExists(fromRef) ? `${fromRef}..${toRef}` : toRef;
  let raw = '';
  try {
    raw = git(['log', range, '--no-merges', '--pretty=format:%h%x1f%s']);
  } catch {
    return [];
  }
  if (!raw) return [];
  return raw.split('\n').filter(Boolean).map(line => {
    const [sha, ...rest] = line.split('\x1f');
    const subject = rest.join(' ').trim();
    return { sha, subject, url: `${repoUrl}/commit/${sha}` };
  });
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const us = pkg.userscript;
  const repoUrl = `https://github.com/${us.repo}`;
  const tag = opts.tag || (opts.channel === 'alpha' ? 'alpha' : pkg.version);
  const scriptVersion = opts.scriptVersion || pkg.version;
  const sha = (() => { try { return git(['rev-parse', '--short', opts.to]); } catch { return ''; } })();
  const dateStr = beijingDate();

  const channelLabelZh = opts.channel === 'alpha' ? 'Alpha 预览版（追踪每次提交）' : tag === 'latest' ? '稳定版（Latest）' : `稳定版（${tag}）`;
  const channelLabelEn = opts.channel === 'alpha' ? 'Alpha (every commit)' : tag === 'latest' ? 'Stable (Latest)' : `Stable (${tag})`;
  const updateChannelTag = opts.channel === 'alpha' ? 'alpha' : 'latest';
  const installUrl = `${repoUrl}/releases/download/${updateChannelTag}/autodl-helper.user.js`;
  const assetUrl = `${repoUrl}/releases/download/${tag}/autodl-helper.user.js`;

  const commits = opts.from === 'NONE' ? [] : collectCommits(opts.from, opts.to, repoUrl);
  const changelogLines = commits.length
    ? commits.flatMap(c => [
      `- ${c.subject} ([\`${c.sha}\`](${c.url}))`,
      `  ${c.subject} ([\`${c.sha}\`](${c.url}))`
    ])
    : opts.channel === 'alpha'
      ? [
        '- 暂无领先于 `latest` 的未发布提交，当前构建与最新稳定版保持一致。',
        '  No unreleased changes ahead of `latest`; this build matches the latest stable release.'
      ]
      : [
        `- 初始正式版本 \`${pkg.version}\` 发布，包含全部核心抢卡、实例克隆、个人信息、诊断日志与双语液态玻璃界面功能。`,
        `  Initial stable release \`${pkg.version}\` including GPU monitoring, cloning, Profile, diagnostic logs, and bilingual Liquid Glass UI.`
      ];

  const md = [
    `# ${us.name} v${scriptVersion} / ${us.nameEn} v${scriptVersion}`,
    '',
    `> **发布频道 / Channel:** \`${channelLabelZh}\` · \`${channelLabelEn}\``,
    `> **更新日期 / Date (UTC+8):** \`${dateStr}\` · **提交 / Commit:** [\`${sha}\`](${repoUrl}/commit/${sha})`,
    `>`,
    `> **[一键安装或更新 / One-click Install or Update](${installUrl})**`,
    `> **[当前 Release 文件 / This Release Asset](${assetUrl})**`,
    '',
    '---',
    '',
    '## 更新内容 / Changelog',
    '',
    ...changelogLines,
    '',
    '---',
    '',
    '## 快速安装 / Quick Install',
    '',
    '1. 在 Chrome 或 Edge 安装 [Tampermonkey](https://www.tampermonkey.net/)。',
    '   Install [Tampermonkey](https://www.tampermonkey.net/) in Chrome or Edge.',
    '2. 点击上方「一键安装或更新」并在油猴页面确认安装（后续将自动跟随对应频道更新）。',
    '   Click **One-click Install or Update** above and confirm in Tampermonkey (future updates follow this channel).',
    '3. 打开 [AutoDL 控制台](https://www.autodl.com/console/instance/list) 并刷新页面，点击右下角悬浮球即可打开面板。',
    '   Open the [AutoDL Console](https://www.autodl.com/console/instance/list), refresh, and click the bottom-right floating button.',
    '4. 若未显示悬浮球，请在浏览器扩展页按油猴提示开启「允许用户脚本」或「开发者模式」后刷新。',
    '   If the floating button does not appear, enable **Allow user scripts** or **Developer mode** as prompted, then refresh.',
    '',
    '---',
    '',
    '## 通道说明与注意事项 / Channels & Notes',
    '',
    `- **稳定版通道（\`latest\` / \`{版本号}\`）**：自动更新地址指向 [\`latest\`](${repoUrl}/releases/download/latest/autodl-helper.user.js)，仅随正式版本号更新，适合日常使用。`,
    `  **Stable channel (\`latest\` / \`{version}\`):** Update URL points to [\`latest\`](${repoUrl}/releases/download/latest/autodl-helper.user.js) and updates only on formal releases.`,
    `- **预览版通道（\`alpha\`）**：自动更新地址指向 [\`alpha\`](${repoUrl}/releases/download/alpha/autodl-helper.user.js)，随每次 \`main\` 分支提交自动构建，面板顶部附带 \`alpha\` 标识。`,
    `  **Alpha channel (\`alpha\`):** Update URL points to [\`alpha\`](${repoUrl}/releases/download/alpha/autodl-helper.user.js), rebuilt on every push to \`main\` with an \`alpha\` badge in the panel header.`,
    '- **计费提醒**：点击运行即授权按 AutoDL 平台规则计费；取消或暂停任务不会关闭或释放已经创建的实例。',
    '  **Billing notice:** Running a task authorizes standard AutoDL billing; pausing or cancelling does not shut down or delete created instances.',
    `- **问题反馈**：前往 [GitHub 仓库](${repoUrl}) 或 [Issues](${repoUrl}/issues) 提交反馈。`,
    `  **Feedback:** Visit [GitHub](${repoUrl}) or open an issue on [Issues](${repoUrl}/issues).`,
    ''
  ].join('\n');

  if (opts.out) {
    fs.mkdirSync(path.dirname(path.resolve(ROOT, opts.out)), { recursive: true });
    fs.writeFileSync(path.resolve(ROOT, opts.out), md, 'utf8');
    console.log(`Generated ${opts.out} (${commits.length} commit(s))`);
  } else {
    process.stdout.write(md);
  }
}

main();
