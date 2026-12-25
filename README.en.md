# AutoDL-Helper

[简体中文](README.md) | **English**

![Version](https://img.shields.io/badge/version-1.3.0-2563eb)

**AutoDL Helper** is a Tampermonkey userscript for standard [AutoDL](https://www.autodl.com/) container instances, providing multi-instance GPU startup, filtered new-instance creation, instance cloning, refresh recovery, bilingual Chinese/English UI, and desktop/sound notifications. It renders a fixed-size floating panel using SVG SDF liquid-glass edge refraction and RGB chromatic dispersion (with automatic frosted-glass fallback on browsers without SVG `backdrop-filter`), inline Bootstrap Icons, and adaptive light/dark system themes.

## Installation

1. Install [Tampermonkey](https://www.tampermonkey.net/) in Chrome or Edge.
2. Click [Install latest stable](https://github.com/realcwj/AutoDL-Helper/releases/download/latest/autodl-helper.user.js) and confirm installation in Tampermonkey (`@updateURL` and `@downloadURL` stay pinned to the installed channel for automatic updates).
   - To try preview builds generated on every push to `main`, install [Alpha preview](https://github.com/realcwj/AutoDL-Helper/releases/download/alpha/autodl-helper.user.js) (its update URL tracks the `alpha` channel and displays the full alpha version string such as `1.1.1-alpha.1` in the panel header).
3. Sign in to the [AutoDL console](https://www.autodl.com/console/instance/list), refresh the page, and click the circular floating button in the bottom-right corner to open the control panel.

If step 2 only displays source code, copy all of it, open the Tampermonkey dashboard, create a new script, replace the default code, and press **Ctrl+S**. To update an existing installation, edit its original entry.

If the floating button does not appear, enable **Allow user scripts** or **Developer mode** as prompted by Tampermonkey, then refresh the page.

## Usage

The panel includes six tabs (**Profile / My tasks / Create task / MCP / Settings / Logs**) defaulting to **Profile**, with a `realcwj/AutoDL-Helper` link pill in the header and a fixed expanded size across all tabs:

- **Profile (default):** Calls AutoDL's account, membership, and wallet endpoints to display fixed fields across **Available / Frozen / Voucher balance / Coupons**, **Account info**, **Membership & verification** (Alchemy Member tier, growth points, identity/student/enterprise verification), and **Wallet & quotas**. Empty values render blank so layout stays identical across accounts; unauthenticated sessions show a sign-in prompt and refresh control.

- **Create task:** Creates reusable task configurations without auto-starting. Includes a horizontal segmented slider switching between **New instance** (default) and **Start existing**.
  - **New instance:** Vertical progressive wizard showing only **1 Regions** by default, smoothly animating **2 GPUs → 3 Image (official base images cascade by Framework → Version → Python → CUDA) → 4 Specs & filters (Compute / Price / Driver / Disk)** as each selection is made. Selected regions and GPUs can be dragged horizontally to reorder priority, and adding or removing regions or same-architecture GPUs updates downstream lists in place while preserving valid selections. Task names auto-fill from your choices and remain editable. Each run creates one instance.
  - **Start existing:** Select one or more instances to create tasks. When started, instances running without a GPU are shut down before attempting GPU startup.
  - **Clone an instance:** Select **Clone to new instance & start (with data disk)** under **Start existing** to copy both the system and data disks. The source instance is shut down first.
- **My tasks & Logs:** Newly created tasks start paused (**Ready**) with categorized spec cards and static compact short-ID tags. Use **Run** (with the chevron dropdown stepper defaulting to **2×**, adjustable 1–99, and a static **Run** button), **Pause**, **Run again**, and **Delete** to manage execution. **Logs** features summary metric cards (capacity bar, clickable error/warning counts, JS heap meter), instant keyword search, counted category filter pills, date-grouped rows with semantic left accent rails, inline JSON **Details** drawers, and one-click JSON **Export logs** (auto-redacting credentials). After a timeout or page refresh, uncertain creation states are reconciled read-only to prevent duplicate orders.
- **MCP:** Reserved tab (coming soon).

## Notifications, language, debug mode, and runtime

- **Language:** Automatically selects Chinese or English based on the browser language by default. You can also switch it immediately via the segmented slider under **Settings → Language** (**Browser default** / **简体中文** / **English**), saved automatically.
- **Appearance:** Follows the browser light/dark preference by default. You can also switch immediately via the segmented slider under **Settings → Appearance** (**Browser default** / **Light** / **Dark**), auto-saved and synced across tabs.
- **Notifications:** Under **Settings → Notifications**, toggle **Sound alert** and **Desktop notifications** (enabled by default). Click **Test notification** to verify notifications and unlock browser audio. While open, notifications appear as a floating pill and glide into the **Logs** tab; while collapsed, they appear as chat bubbles above the floating button. Every notification is recorded in **Logs**.
- **Debug mode:** Enable **Settings → Debug mode** to skip power, create, clone, and retry requests and report `[Dry run]` simulated successes. Pair with **Simulate stock** to bypass stock and quote waiting during testing.
- **Configuration:** Settings auto-save on every change. Export or import settings and all tasks (including Ready, Paused, and Completed states; credentials are never included) as JSON, or reset all configuration to defaults under **Settings → Configuration** (cloud instances and sign-in remain unaffected).
- **Version & updates:** Automatically checks the current channel's Release `version.json` manifest in the background on load. When a new version is found, collapsed state displays a clickable bubble above the floating button and expanded state shows a red dot on the header version pill; clicking either jumps directly to **Settings → Version & updates** to view pending changes or switch between stable and alpha builds (`GM_xmlhttpRequest` and `@connect` are used solely for read-only fetches of `version.json`).
- Keep the browser running and the computer awake; active tasks resume automatically after refreshing the page.

Running a task authorizes automatic instance operations under normal AutoDL billing rules. Instances continue to incur charges after a task succeeds, and cancelling a task does not shut down or release an instance that has already been created.

## Development & Build

Source modules are organized under `src/` (`config/`, `core/`, `runtime/`, `ui/`) and bundled into `dist/autodl-helper.user.js` using the zero-dependency script `scripts/build.mjs` and metadata from `package.json`:

```bash
npm run build        # Build stable channel (update URL -> latest)
npm run build:alpha  # Build alpha channel (update URL -> alpha, sequence auto-syncs to remote alpha + 1)
npm run check        # Build and run syntax check
npm test             # Build and run tests/core.test.cjs
```

On every push to `main`, GitHub Actions (`.github/workflows/release.yml`) builds and publishes releases: when `package.json`'s `version` increases, it publishes the versioned release, `alpha` (reset to `<nextPatch>-alpha.1` baseline with `version.json`), and `latest` (with `version.json`) so GitHub Releases displays `latest` → `alpha` → newest version; otherwise it updates `alpha` and `alpha/version.json` in place with one alpha entry per commit. `latest/version.json` tracks stable releases only, while `alpha/version.json` tracks alpha builds only.

## Feedback

Visit [realcwj/AutoDL-Helper](https://github.com/realcwj/AutoDL-Helper) or report issues and suggestions on [GitHub Issues](https://github.com/realcwj/AutoDL-Helper/issues) (a quick link pill is also available in the panel header).

## Acknowledgements

This project is based on and extended from [JuntaoTang/AutoDL-GPU-Catcher](https://github.com/JuntaoTang/AutoDL-GPU-Catcher), which references [Fo-OLLL/autodl-card-helper](https://github.com/Fo-OLLL/autodl-card-helper). Thanks to the original authors for their open-source implementations and foundations.
