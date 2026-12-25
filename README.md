<h1 align="center">AutoDL 助手</h1>

<p align="center">面向 <a href="https://www.autodl.com/">AutoDL</a> 普通容器实例的 Tampermonkey 脚本。<br />
多实例抢开机、按条件创建新实例、实例克隆、GPU 性能排行与实时库存监控。</p>

<p align="center">
  <a href="https://github.com/realcwj/AutoDL-Helper/releases/tag/latest"><img src="https://img.shields.io/badge/version-1.4.3-2563eb?style=flat-square" alt="version"></a>
  <a href="https://github.com/realcwj/AutoDL-Helper/releases/tag/alpha"><img src="https://img.shields.io/badge/channel-alpha-d97706?style=flat-square" alt="alpha"></a>
  <a href="https://www.tampermonkey.net/"><img src="https://img.shields.io/badge/Tampermonkey-userscript-334155?style=flat-square" alt="Tampermonkey"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MITNC--1.1-475569?style=flat-square" alt="MITNC-1.1 license"></a>
</p>

<p align="center"><b>简体中文</b> · <a href="README.en.md">English</a> · <a href="https://github.com/realcwj/AutoDL-Helper/releases">Releases</a> · <a href="https://github.com/realcwj/AutoDL-Helper/issues">Issues</a></p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/realcwj/AutoDL-Helper/main/docs/images/ranking-dark.webp">
  <img src="https://raw.githubusercontent.com/realcwj/AutoDL-Helper/main/docs/images/ranking-light.webp" width="100%" alt="AutoDL 助手性能排行与实时库存面板">
</picture>

<div align="center">

### 下载

