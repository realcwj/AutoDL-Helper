<h1 align="center">AutoDL Helper</h1>

<p align="center">Tampermonkey userscript for standard <a href="https://www.autodl.com/">AutoDL</a> container instances.<br />
Multi-instance GPU startup, filtered instance creation, cloning, and live GPU ranking.</p>

<p align="center">
  <a href="https://github.com/realcwj/AutoDL-Helper/releases/tag/latest"><img src="https://img.shields.io/badge/version-1.4.3-2563eb?style=flat-square" alt="version"></a>
  <a href="https://github.com/realcwj/AutoDL-Helper/releases/tag/alpha"><img src="https://img.shields.io/badge/channel-alpha-d97706?style=flat-square" alt="alpha"></a>
  <a href="https://www.tampermonkey.net/"><img src="https://img.shields.io/badge/Tampermonkey-userscript-334155?style=flat-square" alt="Tampermonkey"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MITNC--1.1-475569?style=flat-square" alt="MITNC-1.1 license"></a>
</p>

<p align="center"><a href="README.md">简体中文</a> · <b>English</b> · <a href="https://github.com/realcwj/AutoDL-Helper/releases">Releases</a> · <a href="https://github.com/realcwj/AutoDL-Helper/issues">Issues</a></p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/realcwj/AutoDL-Helper/main/docs/images/ranking-en-dark.webp">
  <img src="https://raw.githubusercontent.com/realcwj/AutoDL-Helper/main/docs/images/ranking-en-light.webp" width="100%" alt="AutoDL Helper Ranking and live market stock panel">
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
> Running a task authorizes automatic instance operations under standard AutoDL pay-as-you-go billing rules. Instances continue incurring charges after a task succeeds; **pausing or cancelling a task does not shut down or release an already created instance**.

## Screenshots

<table>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/realcwj/AutoDL-Helper/main/docs/images/create-dark.webp">
        <img src="https://raw.githubusercontent.com/realcwj/AutoDL-Helper/main/docs/images/create-light.webp" alt="Create task wizard with progressive steps and drag reordering">
      </picture>
      <br />
      <b>Create task</b><br />
      Reveals Regions → GPUs → Image → Specs &amp; filters step by step, with horizontal drag reordering for priority.
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/realcwj/AutoDL-Helper/main/docs/images/tasks-dark.webp">
        <img src="https://raw.githubusercontent.com/realcwj/AutoDL-Helper/main/docs/images/tasks-light.webp" alt="My tasks with categorized spec cards and run controls">
      </picture>
      <br />
      <b>My tasks</b><br />
      Tasks start Ready and support 1–99 repeat runs, Pause, Run again, Delete, and read-only reconciliation.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/realcwj/AutoDL-Helper/main/docs/images/settings-dark.webp">
        <img src="https://raw.githubusercontent.com/realcwj/AutoDL-Helper/main/docs/images/settings-light.webp" alt="Settings with auto-save, language, theme, and debug mode">
      </picture>
      <br />
      <b>Settings</b><br />
      Auto-saves every change, with language and light/dark theme controls, dry-run mode, JSON config backup, and update checks.
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/realcwj/AutoDL-Helper/main/docs/images/logs-dark.webp">
        <img src="https://raw.githubusercontent.com/realcwj/AutoDL-Helper/main/docs/images/logs-light.webp" alt="Diagnostic logs with summary metrics and export">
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
        <li>Sign in to the <a href="https://www.autodl.com/console/instance/list">AutoDL console</a>, refresh, and click the circular floating button in the bottom-right corner.</li>
      </ol>
    </td>
    <td width="136" align="center" valign="middle">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/realcwj/AutoDL-Helper/main/docs/images/fab-dark.webp">
        <img src="https://raw.githubusercontent.com/realcwj/AutoDL-Helper/main/docs/images/fab-light.webp" width="96" alt="Collapsed circular floating button">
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

The panel includes 7 tabs (defaulting to **Profile**):

