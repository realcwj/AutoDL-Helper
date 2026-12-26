<h1 align="center">AutoDL 助手</h1>

<p align="center">面向 <a href="https://www.autodl.com/">AutoDL</a> 普通容器实例的 Tampermonkey 脚本。<br />
微信扫码登录、按条件创建新实例、实例全流程管理、GPU 性能排行与实时库存监控。</p>

<p align="center">
  <a href="https://github.com/realcwj/AutoDL-Helper/releases/tag/latest"><img src="https://img.shields.io/badge/version-1.6.0-2563eb?style=flat-square" alt="version"></a>
  <a href="https://github.com/realcwj/AutoDL-Helper/releases/tag/alpha"><img src="https://img.shields.io/badge/channel-alpha-d97706?style=flat-square" alt="alpha"></a>
  <a href="https://greasyfork.org/zh-CN/scripts/612945-autodl-%E5%8A%A9%E6%89%8B"><img src="https://img.shields.io/badge/Tampermonkey-userscript-334155?style=flat-square" alt="Tampermonkey"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MITNC--1.1-475569?style=flat-square" alt="MITNC-1.1 license"></a>
</p>

<p align="center"><b>简体中文</b> · <a href="README.en.md">English</a> · <a href="https://github.com/realcwj/AutoDL-Helper/releases">Releases</a> · <a href="https://github.com/realcwj/AutoDL-Helper/issues">Issues</a></p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/ranking-dark.webp">
  <img src="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/ranking-light.webp" width="100%" alt="AutoDL 助手性能排行与实时库存面板">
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
> 点击**运行**或在「管理实例」中确认变更即授权脚本按 AutoDL 平台规则执行操作并计费。实例创建或开机成功后会持续计费，**暂停或取消任务不会关闭或释放已创建的实例**。

## 界面预览

<table>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/instances-dark.webp">
        <img src="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/instances-light.webp" alt="管理实例 — 分页签抽屉与 SSH 公钥管理">
      </picture>
      <br />
      <b>管理实例</b><br />
      单行搜索筛选与状态汇总，展开卡片按「连接与服务」「监控与定时」「高级操作」分页签管理，另附「SSH 公钥」子页。
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/create-dark.webp">
        <img src="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/create-light.webp" alt="创建任务 — 渐进式步骤与优先级拖拽排序">
      </picture>
      <br />
      <b>创建任务</b><br />
      按地区 → GPU 型号 → 镜像（官方/私有/社区/应用）→ 规格与筛选逐步展开，多选支持拖拽排序。
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/tasks-dark.webp">
        <img src="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/tasks-light.webp" alt="我的任务 — 分类规格卡片与运行控制">
      </picture>
      <br />
      <b>我的任务</b><br />
      新建任务默认待启动，支持 1–99 次连续运行、暂停、编辑、删除与超时只读核对；开机与克隆任务成功后自动移出列表。
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/login-dark.webp">
        <img src="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/login-light.webp" alt="微信扫码登录 — 二维码与解析登录链接复制">
      </picture>
      <br />
      <b>微信扫码登录</b><br />
      未登录时直接拉取二维码并自动轮询状态，支持刷新二维码及一键复制解析后的微信登录链接。
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/settings-dark.webp">
        <img src="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/settings-light.webp" alt="参数配置 — 自动保存、语言、外观与调试模式">
      </picture>
      <br />
      <b>参数配置</b><br />
      修改即自动保存，支持语言与浅色/深色外观切换、调试模式（含模拟库存/模拟实例）、JSON 导入导出与更新检测。
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/logs-dark.webp">
        <img src="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/logs-light.webp" alt="运行日志 — 诊断指标、接口追踪与导出">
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
        <li>打开 <a href="https://www.autodl.com/console/instance/list">AutoDL 控制台</a> 并刷新页面，点击右下角圆形悬浮按钮展开面板。</li>
      </ol>
    </td>
    <td width="136" align="center" valign="middle">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/fab-dark.webp">
        <img src="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/fab-light.webp" width="96" alt="收起状态的圆形悬浮按钮">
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

面板包含 8 个页签（默认打开**个人信息**）：

| 页签 | 说明 |
| :--- | :--- |
| **个人信息** | 已登录时展示余额、优惠券、基本信息、炼丹会员、认证状态、配额与退出登录；未登录时提供微信扫码登录（含解析登录链接复制）与官网登录入口 |
| **我的任务** | 分类规格卡片与短 ID 标识；创建任务默认待启动，支持**运行**（下拉可调 1–99 次，默认 `2` 次）、**暂停**、**再次运行**、**编辑**、**删除**与超时只读核对；来自「管理实例」的开机、重启、克隆任务会自动监控并在成功后移出列表 |
| **创建任务** | 专注按条件创建按量计费新实例，支持从「性能排行」一键带参预填 |
| **管理实例** | 包含「实例列表」与「SSH 公钥」两个子页，覆盖开关机、无卡开机、排队重启、克隆、SSH 与快捷服务、资源监控、定时关机、7 项高级变更、释放实例与公钥增删查复制 |
| **性能排行** | 每次进入读取 [`data/gpu-ranking.json`](data/gpu-ranking.json)（带 jsDelivr CDN 回退）并聚合实时市场数据；展示对齐的 FP16 / FP32 双算力条、按量小时价（随会员身份默认切换）与严格可租空闲卡 |
| **MCP** | 预留页签（待开发） |
| **参数配置** | 监控频率、通知、语言、外观、调试模式（含模拟有库存与模拟已有实例）、配置导入/导出/重置与版本更新 |
| **运行日志** | 顶部统计卡、关键词搜索、分类筛选胶囊、按日期分组、行内 JSON 详情与脱敏诊断包导出 |

