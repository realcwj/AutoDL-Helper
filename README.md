<h1 align="center">AutoDL 助手</h1>

<p align="center">面向 <a href="https://www.autodl.com/">AutoDL</a> 普通容器实例的 <b>Tampermonkey 油猴脚本 + Docker Web 服务 + 原生 MCP Server</b>。<br />
微信扫码登录、24/7 服务端监控抢购、全流程实例管理、GPU 性能排行，以及可被 AI Agent 直接调用的 <code>56</code> 个原生 MCP 工具。</p>

<p align="center">
  <a href="https://github.com/realcwj/AutoDL-Helper/releases/tag/latest"><img src="https://img.shields.io/badge/version-2.0.0-2563eb?style=flat-square" alt="version"></a>
  <a href="https://github.com/realcwj/AutoDL-Helper/releases/tag/alpha"><img src="https://img.shields.io/badge/channel-alpha-d97706?style=flat-square" alt="alpha"></a>
  <a href="https://github.com/realcwj/AutoDL-Helper/pkgs/container/autodl-helper"><img src="https://img.shields.io/badge/Docker-GHCR%20multi--arch-0ea5e9?style=flat-square" alt="Docker GHCR"></a>
  <a href="https://greasyfork.org/zh-CN/scripts/612945-autodl-%E5%8A%A9%E6%89%8B"><img src="https://img.shields.io/badge/Tampermonkey-userscript-334155?style=flat-square" alt="Tampermonkey"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MITNC--1.1-475569?style=flat-square" alt="MITNC-1.1 license"></a>
</p>

<p align="center"><b>简体中文</b> · <a href="README.en.md">English</a> · <a href="https://github.com/realcwj/AutoDL-Helper/releases">Releases</a> · <a href="https://github.com/realcwj/AutoDL-Helper/pkgs/container/autodl-helper">Docker Packages</a> · <a href="https://github.com/realcwj/AutoDL-Helper/issues">Issues</a></p>

> [!TIP]
> **「帮我去 AutoDL 上抢张 5090 跑模型，跑完之后记得把实例删了」**
>
> **AutoDL 助手原生内置 Streamable HTTP MCP**：AI Agent 可直接通过结构化接口逐步查询库存与报价、提交并 24/7 后台监控抢购、事件驱动即时唤醒获取 SSH 连接指令与密码，并在任务完成后安全释放实例，全流程高效稳定、省心省 Token。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/ranking-dark.webp">
  <img src="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/ranking-light.webp" width="100%" alt="AutoDL 助手性能排行与实时库存面板">
</picture>

## 核心亮点

| 亮点 | 说明 |
| :--- | :--- |
| **原生 Streamable HTTP MCP** | 开箱即用 `56` 个结构化工具 + `4` 套工作流模板，直接接入主流 AI Agent |
| **24/7 服务端挂机监控** | Docker 部署后脱离浏览器独立轮询，支持重启恢复与创建意图只读核对 |
| **渐进式向导 + 事件驱动唤醒** | `autodl_task_wizard` 分步查询规格与报价，`autodl_wait_for_task` 抢到卡即刻返回 UUID |
| **SSH 直连与全流程运维** | 就绪即返 SSH 指令、root 密码与 JupyterLab / AutoPanel 入口，覆盖开机/克隆/变配/镜像/拷盘/释放 |
| **权限隔离与多重防呆** | 强制 Bearer Token + 只读/变更双开关 + 释放必填 `confirmUuid` + 克隆自动关机预警 + 调试模拟模式 |

## 快速开始

提供两种运行方式，核心界面与引擎代码共享，按使用场景选择即可：

### 方式一：Docker 自托管（Web UI + 原生 MCP，推荐）

支持 `linux/amd64` 与 `linux/arm64` 多架构镜像。

创建 `docker-compose.yml` 并执行 `docker compose up -d`：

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
      # 可选：预设 Web UI 管理员账号密码（不填则在首次打开网页时引导初始化）
      # - ADMIN_USERNAME=admin
      # - ADMIN_PASSWORD=change-me-strong-password
      # 可选：仅在可信本机环境关闭 Web UI 登录（MCP Bearer Token 始终强制校验）
      # - AUTH_DISABLED=1
    volumes:
      - ./data:/data
