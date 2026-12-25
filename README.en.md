# AutoDL-Helper

[简体中文](README.md) | **English**

![Version](https://img.shields.io/badge/version-1.2.1-2563eb)

A Tampermonkey userscript for standard [AutoDL](https://www.autodl.com/) container instances, providing multi-instance GPU startup, filtered new-instance creation, instance cloning, refresh recovery, bilingual Chinese/English UI, and desktop/sound notifications. It renders a fixed-size floating panel using real SVG SDF liquid-glass edge refraction and RGB chromatic dispersion (with automatic frosted-glass fallback on browsers without SVG `backdrop-filter`), adapting to light and dark system themes.

## Installation

1. Install [Tampermonkey](https://www.tampermonkey.net/) in Chrome or Edge.
2. Click [Install userscript](https://raw.githubusercontent.com/realcwj/AutoDL-Helper/main/autodl-helper.user.js) and confirm installation in Tampermonkey (`@updateURL` and `@downloadURL` are configured for automatic updates).
3. Sign in to the [AutoDL console](https://www.autodl.com/console/instance/list), refresh the page, and click the circular floating button in the bottom-right corner to open the control panel.

If step 2 only displays source code, copy all of it, open the Tampermonkey dashboard, create a new script, replace the default code, and press **Ctrl+S**. To update an existing installation, edit its original entry.

If the floating button does not appear, enable **Allow user scripts** or **Developer mode** as prompted by Tampermonkey, then refresh the page.

## Usage

The panel includes four tabs (**My tasks / Create task / Settings / Logs**) with a fixed expanded size across all tabs:

- **Create task:** Includes a horizontal segmented slider switching between **Start existing** and **New instance**.
  - **Start existing:** Select one or more instances and start the task. Instances running without a GPU are shut down before attempting GPU startup.
  - **New instance:** Uses a compact two-column layout to pick prioritized regions, prioritized GPU models, filters (GPU count, minimum RAM, CPU, discounted hourly price per GPU, driver versions, expandable disk), and an image. Name the task and start; each task creates one instance.
  - **Clone an instance:** Select **Clone to new instance & start (with data disk)** under **Start existing** to copy both the system and data disks. The source instance is shut down first.
- **My tasks & Logs:** Monitor task progress, pending counts, and operation logs. After a timeout or page refresh, uncertain creation states are reconciled read-only to prevent duplicate orders.

## Notifications, language, debug mode, and runtime

- **Language:** Automatically selects Chinese or English based on the browser language by default. You can also switch it immediately via the segmented slider under **Settings → Language** (**Browser default** / **简体中文** / **English**), saved automatically.
- **Notifications:** Under **Settings → Notifications**, toggle **Sound alert** and **Desktop notifications** (enabled by default). Click **Test notification** to verify notifications and unlock browser audio. While open, notifications appear as a floating pill and glide into the **Logs** tab; while collapsed, they appear as chat bubbles above the floating button. Every notification is recorded in **Logs**.
- **Debug mode:** Enable **Settings → Debug mode** to skip power, create, clone, and retry requests and report `[Dry run]` simulated successes. Pair with **Simulate stock** to bypass stock and quote waiting during testing.
- **Backup:** Settings auto-save on every change. Export or import settings and tasks as JSON under **Settings → Backup** (credentials are never included).
- Keep the browser running and the computer awake; active tasks resume automatically after refreshing the page.

Starting a task authorizes automatic instance operations under normal AutoDL billing rules. Instances continue to incur charges after a task succeeds, and cancelling a task does not shut down or release an instance that has already been created.

## Feedback

Report issues or share suggestions on [GitHub Issues](https://github.com/realcwj/AutoDL-Helper/issues).

## Acknowledgements

This project is based on and extended from [JuntaoTang/AutoDL-GPU-Catcher](https://github.com/JuntaoTang/AutoDL-GPU-Catcher), which references [Fo-OLLL/autodl-card-helper](https://github.com/Fo-OLLL/autodl-card-helper). Thanks to the original authors for their open-source implementations and foundations.
