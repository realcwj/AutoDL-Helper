<h1 align="center">AutoDL Helper</h1>

<p align="center"><b>Tampermonkey userscript + Docker Web UI + Native MCP Server</b> for standard <a href="https://www.autodl.com/">AutoDL</a> container instances.<br />
WeChat QR sign-in, 24/7 server-side monitoring, full instance lifecycle management, live GPU ranking, and <code>56</code> native MCP tools for AI agents.</p>

<p align="center">
  <a href="https://github.com/realcwj/AutoDL-Helper/releases/tag/latest"><img src="https://img.shields.io/badge/version-2.0.0-2563eb?style=flat-square" alt="version"></a>
  <a href="https://github.com/realcwj/AutoDL-Helper/releases/tag/alpha"><img src="https://img.shields.io/badge/channel-alpha-d97706?style=flat-square" alt="alpha"></a>
  <a href="https://github.com/realcwj/AutoDL-Helper/pkgs/container/autodl-helper"><img src="https://img.shields.io/badge/Docker-GHCR%20multi--arch-0ea5e9?style=flat-square" alt="Docker GHCR"></a>
  <a href="https://greasyfork.org/zh-CN/scripts/612945-autodl-%E5%8A%A9%E6%89%8B"><img src="https://img.shields.io/badge/Tampermonkey-userscript-334155?style=flat-square" alt="Tampermonkey"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MITNC--1.1-475569?style=flat-square" alt="MITNC-1.1 license"></a>
</p>

<p align="center"><a href="README.md">简体中文</a> · <b>English</b> · <a href="https://github.com/realcwj/AutoDL-Helper/releases">Releases</a> · <a href="https://github.com/realcwj/AutoDL-Helper/pkgs/container/autodl-helper">Docker Packages</a> · <a href="https://github.com/realcwj/AutoDL-Helper/issues">Issues</a></p>

> [!TIP]
> **"Grab me an RTX 5090 on AutoDL, run my job, and delete the instance when it finishes."**
>
> **AutoDL Helper ships a native Streamable HTTP MCP server**: AI agents discover live stock and quotes step by step, queue 24/7 server-side monitors, wake up immediately via event-driven waiting to receive direct SSH credentials, and safely release the instance afterward—fast, reliable, and light on tokens.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/ranking-en-dark.webp">
  <img src="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/ranking-en-light.webp" width="100%" alt="AutoDL Helper Ranking and live market stock panel">
</picture>

## Highlights

| Highlight | Details |
| :--- | :--- |
| **Native Streamable HTTP MCP** | `56` typed tools + `4` workflow prompt templates ready for any MCP-compatible AI agent |
| **24/7 server-side monitoring** | Runs independently in Docker with persistent state and read-only intent reconciliation |
| **Progressive builder &amp; instant wakeup** | `autodl_task_wizard` discovers specs &amp; live quotes step by step; `autodl_wait_for_task` wakes immediately when capacity arrives |
| **Direct SSH &amp; full lifecycle ops** | Returns SSH command, root password, and JupyterLab / AutoPanel URLs plus start, clone, resize, reimage, transfer, and release |
| **Scoped permissions &amp; safety guards** | Mandatory Bearer token, read/write dual switches, required `confirmUuid` on release, running-source clone warning, and dry-run mode |

## Quick Start

Two deployment options share the exact same UI and core engine:

### Option 1: Self-Hosted Docker (Web UI + Native MCP, recommended)

Multi-architecture images for `linux/amd64` and `linux/arm64`.

Create `docker-compose.yml` and run `docker compose up -d`:

```yaml
services:
  autodl-helper:
    image: ghcr.io/realcwj/autodl-helper:latest
    container_name: autodl-helper
    restart: unless-stopped
    ports:
      - "11451:11451"
    environment:
      - HOST=0.0.0.0
      - PORT=11451
      - DATA_DIR=/data
      # Optional: preset Web UI admin credentials (omit for first-time browser setup)
      # - ADMIN_USERNAME=admin
      # - ADMIN_PASSWORD=change-me-strong-password
      # Optional: disable Web UI login on trusted localhost only (MCP Bearer token stays mandatory)
      # - AUTH_DISABLED=1
    volumes:
      - ./data:/data
```