```

<table>
  <tr>
    <td valign="middle">
      <ol>
        <li>打开 <code>http://服务器地址:11451/</code>，首次访问时按引导创建管理员账号密码（右上角支持直接切换 <code>中 / EN</code>，并自动同步到系统语言设置）。</li>
        <li>进入「个人信息」页使用微信扫码登录 AutoDL（登录态与任务数据持久化保存在宿主机的 <code>./data</code> 目录）。</li>
        <li>进入「MCP」页开启服务，复制带 Token 的 <b>Agent 接入配置</b> 粘贴到支持 Streamable HTTP 的 MCP 客户端；需要 Agent 执行开机、创建、释放或读取 SSH 密码时，再开启<b>允许变更与敏感操作</b>。</li>
      </ol>
      <p><b>镜像标签策略</b>：<code>alpha</code>（每次 <code>main</code> 推送原地更新）、<code>latest</code> 与 <code>&lt;版本号&gt;</code>（随正式版发布更新）。</p>
    </td>
    <td width="300" align="center" valign="middle">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/web-login-dark.webp">
        <img src="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/web-login-light.webp" width="276" alt="Docker Web 管理端登录页（支持中英文切换）">
      </picture>
      <br />
      <sub>Web 管理端登录页（含语言切换）</sub>
    </td>
  </tr>
</table>

### 方式二：Tampermonkey 油猴脚本（浏览器端）

适合不需要 MCP、仅在浏览器控制台内使用的轻量场景。油猴版保留全部 AutoDL 功能；在「MCP」页签中会提示如需 MCP 服务请部署 Docker 版。

| 通道 | Greasy Fork | GitHub 直链 | 更新频率 | 适用场景 |
| :--- | :--- | :--- | :--- | :--- |
| **稳定版（推荐）** | [前往安装](https://greasyfork.org/zh-CN/scripts/612945-autodl-%E5%8A%A9%E6%89%8B) | [autodl-helper.user.js](https://github.com/realcwj/AutoDL-Helper/releases/download/latest/autodl-helper.user.js) | 正式版本发布时更新 | 日常使用 |
| **Alpha 预览版** | [前往安装](https://greasyfork.org/zh-CN/scripts/612946-autodl-%E5%8A%A9%E6%89%8B) | [autodl-helper.user.js](https://github.com/realcwj/AutoDL-Helper/releases/download/alpha/autodl-helper.user.js) | 每次 `main` 提交自动构建 | 体验最新改动 |

<table>
  <tr>
    <td valign="middle">
      <ol>
        <li>在 Chrome 或 Edge 安装 <a href="https://www.tampermonkey.net/">Tampermonkey</a>。</li>
        <li>点击上方表格中的 Greasy Fork 或 GitHub 直链，在 Tampermonkey 页面确认安装（<code>@updateURL</code> 与 <code>@downloadURL</code> 跟随对应通道自动更新）。</li>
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
<summary>油猴安装或显示异常？展开排查</summary>

- **点击链接只显示源码**：复制全部内容 → Tampermonkey 管理面板 → 新建脚本 → 替换默认代码 → **Ctrl+S** 保存。更新已有安装时直接编辑原条目。
- **未出现悬浮球**：在浏览器扩展管理页按 Tampermonkey 提示开启「允许用户脚本」或「开发者模式」，刷新页面后重试。

</details>

> [!IMPORTANT]
> 点击**运行**、在「管理实例」中确认变更，或授权 MCP 开启**允许变更与敏感操作**，即代表按 AutoDL 平台规则执行操作并计费。实例创建或开机成功后会持续计费，**暂停或取消任务不会关闭或释放已创建的实例**。

## 原生 MCP 服务一览

Docker 版在 `/mcp` 提供标准 Streamable HTTP MCP 端点，内置 **`56` 个工具（`26` 只读 + `30` 变更与敏感操作）**、**`4` 套工作流模板**（`prompts/list` & `prompts/get`）以及连接时下发的 **`initialize.instructions`**：

- **权限与鉴权**：强制 `Authorization: Bearer <TOKEN>`（支持在 Web 端查看、复制与一键重置）。总开关开启后默认仅开放只读查询；`允许变更与敏感操作` 单独控制所有写操作及 `autodl_get_instance_access`（含 SSH 密码/服务链接，且永不写入审计日志）。
- **渐进式参数发现**：不用让 Agent 一次性瞎填复杂 JSON。
  - `autodl_task_wizard`：按 `地区 → GPU → 镜像（4 类） → 实时规格、报价与 createTaskArgs` 四步逐步返回，显式暴露 `inStock`、`quoteError` 与 `suggestedMaxGpuPriceYuan`。
  - `autodl_clone_options` / `autodl_instance_image_options`：操作前先拉取兼容规格、镜像与前置条件。
- **事件驱动唤醒与即刻执行**：
  - 提交创建/开机/重启/克隆后服务端立即唤醒后台检测，即使关闭网页也会 24/7 监控。
  - `autodl_wait_for_task` 通过状态监听实时唤醒，不会用轮询空耗 Token；完整识别多轮任务（返回 `round_completed`）以及成功后自动移出列表的开机/克隆任务。
- **SSH 直连优先**：就绪后由 `autodl_get_instance_access` 直接返回 `ssh_command`、`root_password` 与 JupyterLab / AutoPanel 链接；仅在用户明确要求免密登录时才调用 `autodl_add_ssh_key`。
- **完整防呆护栏**：创建任务自动去重、运行中编辑引导先暂停、克隆运行中源实例前明确提示会自动先关机、`autodl_change_image` 自动衔接 `init`、跨实例拷贝拦截跨大区、已关机实例重复关机幂等返回、`autodl_release_instance` 强制校验必填 `confirmUuid`。
- **Agent 登录与检索**：`autodl_login_qr` 支持 `waitSeconds`（`0–120` 秒）等待扫码完成登录；`autodl_ranking` 默认限制 `15` 条并标注 `truncated`，节省上下文。
- **典型工作流模板**：`create_and_run_gpu`、`clone_instance`、`instance_maintenance`、`release_instance_safely`。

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

### MCP 控制台预览

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/mcp-access-dark.webp">
  <img src="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/mcp-access-light.webp" width="100%" alt="MCP 接入与权限 — 双开关、Bearer Token 与接入配置">
</picture>

<br />

<table>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/mcp-tools-dark.webp">
        <img src="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/mcp-tools-light.webp" alt="MCP 工具列表 — 56 个工具筛选、参数表与彩色 JSON Schema">
      </picture>
      <br />
      <b>工具列表（56）</b><br />
      支持按「全部 / 只读 / 变更」筛选与关键词搜索，右侧直接展示参数表与语法高亮 JSON Schema。
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/mcp-workflows-dark.webp">
        <img src="https://cdn.jsdelivr.net/gh/realcwj/AutoDL-Helper@main/docs/images/mcp-workflows-light.webp" alt="MCP 工作流示例 — 4 套模板与服务说明">
      </picture>
      <br />
      <b>工作流示例（5）</b><br />
      可视化查看 4 套内置 Prompt 模板的示例消息以及连接时下发的 <code>initialize.instructions</code>。
    </td>
  </tr>
</table>

## 其他界面预览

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

## 功能说明

面板包含 8 个页签（默认打开**个人信息**）：

| 页签 | 说明 |
| :--- | :--- |
| **个人信息** | 已登录时展示余额、优惠券、基本信息、炼丹会员、认证状态、配额与退出登录；未登录时提供微信扫码登录（含解析登录链接复制）与官网登录入口 |
| **我的任务** | 分类规格卡片与短 ID 标识；创建任务默认待启动，支持**运行**（下拉可调 1–99 次，默认 `2` 次）、**暂停**、**再次运行**、**编辑**、**删除**与超时只读核对；来自「管理实例」的开机、重启、克隆任务会自动监控并在成功后移出列表 |
| **创建任务** | 专注按条件创建按量计费新实例，支持从「性能排行」一键带参预填 |
| **管理实例** | 包含「实例列表」与「SSH 公钥」两个子页，覆盖开关机、无卡开机、排队重启、克隆、SSH 与快捷服务、资源监控、定时关机、7 项高级变更、释放实例与公钥增删查复制 |
| **性能排行** | 每次进入读取 [`data/gpu-ranking.json`](data/gpu-ranking.json)（带 jsDelivr CDN 回退）并聚合实时市场数据；展示对齐的 FP16 / FP32 双算力条、按量小时价（随会员身份默认切换）与严格可租空闲卡 |
| **MCP** | Docker 版提供「接入与权限」「工具列表（56）」「工作流示例（5）」；油猴版提示部署 Docker 镜像使用 |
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
- **确认弹窗与核对恢复**：关机、释放、退出登录、删除公钥、重置 MCP Token、开启变更权限及各项计费变更统一使用面板内确认弹窗（支持 `Escape` 取消）。创建下单前调用 `/api/v1/order/price/preview` 校验折后单卡价；请求超时或返回结果不确定时保留创建意图，刷新或重启容器后继续只读核对避免重复下单。

## 配置与通知

| 项目 | 说明 |
| :--- | :--- |
| **监控频率** | 全局轮询间隔（最小 `5` 秒，默认 `10` 秒），任务监控、实例过渡态与排行实时库存共用 |
| **通知** | 独立开关提示音与浏览器桌面通知（默认开启桌面通知），Web 端启用时自动申请浏览器通知权限，点击**测试通知**可验证并解锁音频 |
| **语言 / 外观** | 均支持**浏览器默认**及手动指定（`简体中文` / `English`、`浅色模式` / `深色模式`），自动保存；Web 端登录/初始化页手动切换语言会同步至参数配置 |
| **调试模式** | 仅执行只读查询并跳过开关机、下单、克隆、修改与释放等操作，上报模拟成功（对 Web 端与 MCP 同步生效）；可叠加**模拟有库存**和**模拟已有实例** |
| **配置管理** | 修改即自动保存；支持 JSON 格式导出/导入（不含登录凭证，导入时保护运行中与待核对任务）与一键重置配置 |
| **版本与更新** | 启动后静默读取当前通道的 `version.json`；有新版本时提醒更新（Docker 版通过拉取对应 GHCR 标签更新镜像） |

> [!TIP]
> 演练创建、开机、克隆或连接 AI Agent 测试流程前，建议先开启 **参数配置 → 调试模式**（可按需叠加 **模拟有库存** 与 **模拟已有实例**），确认无误后再关闭以执行真实操作。

## 权限与隐私

- **油猴脚本**：`GM_xmlhttpRequest` 与 `@connect` 仅用于只读拉取 Release 的 `version.json` 与 `main` 分支的 `data/gpu-ranking.json`；不持久化 AutoDL 登录 Token。
- **Docker Web 与 MCP**：管理员密码、AutoDL 登录态、配置与 MCP Token 仅保存在你挂载的 `/data` 目录（权限 `700`）。MCP 端点强制 Bearer Token 鉴权；`autodl_get_instance_access` 受变更开关限制且密码/Token 永不写入审计日志。导出的配置不含凭证，导出的日志会自动脱敏敏感字段并掩码账号 ID。
- **剪贴板兼容**：在非 HTTPS 的局域网 HTTP 部署地址下自动回退至兼容复制方案。

## 开发与构建

```text
├── .github/workflows/release.yml   # push main 自动测试、构建、发布 Release 与多架构 GHCR 镜像
├── Dockerfile                      # 多阶段构建镜像（node:22-alpine，内置 /healthz 探针）
├── docker-compose.yml              # Docker Compose 默认部署模板（0.0.0.0:11451，挂载 ./data）
├── docker-entrypoint.sh            # 容器目录权限初始化入口
├── data/gpu-ranking.json           # GPU 性能天梯清单（映射、评分、简介、排名、算力指标）
├── docs/images/                    # README 浅色/深色圆角留白截图（28 张 WebP）
├── scripts/
│   ├── build.mjs                   # 零依赖打包器（userscript / web / server-core）
│   ├── release-notes.mjs           # Release 更新说明生成器
│   └── version-manifest.mjs        # latest / alpha version.json 生成器
├── src/
│   ├── config/                     # 构建常量与中英文文案（2 个模块）
│   ├── core/                       # 状态机、API、筛选、排行、实例、日志、配置与个人资料（11 个模块）
│   ├── runtime/                    # 浏览器端（browser.js）与 Web 客户端（web-client.js）
│   ├── server/                     # Node 服务、鉴权、会话持久化、调度宿主、路由与 Streamable HTTP MCP（7 个模块）
│   └── ui/                         # 样式、图标、组件壳层、公共 DOM 工具与视图模块（含 mcp / mcp-web）
└── tests/
    ├── core.test.cjs               # 核心逻辑、实例管理、排行聚合与回归测试
    └── server.test.cjs             # 存储、鉴权、Streamable HTTP MCP、Web 对齐与护栏测试
