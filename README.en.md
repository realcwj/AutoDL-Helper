<h1 align="center">AutoDL Helper</h1>

<p align="center">Tampermonkey userscript for standard <a href="https://www.autodl.com/">AutoDL</a> container instances.<br />
WeChat QR sign-in, filtered instance creation, full instance management, and live GPU ranking.</p>

<p align="center">
  <a href="https://github.com/realcwj/AutoDL-Helper/releases/tag/latest"><img src="https://img.shields.io/badge/version-1.6.0-2563eb?style=flat-square" alt="version"></a>
  <a href="https://github.com/realcwj/AutoDL-Helper/releases/tag/alpha"><img src="https://img.shields.io/badge/channel-alpha-d97706?style=flat-square" alt="alpha"></a>
  <a href="https://greasyfork.org/zh-CN/scripts/612945-autodl-%E5%8A%A9%E6%89%8B"><img src="https://img.shields.io/badge/Tampermonkey-userscript-334155?style=flat-square" alt="Tampermonkey"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MITNC--1.1-475569?style=flat-square" alt="MITNC-1.1 license"></a>
</p>

<p align="center"><a href="README.md">简体中文</a> · <b>English</b> · <a href="https://github.com/realcwj/AutoDL-Helper/releases">Releases</a> · <a href="https://github.com/realcwj/AutoDL-Helper/issues">Issues</a></p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/ranking-en-dark.webp">
  <img src="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/ranking-en-light.webp" width="100%" alt="AutoDL Helper Ranking and live market stock panel">
</picture>

<div align="center">

### Download