<table>
  <tr>
    <td valign="middle">
      <ol>
        <li>Open <code>http://your-server:11451/</code> and complete first-time admin setup (the top-right <code>中 / EN</code> toggle syncs straight into Settings).</li>
        <li>Open <b>Profile</b> and sign in to AutoDL via WeChat QR scan (sessions and task queues persist under <code>./data</code>).</li>
        <li>Open <b>MCP</b>, enable the server, and copy the pre-filled <b>Agent config</b> (with your Bearer token). Enable <b>Allow write &amp; sensitive ops</b> only when your agent needs writes or SSH credentials.</li>
      </ol>
      <p><b>Image tags</b>: <code>alpha</code> (updated in place on every push to <code>main</code>), plus <code>latest</code> and <code>&lt;version&gt;</code> on formal releases.</p>
    </td>
    <td width="300" align="center" valign="middle">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/web-login-dark.webp">
        <img src="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/web-login-light.webp" width="276" alt="Docker Web UI admin login screen with language toggle">
      </picture>
      <br />
      <sub>Web admin login (Chinese UI shown; toggleable)</sub>
    </td>
  </tr>
</table>

### Option 2: Tampermonkey Userscript (Browser Only)

Lightweight option if you only need the AutoDL console overlay. Keeps every AutoDL feature; its **MCP** tab shows a prompt pointing to the Docker edition.