```

```bash
npm run build         # 构建油猴稳定版（dist/autodl-helper.user.js）
npm run build:alpha   # 构建油猴预览版（自动对齐远端序号 + 1）
npm run build:web     # 构建 Web 前端（dist/web/）
npm run build:server  # 构建服务端核心包（dist/server/core.mjs）
npm start             # 启动本地 Web + MCP 服务（默认 0.0.0.0:11451）
npm run check         # 构建全部目标并执行语法检查
npm test              # 构建并运行全部单元测试（76 项）
```

推送至 `main` 后，GitHub Actions 会根据 `package.json` 版本号自动发布油猴 Release 与多架构 Docker 镜像（`ghcr.io/realcwj/autodl-helper`）：

- **版本号递增**：按 `{版本号}` → `alpha`（`<nextPatch>-alpha.1`）→ `latest` 顺序发布 Release，并推送 `:alpha`、`:<版本号>` 与 `:latest` 镜像标签。
- **版本号未变**：原地更新 `alpha` Release、`alpha/version.json` 以及 `:alpha` 镜像标签。

## 反馈与致谢

- 问题与建议请提交至 [GitHub Issues](https://github.com/realcwj/AutoDL-Helper/issues)。
- 本项目基于 [JuntaoTang/AutoDL-GPU-Catcher](https://github.com/JuntaoTang/AutoDL-GPU-Catcher) 二次开发（该项目参考了 [Fo-OLLL/autodl-card-helper](https://github.com/Fo-OLLL/autodl-card-helper)），感谢各位原作者的开源贡献。