| 通道 | Greasy Fork | GitHub 直链 | 更新频率 | 适用场景 |
| :--- | :--- | :--- | :--- | :--- |
| **稳定版（推荐）** | [前往安装](https://greasyfork.org/zh-CN/scripts/612945-autodl-%E5%8A%A9%E6%89%8B) | [autodl-helper.user.js](https://github.com/realcwj/AutoDL-Helper/releases/download/latest/autodl-helper.user.js) | 正式版本发布时更新 | 日常使用 |
| **Alpha 预览版** | [前往安装](https://greasyfork.org/zh-CN/scripts/612946-autodl-%E5%8A%A9%E6%89%8B) | [autodl-helper.user.js](https://github.com/realcwj/AutoDL-Helper/releases/download/alpha/autodl-helper.user.js) | 每次 `main` 提交自动构建 | 体验最新改动 |

脚本已配置 `@updateURL` 与 `@downloadURL`（也可直接通过 Greasy Fork 安装与更新），会持续跟随对应通道自动检查更新。

</div>

> [!IMPORTANT]
> 点击**运行**即授权脚本按 AutoDL 平台规则自动执行操作并计费。实例创建或开机成功后会持续计费，**暂停或取消任务不会关闭或释放已创建的实例**。

## 界面预览

<table>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/realcwj/AutoDL-Helper/main/docs/images/create-dark.webp">
        <img src="https://raw.githubusercontent.com/realcwj/AutoDL-Helper/main/docs/images/create-light.webp" alt="创建任务 — 渐进式步骤与优先级拖拽排序">
      </picture>
      <br />
      <b>创建任务</b><br />
      按地区 → GPU 型号 → 镜像 → 规格与筛选逐步展开，多选地区和 GPU 支持横向拖拽排序。
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/realcwj/AutoDL-Helper/main/docs/images/tasks-dark.webp">
        <img src="https://raw.githubusercontent.com/realcwj/AutoDL-Helper/main/docs/images/tasks-light.webp" alt="我的任务 — 分类规格卡片与运行控制">
      </picture>
      <br />
      <b>我的任务</b><br />
      任务默认待启动，支持连续运行 1–99 次、暂停、再次运行、删除以及超时后的只读核对。
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/realcwj/AutoDL-Helper/main/docs/images/settings-dark.webp">
        <img src="https://raw.githubusercontent.com/realcwj/AutoDL-Helper/main/docs/images/settings-light.webp" alt="参数配置 — 自动保存、语言、外观与调试模式">
      </picture>
      <br />
      <b>参数配置</b><br />
      修改即自动保存，支持语言与浅色/深色外观切换、调试模式、JSON 配置导出导入及更新检测。
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/realcwj/AutoDL-Helper/main/docs/images/logs-dark.webp">
        <img src="https://raw.githubusercontent.com/realcwj/AutoDL-Helper/main/docs/images/logs-light.webp" alt="运行日志 — 诊断指标、接口追踪与导出">
      </picture>
      <br />
      <b>运行日志</b><br />
      展示接口耗时、筛选诊断与 JS 内存信息，支持关键词搜索、分类筛选、行内详情与脱敏 JSON 导出。
    </td>
  </tr>
</table>

## 安装

<table>
  <tr>
    <td valign="middle">
      <ol>
        <li>在 Chrome 或 Edge 安装 <a href="https://www.tampermonkey.net/">Tampermonkey</a>。</li>
        <li>点击上方表格中的 Greasy Fork 或 GitHub 直链，在 Tampermonkey 页面确认安装。</li>
        <li>登录 <a href="https://www.autodl.com/console/instance/list">AutoDL 控制台</a> 并刷新页面，点击右下角圆形悬浮按钮展开面板。</li>
      </ol>
    </td>
    <td width="136" align="center" valign="middle">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/realcwj/AutoDL-Helper/main/docs/images/fab-dark.webp">
        <img src="https://raw.githubusercontent.com/realcwj/AutoDL-Helper/main/docs/images/fab-light.webp" width="96" alt="收起状态的圆形悬浮按钮">
      </picture>
      <br />
      <sub>收起状态</sub>
    </td>
  </tr>
</table>

<details>
<summary>安装或显示异常？展开排查</summary>

- **点击链接只显示源码**：复制全部内容 → Tampermonkey 管理面板 → 新建脚本 → 替换默认代码 → **Ctrl+S** 保存。更新已有安装时直接编辑原条目。
- **未出现悬浮球**：在浏览器扩展管理页按 Tampermonkey 提示开启「允许用户脚本」或「开发者模式」，刷新页面后重试。

</details>

## 功能说明

面板包含 7 个页签（默认打开**个人信息**）：

| 页签 | 说明 |
| :--- | :--- |
| **个人信息** | 展示可用/冻结/代金券余额、优惠券、基本信息、炼丹会员与实名/学生/企业认证及配额（空项留空对齐）；未登录时提供登录引导 |
| **我的任务** | 分类规格卡片与短 ID 标识；支持**运行**（下拉可调 1–99 次，默认 `2` 次）、**暂停**、**再次运行**、**删除**，结果不确定时只读核对避免重复下单 |
| **创建任务** | 内置**创建新实例**（默认）与**已有实例开机**（含克隆）两个模式 |
| **性能排行** | 每次进入读取 [`data/gpu-ranking.json`](data/gpu-ranking.json) 并聚合实时市场数据；展示对齐的 FP16 / FP32 双算力条、按量小时价（随会员身份默认切换会员价/原价）与严格可租空闲卡 |
| **MCP** | 预留页签（待开发） |
| **参数配置** | 监控频率、通知、语言、外观、调试模式、配置导入/导出/重置与版本更新 |
| **运行日志** | 顶部统计卡、关键词搜索、分类筛选胶囊、按日期分组、行内 JSON 详情与脱敏诊断包导出 |

### 核心细节

- **创建新实例**：`1 地区` → `2 GPU 型号` → `3 镜像`（官方基础镜像按 框架 → 版本 → Python → CUDA 逐级气泡选择，也支持私有镜像）→ `4 规格与筛选`（卡数、内存、CPU、小时价格区间、驱动选项均从实时主机动态生成）。增减地区或同架构 GPU 时原地更新下游选项。
- **已有实例开机与克隆**：支持多选实例；无卡模式实例会先关机再尝试 GPU 开机。克隆模式会先关机源实例，并在同地区其他主机复制系统盘与数据盘创建按量计费实例（原实例保留）。
- **性能排行与实时库存**：仅统计按量计费小时价（忽略包日/包周/包月）。市场在架但未收录于天梯的机型置顶，天梯中当前无售卖记录的机型自动隐藏。**实时库存**开关默认关闭，开启后在面板打开且停留于排行页时按监控频率轮询，切页或折叠后自动停止。
- **核对与恢复**：下单前调用 `/api/v1/order/price/preview` 校验折后单卡价。请求超时或返回结果不确定时保留创建意图，刷新页面后继续只读核对。请保持浏览器运行且电脑不休眠。

## 配置与通知

| 项目 | 说明 |
| :--- | :--- |
| **监控频率** | 全局轮询间隔（最小 `5` 秒，默认 `10` 秒），所有任务与排行实时库存共用 |
| **通知** | 独立开关提示音与浏览器桌面通知（默认开启桌面通知），点击**测试通知**可验证并解锁音频；展开时浮层提示后归档到**运行日志**，折叠时显示在悬浮球上方 |
| **语言 / 外观** | 均支持**浏览器默认**及手动指定（`简体中文` / `English`、`浅色模式` / `深色模式`），自动保存并跨标签页同步 |
| **调试模式** | 仅执行只读查询并跳过开关机、下单、克隆与重试操作，上报模拟成功；可叠加**模拟有库存**跳过缺货与报价等待 |
| **配置管理** | 修改即自动保存；支持 JSON 格式导出/导入（不含登录凭证，导入时保护运行中与待核对任务）与一键重置配置 |
| **版本与更新** | 启动后静默读取当前通道的 `version.json`；有新版本时折叠态气泡提醒、展开态版本徽章亮红点，点击前往更新或切换通道时会弹出刷新确认遮罩 |

> [!TIP]
> 联调新任务或测试提醒流程前，建议先开启 **参数配置 → 调试模式**（无货时可叠加 **模拟有库存**），确认无误后再关闭以执行真实操作。

## 权限与隐私

- `GM_xmlhttpRequest` 与 `@connect`（`github.com`、`raw.githubusercontent.com`、`release-assets.githubusercontent.com`、`objects.githubusercontent.com`）仅用于只读拉取 Release 的 `version.json` 与 `main` 分支的 `data/gpu-ranking.json`。
- 脚本不持久化 AutoDL 登录 Token；导出的配置不包含凭证，导出的诊断日志会自动脱敏敏感字段并掩码账号 ID。

## 开发与构建

```text
├── .github/workflows/release.yml   # push main 自动测试、构建与发布
├── data/gpu-ranking.json           # GPU 性能天梯清单（映射、评分、简介、排名、算力指标）
├── docs/images/                    # README 浅色/深色界面截图
├── scripts/
│   ├── build.mjs                   # 零依赖打包器（输出 dist/autodl-helper.user.js）
│   ├── release-notes.mjs           # Release 更新说明生成器
│   └── version-manifest.mjs        # latest / alpha version.json 生成器
├── src/
│   ├── config/                     # 构建常量与中英文文案
│   ├── core/                       # 状态机、API、筛选、排行、日志、配置与个人资料
│   ├── runtime/                    # 存储、跨标签页锁、通知与轮询调度
│   └── ui/                         # 样式、图标、组件壳层与 7 个视图模块
└── tests/core.test.cjs             # 核心逻辑、排行聚合与回归单元测试
```

```bash
npm run build        # 构建稳定版（更新链接指向 latest）
npm run build:alpha  # 构建预览版（更新链接指向 alpha，自动对齐远端序号 + 1）
npm run check        # 构建并执行语法检查
npm test             # 构建并运行全部单元测试
```

推送至 `main` 后，GitHub Actions 会根据 `package.json` 版本号自动发布：

- **版本号递增**：按 `{版本号}` → `alpha`（`<nextPatch>-alpha.1`，沿用正式版更新记录）→ `latest` 顺序发布。
- **版本号未变**：按每条 commit 一条独立记录原地更新 `alpha` 与 `alpha/version.json`。

`latest/version.json` 仅维护正式版记录，`alpha/version.json` 仅维护测试版记录。

## 反馈与致谢

- 问题与建议请提交至 [GitHub Issues](https://github.com/realcwj/AutoDL-Helper/issues)。
- 本项目基于 [JuntaoTang/AutoDL-GPU-Catcher](https://github.com/JuntaoTang/AutoDL-GPU-Catcher) 二次开发（该项目参考了 [Fo-OLLL/autodl-card-helper](https://github.com/Fo-OLLL/autodl-card-helper)），感谢各位原作者的开源贡献。