| Channel | Greasy Fork | GitHub direct | Update cadence | Best for |
| :--- | :--- | :--- | :--- | :--- |
| **Stable (recommended)** | [Install](https://greasyfork.org/zh-CN/scripts/612945-autodl-%E5%8A%A9%E6%89%8B) | [autodl-helper.user.js](https://github.com/realcwj/AutoDL-Helper/releases/download/latest/autodl-helper.user.js) | Formal version releases only | Daily use |
| **Alpha preview** | [Install](https://greasyfork.org/zh-CN/scripts/612946-autodl-%E5%8A%A9%E6%89%8B) | [autodl-helper.user.js](https://github.com/realcwj/AutoDL-Helper/releases/download/alpha/autodl-helper.user.js) | Rebuilt on every push to `main` | Early testing |

<table>
  <tr>
    <td valign="middle">
      <ol>
        <li>Install <a href="https://www.tampermonkey.net/">Tampermonkey</a> in Chrome or Edge.</li>
        <li>Click a Greasy Fork or GitHub direct link above and confirm installation (<code>@updateURL</code> / <code>@downloadURL</code> track the matching channel).</li>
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
<summary>Userscript install or visibility troubleshooting</summary>

- **Clicking the link shows raw source code**: copy all of it → Tampermonkey dashboard → create a new script → replace the default content → press **Ctrl+S**. To update an existing install, edit its original entry.
- **Floating button does not appear**: enable **Allow user scripts** or **Developer mode** in your browser's extensions page as prompted by Tampermonkey, then refresh.

</details>

> [!IMPORTANT]
> Running a task, confirming a change in **Instances**, or enabling **Allow write &amp; sensitive ops** for MCP authorizes automatic operations under standard AutoDL pay-as-you-go billing. Instances continue incurring charges after a task succeeds; **pausing or cancelling a task does not shut down or release an already created instance**.

## Native MCP Server

The Docker edition exposes `/mcp` over Streamable HTTP with **`56` tools (`26` read-only + `30` write/sensitive)**, **`4` workflow prompt templates** (`prompts/list` &amp; `prompts/get`), and server-level **`initialize.instructions`**:

- **Auth &amp; permissions**: mandatory `Authorization: Bearer <TOKEN>` (viewable, copyable, and rotatable in the Web UI). Read-only mode is on by default; **Allow write &amp; sensitive ops** gates all writes plus `autodl_get_instance_access` (which never writes passwords/tokens to audit logs).
- **Progressive discovery**: agents never have to guess deeply nested payloads in one shot.
  - `autodl_task_wizard`: 4-step builder (`regions → GPUs → 4 image types → live specs, quote, and createTaskArgs`) with explicit `inStock`, `quoteError`, and `suggestedMaxGpuPriceYuan`.
  - `autodl_clone_options` / `autodl_instance_image_options`: inspect compatibility and preconditions before mutating.
- **Instant scheduling &amp; event-driven waiting**:
  - Submitting create/run/start/clone tasks wakes the background engine immediately, continuing 24/7 even with no browser open.
  - `autodl_wait_for_task` wakes instantly via state listeners without burning tokens on polling, including multi-run `round_completed` responses and auto-removed start/clone tasks.
- **Direct SSH first**: `autodl_get_instance_access` returns `ssh_command`, `root_password`, and JupyterLab/AutoPanel URLs directly. Agents are instructed **not** to generate/upload SSH public keys (`autodl_add_ssh_key`) unless passwordless login is explicitly requested.
- **Built-in safety guards**: canonical task deduplication, actionable pause-before-edit error, automatic-power-off warning when cloning running source instances, automatic `init` after `autodl_change_image`, cross-region file-transfer check, idempotent `alreadyShutdown` stop response, and mandatory `confirmUuid` on `autodl_release_instance`.
- **Login &amp; context efficiency**: `autodl_login_qr` supports `waitSeconds` (`0–120s`) to complete right after scanning; `autodl_ranking` defaults to `limit: 15` with `truncated` metadata to keep responses compact.
- **Workflow templates**: `create_and_run_gpu`, `clone_instance`, `instance_maintenance`, and `release_instance_safely`.

```json
{
  "mcpServers": {
    "autodl": {
      "url": "https://your-server.example/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_MCP_BEARER_TOKEN"
      }
    }
  }
}
```

### MCP Console Preview

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/mcp-tools-en-dark.webp">
  <img src="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/mcp-tools-en-light.webp" width="100%" alt="MCP Tools inspector — 56 tools with filters, parameter table, and highlighted JSON Schema">
</picture>

<br />

<table>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/mcp-access-dark.webp">
        <img src="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/mcp-access-light.webp" alt="MCP Setup tab — dual switches, Bearer token, and client snippet">
      </picture>
      <br />
      <b>Setup &amp; permissions</b><br />
      Dual switches, masked endpoint/token controls, one-click reset, and copyable client JSON snippet.
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/mcp-workflows-dark.webp">
        <img src="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/mcp-workflows-light.webp" alt="MCP Workflows tab — 4 prompt templates and server instructions">
      </picture>
      <br />
      <b>Workflows (5)</b><br />
      Inspect all 4 built-in prompt templates alongside the <code>initialize.instructions</code> sent to agents.
    </td>
  </tr>
</table>

<sub>MCP Setup &amp; Workflows screenshots above show the Chinese UI; the full interface switches between Chinese and English automatically or under Settings → Language.</sub>

## More Screenshots

<table>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/instances-dark.webp">
        <img src="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/instances-light.webp" alt="Instances tab with tabbed drawer and SSH key management">
      </picture>
      <br />
      <b>Instances</b><br />
      Compact single-row search and status filter, 3-tab detail drawer (Connect &amp; URLs / Usage &amp; timer / Advanced), and an SSH Keys sub-tab.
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

## Features

The panel includes 8 tabs (defaulting to **Profile**):

| Tab | Summary |
| :--- | :--- |
| **Profile** | Shows balance, coupons, account info, membership, verifications, quotas, and sign-out when logged in; shows WeChat QR sign-in (with decoded link copy) and official site login when logged out |
| **My tasks** | Categorized spec cards with static short IDs; supports **Run** (dropdown stepper for 1–99 repeat runs, default `2×`), **Pause**, **Run again**, **Edit**, **Delete**, and read-only timeout reconciliation; start, restart, and clone tasks queued from **Instances** auto-remove on success |
| **Create task** | Focused on creating new pay-as-you-go instances with dynamic live filters and prefill links from **Ranking** |
| **Instances** | Two sub-tabs (**Instance list** and **SSH keys**) covering power actions, No-GPU start, shutdown-then-start restart, clone, SSH &amp; service links, monitoring, timed shutdown, 7 advanced ops, instance release, and SSH key CRUD/copy |
| **Ranking** | Loads [`data/gpu-ranking.json`](data/gpu-ranking.json) (with jsDelivr CDN fallback) and aggregates live market stock, aligned FP16 / FP32 bars, hourly pay-as-you-go pricing (auto-selecting Member or List price), and strictly bookable idle counts |
| **MCP** | Full **Setup / Tools (56) / Workflows (5)** console on Docker; shows a Docker deployment notice in the userscript |
| **Settings** | Monitoring interval, notifications, language, appearance, dry-run mode (with simulated stock &amp; mock instances), JSON import/export/reset, and version checks |
| **Logs** | Summary metric cards, keyword search, counted category filters, date grouping, inline JSON details, and redacted diagnostic export |

### Key Workflows

- **New instance**: `1 Regions` → `2 GPUs` → `3 Image` (cascading pill chips: Framework → Version → Python → CUDA, plus private, community, and app images) → `4 Specs & filters` (GPU count, RAM, CPU, hourly price range, and drivers derived dynamically from live hosts). Adding/removing regions or same-architecture GPUs updates downstream lists in place.
- **Instances & SSH keys**:
  - KPI strip summarizes total, running, shutdown, and current hourly spend; single-row search and status filters (All / Running / Stopped); auto-polls while instances are transitioning and skips re-rendering while an input inside the view is focused.
  - Card actions: **Start**, **Stop**, **No-GPU start**, **Restart** (shuts down first then queues GPU startup), **Clone** (expands target region/GPU/spec filters and queues a clone task), and **Rename**.
  - Expanded drawer organized into 3 tabs: **Connect & URLs** (SSH command/password reveal, copy, password update, `JupyterLab` and `AutoPanel` links), **Usage & timer** (GPU/VRAM/CPU/RAM metrics and timed shutdown set/clear), and **Advanced** (Save image, Change image, Reset system, Disk resize, Change config, Billing switch, Cross-instance copy, and Release instance; shutdown-only actions disable automatically with precondition tooltips).
  - **SSH keys** sub-tab supports listing (`n / 10`), adding, copying, and deleting public keys.
- **Ranking & Create shortcut**: Uses hourly pay-as-you-go pricing only. Live GPUs absent from the ladder float to the top; ladder entries without active listings are hidden; tier colors follow rank order dynamically; missing/zero host totals clamp to at least the idle count. Clicking **Create** on a region row prefills **Create task**. **Live stock** is off by default and polls only while open on Ranking.
- **Confirmation dialogs & recovery**: Stop, Release, Sign out, Delete key, MCP token reset, mutation-switch enablement, and billing/image changes use a unified in-panel confirmation modal (`Escape` cancels). Create tasks verify discounted per-GPU quotes via `/api/v1/order/price/preview` before ordering; uncertain responses preserve `intent` and reconcile read-only across refreshes or container restarts.

## Settings & Notifications

| Setting | Description |
| :--- | :--- |
| **Monitoring** | Global polling interval (minimum `5s`, default `10s`) shared by tasks, transitioning instances, and Ranking live stock |
| **Notifications** | Independent toggles for Sound alert and Desktop notifications (enabled by default); Web UI requests browser notification permission on enable and **Test notification** verifies alerts and unlocks audio |
| **Language / Appearance** | Support **Browser default** or manual override (`简体中文` / `English`, `Light` / `Dark`), auto-saved; picking a language on the Web login/setup card syncs straight into Settings |
| **Debug mode** | Read-only checks that skip power, create, clone, edit, and release writes and simulate success (applies to both Web UI and MCP); pair with **Simulate stock** and **Simulate instances** |
| **Configuration** | Auto-saves every change; JSON export/import omits credentials and protects active/reconciling tasks; Reset config restores defaults while keeping reconciling tasks |
| **Version & updates** | Checks the active channel's `version.json` silently on load; Docker deployments update by pulling the matching GHCR image tag |

> [!TIP]
> Enable **Settings → Debug mode** (and optionally **Simulate stock** and **Simulate instances**) before testing tasks or connecting an AI agent to avoid placing billable orders.

## Permissions & Privacy

- **Userscript**: `GM_xmlhttpRequest` and `@connect` are used strictly for read-only fetches of Release `version.json` manifests and `data/gpu-ranking.json` on `main`. AutoDL login tokens are never persisted.
- **Docker Web & MCP**: admin credentials, AutoDL session state, config, and MCP token stay inside your mounted `/data` volume (`chmod 700`). `/mcp` mandates Bearer token auth; `autodl_get_instance_access` is gated behind the mutation switch and never logs secrets. Config exports exclude credentials; log exports redact sensitive fields and mask account IDs.
- **Clipboard fallback**: works over plain LAN HTTP origins via graceful `execCommand` fallback when the async Clipboard API is unavailable.

## Development & Build

```text
├── .github/workflows/release.yml   # Automated test, build, Release, and multi-arch GHCR publish
├── Dockerfile                      # Multi-stage node:22-alpine image with /healthz check
├── docker-compose.yml              # Default Compose setup (0.0.0.0:11451, ./data volume)
├── docker-entrypoint.sh            # Runtime volume permission bootstrap
├── data/gpu-ranking.json           # GPU ladder manifest (mapping, tier, info, rank, metrics)
├── docs/images/                    # Light and dark rounded-margin README screenshots (28 WebP files)
├── scripts/
│   ├── build.mjs                   # Zero-dependency bundler (userscript / web / server-core)
│   ├── release-notes.mjs           # Release notes generator
│   └── version-manifest.mjs        # latest / alpha version.json generator
├── src/
│   ├── config/                     # Build constants and bilingual i18n (2 modules)
│   ├── core/                       # Engine, API, filters, ranking, instances, logger, settings, profile (11 modules)
│   ├── runtime/                    # Browser adapter (browser.js) & Web client adapter (web-client.js)
│   ├── server/                     # Node HTTP server, auth, session store, engine host, routes & Streamable HTTP MCP (7 modules)
│   └── ui/                         # Styles, icons, shell, shared DOM helpers, and views (incl. mcp / mcp-web)
└── tests/
    ├── core.test.cjs               # Core logic, instance ops, ranking aggregation, and regression tests
    └── server.test.cjs             # Storage, auth, Streamable HTTP MCP, Web parity, and guardrail tests
```

```bash
npm run build         # Build stable userscript (dist/autodl-helper.user.js)
npm run build:alpha   # Build alpha userscript (auto-syncs to remote seq + 1)
npm run build:web     # Build Web UI bundle (dist/web/)
npm run build:server  # Build server core bundle (dist/server/core.mjs)
npm start             # Start local Web + MCP server (default 0.0.0.0:11451)
npm run check         # Build all targets and run syntax checks
npm test              # Build and run all unit & server tests (76 tests)
```

On push to `main`, GitHub Actions publishes both userscript releases and multi-arch GHCR images (`ghcr.io/realcwj/autodl-helper`):

- **Version increased**: publishes `{version}` → `alpha` (`<nextPatch>-alpha.1`) → `latest` releases, plus `:alpha`, `:<version>`, and `:latest` image tags.
- **Version unchanged**: updates the `alpha` release, `alpha/version.json`, and `:alpha` image tag in place.

## Feedback & Acknowledgements

- Report bugs or suggestions on [GitHub Issues](https://github.com/realcwj/AutoDL-Helper/issues).
- Based on [JuntaoTang/AutoDL-GPU-Catcher](https://github.com/JuntaoTang/AutoDL-GPU-Catcher), which references [Fo-OLLL/autodl-card-helper](https://github.com/Fo-OLLL/autodl-card-helper). Thanks to the original authors for their open-source work.