### 核心细节

- **创建新实例**：`1 地区` → `2 GPU 型号` → `3 镜像`（官方基础镜像按 框架 → 版本 → Python → CUDA 逐级气泡选择，同时支持私有镜像、社区镜像与应用镜像）→ `4 规格与筛选`（卡数、内存、CPU、小时价格区间与驱动选项均从实时主机动态生成）。增减地区或同架构 GPU 时原地更新下游选项。
- **管理实例与 SSH 公钥**：
  - 顶部 KPI 汇总实例总数、运行中、已关机与当前小时消费；单行搜索框与状态筛选按钮（全部 / 运行中 / 已关机）；存在过渡态实例时自动轮询刷新，非搜索输入框聚焦时跳过重绘避免打断输入。
  - 卡片快捷操作：`开机`、`关机`、`无卡开机`、`重启`（自动先关机并排队开机）、`克隆`（展开目标地区/型号/规格筛选并入队创建任务）、`重命名`。
  - 展开卡片分为 3 个抽屉页签：**连接与服务**（SSH 命令/密码查看、复制与修改密码，`JupyterLab` 与 `AutoPanel` 快捷入口）、**监控与定时**（GPU/显存/CPU/内存监控与定时关机设置/清除）、**高级操作**（`保存镜像`、`更换镜像`、`重置系统`、`数据盘扩缩`、`升降配置`、`计费转换`、`跨实例拷贝` 与 `释放实例`；需关机执行的项目会在运行中自动禁用并提示前置条件）。
  - **SSH 公钥**子页支持查看（`n / 10`）、添加、一键复制与删除公钥。
- **性能排行与去创建联动**：仅统计按量计费小时价；市场在架但未收录于天梯的机型置顶，天梯中当前无售卖记录的机型自动隐藏。等级色标按排名顺序动态分配；主机总卡数缺失或为 0 时自动兜底不小于空闲卡数。点击展开后的地区「去创建」可直接带入地区与型号跳转「创建任务」。**实时库存**开关默认关闭，开启后仅在停留排行页时轮询。
- **确认弹窗与核对恢复**：关机、释放、退出登录、删除公钥与各项计费变更统一使用面板内确认弹窗（支持 `Escape` 取消）。创建下单前调用 `/api/v1/order/price/preview` 校验折后单卡价；请求超时或返回结果不确定时保留创建意图，刷新页面后继续只读核对避免重复下单。请保持浏览器运行且电脑不休眠。

## 配置与通知

| 项目 | 说明 |
| :--- | :--- |
| **监控频率** | 全局轮询间隔（最小 `5` 秒，默认 `10` 秒），任务监控、实例过渡态与排行实时库存共用 |
| **通知** | 独立开关提示音与浏览器桌面通知（默认开启桌面通知），点击**测试通知**可验证并解锁音频；展开时浮层提示后归档到**运行日志**，折叠时显示在悬浮球上方 |
| **语言 / 外观** | 均支持**浏览器默认**及手动指定（`简体中文` / `English`、`浅色模式` / `深色模式`），自动保存并跨标签页同步 |
| **调试模式** | 仅执行只读查询并跳过开关机、下单、克隆、修改与释放等操作，上报模拟成功；可叠加**模拟有库存**（跳过缺货与报价等待）和**模拟已有实例**（生成关机/无卡/运行示例实例用于本地演练） |
| **配置管理** | 修改即自动保存；支持 JSON 格式导出/导入（不含登录凭证，导入时保护运行中与待核对任务）与一键重置配置 |
| **版本与更新** | 启动后静默读取当前通道的 `version.json`；有新版本时折叠态气泡提醒、展开态版本徽章亮红点，点击前往更新或切换通道时会弹出刷新确认遮罩 |

> [!TIP]
> 演练创建、开机、克隆或实例变更流程前，建议先开启 **参数配置 → 调试模式**（可按需叠加 **模拟有库存** 与 **模拟已有实例**），确认无误后再关闭以执行真实操作。

## 权限与隐私

- `GM_xmlhttpRequest` 与 `@connect`（`github.com`、`raw.githubusercontent.com`、`cdn.jsdelivr.net`、`release-assets.githubusercontent.com`、`objects.githubusercontent.com`）仅用于只读拉取 Release 的 `version.json` 与 `main` 分支的 `data/gpu-ranking.json`。
- 脚本不持久化 AutoDL 登录 Token，微信登录链接仅在当前页面内存解析与复制、不写入日志；导出的配置不包含凭证，导出的诊断日志会自动脱敏敏感字段并掩码账号 ID。

## 开发与构建

```text
├── .github/workflows/release.yml   # push main 自动测试、构建与发布
├── data/gpu-ranking.json           # GPU 性能天梯清单（映射、评分、简介、排名、算力指标）
├── docs/images/                    # README 浅色/深色圆角界面截图（18 张 WebP）
├── scripts/
│   ├── build.mjs                   # 零依赖打包器（输出 dist/autodl-helper.user.js）
│   ├── release-notes.mjs           # Release 更新说明生成器
│   └── version-manifest.mjs        # latest / alpha version.json 生成器
├── src/
│   ├── config/                     # 构建常量与中英文文案（2 个模块）
│   ├── core/                       # 状态机、API、筛选、排行、实例、日志、配置与个人资料（11 个模块）
│   ├── runtime/                    # 存储、跨标签页锁、通知与轮询调度（1 个模块）
│   └── ui/                         # 样式、图标、组件壳层与 8 个视图模块（14 个模块）
└── tests/core.test.cjs             # 核心逻辑、实例管理、排行聚合与回归单元测试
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