| Tab | Summary |
| :--- | :--- |
| **Profile** | Fixed-layout overview of Available / Frozen / Voucher balance, coupons, account info, membership & verification (identity, student, enterprise), and quotas; unauthenticated sessions show a sign-in prompt |
| **My tasks** | Categorized spec cards with static short IDs; supports **Run** (dropdown stepper for 1–99 repeat runs, default `2×`), **Pause**, **Run again**, **Delete**, and read-only timeout reconciliation |
| **Create task** | Switches between **New instance** (default) and **Start existing** (includes instance cloning) |
| **Ranking** | Loads [`data/gpu-ranking.json`](data/gpu-ranking.json) on entry and aggregates live market stock, aligned FP16 / FP32 compute bars, hourly pay-as-you-go pricing (auto-selecting Member or List price), and strictly bookable idle counts |
| **MCP** | Reserved tab (coming soon) |
| **Settings** | Monitoring interval, notifications, language, appearance, debug mode, JSON config import/export/reset, and version checks |
| **Logs** | Summary metric cards, keyword search, counted category filters, date grouping, inline JSON details, and redacted diagnostic export |

### Key Workflows

- **New instance**: `1 Regions` → `2 GPUs` → `3 Image` (cascading pill chips: Framework → Version → Python → CUDA, plus private images) → `4 Specs & filters` (GPU count, RAM, CPU, hourly price range, and drivers derived dynamically from live hosts). Adding/removing regions or same-architecture GPUs updates downstream lists in place.
- **Start existing & clone**: Supports multi-select; No-GPU instances shut down before GPU startup. Clone mode shuts down the source instance first and copies both system and data disks to another host in the same region while keeping the source.
- **Ranking & live stock**: Uses hourly pay-as-you-go pricing only (ignores daily/weekly/monthly SKUs). Live GPUs absent from the ladder float to the top; ladder entries without active listings are hidden. **Live stock** is off by default and polls at the monitoring interval only while open on the Ranking tab.
- **Reconciliation & recovery**: Verifies discounted per-GPU quotes via `/api/v1/order/price/preview` before ordering. Uncertain create responses preserve `intent` and reconcile read-only by unique marker name after refreshes. Keep the browser running and the computer awake.

## Settings & Notifications

| Setting | Description |
| :--- | :--- |
| **Monitoring** | Global polling interval (minimum `5s`, default `10s`) shared by tasks and Ranking live stock |
| **Notifications** | Independent toggles for Sound alert and Desktop notifications (enabled by default); **Test notification** verifies alerts and unlocks audio. Open-panel alerts glide into **Logs**; collapsed alerts stack above the floating button |
| **Language / Appearance** | Support **Browser default** or manual override (`简体中文` / `English`, `Light` / `Dark`), auto-saved and synced across tabs |
| **Debug mode** | Read-only checks that skip power, create, clone, and retry writes and simulate success; pair with **Simulate stock** to bypass stock and quote waiting during testing |
| **Configuration** | Auto-saves every change; JSON export/import omits credentials and protects active/reconciling tasks; Reset config restores defaults while keeping reconciling tasks |
| **Version & updates** | Checks the active channel's `version.json` silently on load; updates show a bubble while collapsed and a red dot on the header version pill while open, with a reload confirmation modal after clicking update or switching channels |

> [!TIP]
> Enable **Settings → Debug mode** (and optionally **Simulate stock**) before testing new tasks or notification flows to avoid placing billable orders.

## Permissions & Privacy

- `GM_xmlhttpRequest` and `@connect` (`github.com`, `raw.githubusercontent.com`, `release-assets.githubusercontent.com`, `objects.githubusercontent.com`) are used strictly for read-only fetches of Release `version.json` manifests and `data/gpu-ranking.json` on `main`.
- AutoDL login tokens are never persisted; config exports exclude credentials, and diagnostic log exports redact sensitive fields and mask account IDs automatically.

## Development & Build

```text
├── .github/workflows/release.yml   # Automated test, build, and release on push to main
├── data/gpu-ranking.json           # GPU ladder manifest (mapping, tier, info, rank, metrics)
├── docs/images/                    # Light and dark README screenshots
├── scripts/
│   ├── build.mjs                   # Zero-dependency bundler (outputs dist/autodl-helper.user.js)
│   ├── release-notes.mjs           # Release notes generator
│   └── version-manifest.mjs        # latest / alpha version.json generator
├── src/
│   ├── config/                     # Build constants and bilingual i18n
│   ├── core/                       # Engine, API, filters, ranking, logger, settings, profile
│   ├── runtime/                    # Storage, Web Locks, notifications, and polling loop
│   └── ui/                         # Styles, icons, shell, and 7 tab views
└── tests/core.test.cjs             # Core logic, ranking aggregation, and regression unit tests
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