| Channel | Greasy Fork | GitHub direct | Update cadence | Best for |
| :--- | :--- | :--- | :--- | :--- |
| **Stable (recommended)** | [Install](https://greasyfork.org/zh-CN/scripts/612945-autodl-%E5%8A%A9%E6%89%8B) | [autodl-helper.user.js](https://github.com/realcwj/AutoDL-Helper/releases/download/latest/autodl-helper.user.js) | Formal version releases only | Daily use |
| **Alpha preview** | [Install](https://greasyfork.org/zh-CN/scripts/612946-autodl-%E5%8A%A9%E6%89%8B) | [autodl-helper.user.js](https://github.com/realcwj/AutoDL-Helper/releases/download/alpha/autodl-helper.user.js) | Rebuilt on every push to `main` | Early testing |

`@updateURL` and `@downloadURL` stay pinned to the channel you installed (Greasy Fork also tracks updates automatically).

</div>

> [!IMPORTANT]
> Running a task or confirming a change in **Instances** authorizes automatic instance operations under standard AutoDL pay-as-you-go billing rules. Instances continue incurring charges after a task succeeds; **pausing or cancelling a task does not shut down or release an already created instance**.

## Screenshots

<table>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/instances-dark.webp">
        <img src="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/instances-light.webp" alt="Instances tab with tabbed drawer and SSH key management">
      </picture>
      <br />
      <b>Instances</b><br />
      Compact single-row search and status filter, 3-tab detail drawer (Connect &amp; Services / Monitor &amp; Schedule / Advanced Ops), and an SSH Keys sub-tab.
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/create-dark.webp">
        <img src="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/create-light.webp" alt="Create task wizard with progressive steps and drag reordering">
      </picture>
      <br />
      <b>Create task</b><br />
      Reveals Regions → GPUs → Image (official/private/community/app) → Specs &amp; filters step by step, with drag reordering for priority.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/tasks-dark.webp">
        <img src="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/tasks-light.webp" alt="My tasks with categorized spec cards and run controls">
      </picture>
      <br />
      <b>My tasks</b><br />
      New tasks start Ready with 1–99 repeat runs, Pause, Edit, Delete, and read-only reconciliation; start/clone tasks from Instances auto-remove on success.
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/login-dark.webp">
        <img src="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/login-light.webp" alt="WeChat QR sign-in with decoded login link copy">
      </picture>
      <br />
      <b>WeChat QR sign-in</b><br />
      Fetches a login QR code and polls status automatically when signed out, with refresh and one-click copying of the decoded WeChat login link.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/settings-dark.webp">
        <img src="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/settings-light.webp" alt="Settings with auto-save, language, theme, and debug mode">
      </picture>
      <br />
      <b>Settings</b><br />
      Auto-saves every change, with language and light/dark theme controls, dry-run mode (with mock stock/instances), JSON backup, and update checks.
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/logs-dark.webp">
        <img src="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/logs-light.webp" alt="Diagnostic logs with summary metrics and export">
      </picture>
      <br />
      <b>Logs</b><br />
      Tracks API latency, filter diagnostics, and JS heap usage with search, category filters, inline JSON details, and redacted export.
    </td>
  </tr>
</table>

<sub>Feature screenshots above show the Chinese UI; the full interface switches between Chinese and English automatically or under Settings → Language.</sub>

## Install

<table>
  <tr>
    <td valign="middle">
      <ol>
        <li>Install <a href="https://www.tampermonkey.net/">Tampermonkey</a> in Chrome or Edge.</li>
        <li>Click a Greasy Fork or GitHub direct link in the table above and confirm installation in Tampermonkey.</li>
        <li>Open the <a href="https://www.autodl.com/console/instance/list">AutoDL console</a>, refresh, and click the circular floating button in the bottom-right corner.</li>
      </ol>
    </td>
    <td width="136" align="center" valign="middle">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/fab-dark.webp">
        <img src="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/fab-light.webp" width="96" alt="Collapsed circular floating button">
      </picture>
      <br />
      <sub>Collapsed button</sub>
    </td>
  </tr>
</table>

<details>
<summary>Install or visibility troubleshooting</summary>

- **Clicking the link shows raw source code**: copy all of it → Tampermonkey dashboard → create a new script → replace the default content → press **Ctrl+S**. To update an existing install, edit its original entry.
- **Floating button does not appear**: enable **Allow user scripts** or **Developer mode** in your browser's extensions page as prompted by Tampermonkey, then refresh.

</details>

## Features

The panel includes 8 tabs (defaulting to **Profile**):

| Tab | Summary |
| :--- | :--- |
| **Profile** | Shows balance, coupons, account info, membership, verifications, quotas, and sign-out when logged in; shows WeChat QR sign-in (with decoded link copy) and official site login when logged out |
| **My tasks** | Categorized spec cards with static short IDs; supports **Run** (dropdown stepper for 1–99 repeat runs, default `2×`), **Pause**, **Run again**, **Edit**, **Delete**, and read-only timeout reconciliation; start, restart, and clone tasks queued from **Instances** auto-remove on success |
| **Create task** | Focused on creating new pay-as-you-go instances with dynamic live filters and prefill links from **Ranking** |
| **Instances** | Two sub-tabs (**Instance list** and **SSH keys**) covering power actions, No-GPU start, shutdown-then-start restart, clone, SSH &amp; service links, monitoring, timed shutdown, 7 advanced ops, instance release, and SSH key CRUD/copy |
| **Ranking** | Loads [`data/gpu-ranking.json`](data/gpu-ranking.json) (with jsDelivr CDN fallback) and aggregates live market stock, aligned FP16 / FP32 bars, hourly pay-as-you-go pricing (auto-selecting Member or List price), and strictly bookable idle counts |
| **MCP** | Reserved tab (coming soon) |
| **Settings** | Monitoring interval, notifications, language, appearance, dry-run mode (with simulated stock &amp; mock instances), JSON import/export/reset, and version checks |
| **Logs** | Summary metric cards, keyword search, counted category filters, date grouping, inline JSON details, and redacted diagnostic export |

### Key Workflows

- **New instance**: `1 Regions` → `2 GPUs` → `3 Image` (cascading pill chips: Framework → Version → Python → CUDA, plus private, community, and app images) → `4 Specs & filters` (GPU count, RAM, CPU, hourly price range, and drivers derived dynamically from live hosts). Adding/removing regions or same-architecture GPUs updates downstream lists in place.
- **Instances & SSH keys**:
  - KPI strip summarizes total, running, shutdown, and current hourly spend; single-row search and status filters (All / Running / Stopped); auto-polls while instances are transitioning and skips re-rendering while an input inside the view is focused.
  - Card actions: **Start**, **Stop**, **No-GPU start**, **Restart** (shuts down first then queues GPU startup), **Clone** (expands target region/GPU/spec filters and queues a clone task), and **Rename**.
  - Expanded drawer organized into 3 tabs: **Connect & Services** (SSH command/password reveal, copy, password update, `JupyterLab` and `AutoPanel` links), **Monitor & Schedule** (GPU/VRAM/CPU/RAM metrics and timed shutdown set/clear), and **Advanced Ops** (Save image, Change image, Reset system, Disk resize, Change config, Billing switch, Cross-instance copy, and Release instance; shutdown-only actions disable automatically with precondition tooltips).
  - **SSH keys** sub-tab supports listing (`n / 10`), adding, copying, and deleting public keys.
- **Ranking & Create shortcut**: Uses hourly pay-as-you-go pricing only. Live GPUs absent from the ladder float to the top; ladder entries without active listings are hidden; tier colors follow rank order dynamically; missing/zero host totals clamp to at least the idle count. Clicking **Create** on a region row prefills **Create task**. **Live stock** is off by default and polls only while open on Ranking.
- **Confirmation dialogs & recovery**: Stop, Release, Sign out, Delete key, and billing/image changes use a unified in-panel confirmation modal (`Escape` cancels). Create tasks verify discounted per-GPU quotes via `/api/v1/order/price/preview` before ordering; uncertain responses preserve `intent` and reconcile read-only after refreshes. Keep the browser running and the computer awake.

## Settings & Notifications

| Setting | Description |
| :--- | :--- |
| **Monitoring** | Global polling interval (minimum `5s`, default `10s`) shared by tasks, transitioning instances, and Ranking live stock |
| **Notifications** | Independent toggles for Sound alert and Desktop notifications (enabled by default); **Test notification** verifies alerts and unlocks audio. Open-panel alerts glide into **Logs**; collapsed alerts stack above the floating button |
| **Language / Appearance** | Support **Browser default** or manual override (`简体中文` / `English`, `Light` / `Dark`), auto-saved and synced across tabs |
| **Debug mode** | Read-only checks that skip power, create, clone, edit, and release writes and simulate success; pair with **Simulate stock** (bypass stock/quote waiting) and **Mock instances** (sample stopped/no-GPU/running cards for dry-run testing) |
| **Configuration** | Auto-saves every change; JSON export/import omits credentials and protects active/reconciling tasks; Reset config restores defaults while keeping reconciling tasks |
| **Version & updates** | Checks the active channel's `version.json` silently on load; updates show a bubble while collapsed and a red dot on the header version pill while open, with a reload confirmation modal after clicking update or switching channels |

> [!TIP]
> Enable **Settings → Debug mode** (and optionally **Simulate stock** and **Mock instances**) before testing new tasks or instance actions to avoid placing billable orders.

## Permissions & Privacy

- `GM_xmlhttpRequest` and `@connect` (`github.com`, `raw.githubusercontent.com`, `cdn.jsdelivr.net`, `release-assets.githubusercontent.com`, `objects.githubusercontent.com`) are used strictly for read-only fetches of Release `version.json` manifests and `data/gpu-ranking.json` on `main`.
- AutoDL login tokens are never persisted; decoded WeChat login links are handled strictly in memory and never logged; config exports exclude credentials, and diagnostic log exports redact sensitive fields and mask account IDs automatically.

## Development & Build

```text
├── .github/workflows/release.yml   # Automated test, build, and release on push to main
├── data/gpu-ranking.json           # GPU ladder manifest (mapping, tier, info, rank, metrics)
├── docs/images/                    # Light and dark rounded README screenshots (18 WebP files)
├── scripts/
│   ├── build.mjs                   # Zero-dependency bundler (outputs dist/autodl-helper.user.js)
│   ├── release-notes.mjs           # Release notes generator
│   └── version-manifest.mjs        # latest / alpha version.json generator
├── src/
│   ├── config/                     # Build constants and bilingual i18n (2 modules)
│   ├── core/                       # Engine, API, filters, ranking, instances, logger, settings, profile (11 modules)
│   ├── runtime/                    # Storage, Web Locks, notifications, and polling loop (1 module)
│   └── ui/                         # Styles, icons, shell, and 8 tab views (14 modules)
└── tests/core.test.cjs             # Core logic, instance ops, ranking aggregation, and regression tests
```

```bash
npm run build        # Build stable channel (update URL -> latest)
npm run build:alpha  # Build alpha channel (update URL -> alpha, auto-syncs to remote seq + 1)
npm run check        # Build and run syntax check
npm test             # Build and run all unit tests
```

On push to `main`, GitHub Actions publishes automatically based on `package.json`:

- **Version increased**: publishes `{version}` → `alpha` (`<nextPatch>-alpha.1`, seeded with stable changelog) → `latest`.
- **Version unchanged**: updates `alpha` and `alpha/version.json` in place with one entry per commit.

`latest/version.json` tracks stable releases only; `alpha/version.json` tracks alpha builds only.

## Feedback & Acknowledgements

- Report bugs or suggestions on [GitHub Issues](https://github.com/realcwj/AutoDL-Helper/issues).
- Based on [JuntaoTang/AutoDL-GPU-Catcher](https://github.com/JuntaoTang/AutoDL-GPU-Catcher), which references [Fo-OLLL/autodl-card-helper](https://github.com/Fo-OLLL/autodl-card-helper). Thanks to the original authors for their open-source work.
