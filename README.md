# AutoDL-Helper

**简体中文** | [English](README.en.md)

![Version](https://img.shields.io/badge/version-1.3.0-2563eb)

**AutoDL 助手**是面向 [AutoDL](https://www.autodl.com/) 普通容器实例的 Tampermonkey 脚本，提供多实例抢开机、按条件抢新实例、实例克隆、刷新恢复、中英文界面以及桌面/声音通知。界面采用固定展开尺寸、自适应系统浅色/深色模式的液态玻璃（SVG SDF 边缘折射与 RGB 色散）悬浮面板，内联 Bootstrap Icons 图标并在不支持 SVG `backdrop-filter` 的浏览器中自动回退为毛玻璃效果。

## 安装

1. 在 Chrome / Edge 安装 [Tampermonkey](https://www.tampermonkey.net/)。
2. 点击 [安装稳定版（latest）](https://github.com/realcwj/AutoDL-Helper/releases/download/latest/autodl-helper.user.js)，在油猴页面确认安装（脚本已配置 `@updateURL` / `@downloadURL` 指向对应通道，支持自动检查更新）。
   - 如需体验每次 `main` 提交自动构建的预览版，也可安装 [Alpha 预览版（alpha）](https://github.com/realcwj/AutoDL-Helper/releases/download/alpha/autodl-helper.user.js)（其更新地址独立指向 `alpha` 通道，面板顶部显示完整预览版本号如 `1.1.1-alpha.1`）。
3. 登录 [AutoDL 控制台](https://www.autodl.com/console/instance/list)，刷新页面，点击右下角圆形悬浮球打开控制面板。

如果第二步只显示源码：复制全部代码 → 油猴管理面板 → 添加新脚本 → 替换代码 → **Ctrl+S**。更新已有安装时直接编辑原条目。

没有出现悬浮球时，按油猴提示开启“允许用户脚本”或“开发者模式”，再刷新页面。

## 使用

控制面板包含 **个人信息 / 我的任务 / 创建任务 / MCP / 参数配置 / 运行日志** 6 个标签页（默认显示 **个人信息**），右上角展示 `realcwj/AutoDL-Helper` 开源仓库快捷入口，展开尺寸固定，切换页签不跳动：

- **创建任务**：仅负责创建可复用的任务配置，内置 **创建新实例（默认）/ 已有实例开机** 横向滑动切换条。
  - **创建新实例**：竖向渐进式步骤流，默认仅显示 **1 地区**，选择后依次带动画展开 **2 GPU 型号 → 3 镜像（官方基础镜像按 框架 → 版本 → Python → CUDA 逐级选择） → 4 规格与筛选（算力 / 价格 / 驱动 / 磁盘）**；多选地区或 GPU 时支持横向拖拽调整优先级，增减地区或同架构 GPU 时原地更新对应列表并保留有效选项；任务名称按所选项自动生成，也可手动修改。每个任务每次运行创建一台实例。
  - **已有实例开机**：选择一个或多个已有实例创建任务；处于无卡模式的实例在运行后会先关机，再尝试 GPU 开机。
  - **克隆**：在“已有实例开机”中选择克隆模式，自动复制系统盘与数据盘；源实例会先关机。
- **个人信息（默认页）**：固定展示当前登录账号的 **可用余额 / 冻结余额 / 代金券余额 / 可用优惠券**、基本信息（用户名、用户 ID、昵称、UUID、状态、手机、邮箱、微信绑定、注册/登录时间）、炼丹会员与认证（会员等级、成长值、实名/学生/企业认证及到期时间、教育邮箱）以及钱包与配额（累计消费、累计充值、汇款识别码、实例/子账号/镜像上限），空项留空保持各账号排版一致；未登录时提示并引导前往登录。
- **我的任务 / 运行日志**：创建的任务默认处于 **待启动** 状态，卡片采用分类规格网格与短 ID 标识，右侧可随时 **运行（展开下拉可直接调整连续运行次数，默认 2 次，支持 1–99，确认按钮显示为“运行”）/ 暂停 / 再次运行 / 删除**；**运行日志** 顶部提供统计卡片（容量条、可点击错误/警告计数、JS 内存使用条）、实时关键词搜索、带计数的分类筛选胶囊、按日期分组与左侧语义色条、行内展开 JSON **详情** 以及一键 **导出日志**（JSON 诊断包，自动脱敏凭证）；异常或超时后刷新页面可继续只读核对，避免重复下单。
- **MCP**：预留页签，待开发。

## 通知、语言、调试与运行

- **语言**：默认根据浏览器语言自动选择中文或英文，也可在 **参数配置 → 语言** 中通过横向滑动分段框切换 **浏览器默认 / 简体中文 / English** 并自动保存、即时生效。
- **外观**：默认跟随浏览器浅色/深色模式，也可在 **参数配置 → 外观** 中通过横向滑动分段框切换 **浏览器默认 / 浅色模式 / 深色模式** 并自动保存、跨标签页同步。
- **通知**：在 **参数配置 → 通知** 中可开关 **提示音** 与 **浏览器桌面通知**（默认开启桌面通知），点击 **测试通知** 可验证提醒并解锁提示音。面板展开时通知以浮层展示后自动飞入 **运行日志** 页签；面板折叠时在右下角悬浮球上方以气泡展示，所有通知均同步写入 **运行日志**。
- **调试模式**：在 **参数配置 → 调试模式** 中开启后，跳过开关机、下单、克隆与重试操作并模拟成功汇报；同时可开启 **模拟有库存**，直接跳过缺货与报价等待以便联调。
- **配置管理**：所有设置修改后自动保存；可在 **参数配置 → 配置管理** 中导出或导入 JSON 格式的设置与全部任务数据（含待启动/已暂停/已完成状态，不含登录凭证），或一键重置配置恢复默认（不影响已创建的云端实例与登录状态）。
- **版本与更新**：启动后静默检测当前通道 Release 的 `version.json` 清单；发现新版本时，折叠态在悬浮球上方显示可点击提示气泡，展开态在顶栏版本号气泡右上角显示红点，点击均可直达 **参数配置 → 版本与更新** 查看待更新内容或切换稳定版 / 测试版（`GM_xmlhttpRequest` 与 `@connect` 仅用于只读拉取 GitHub Release 上的 `version.json`）。
- 请保持浏览器运行且电脑不休眠；刷新页面后任务会自动恢复。

点击运行即授权自动操作并按 AutoDL 平台规则计费。抢到后实例仍会持续计费；取消任务不会关闭或释放已经创建的实例。

## 开发与构建

源码按职责拆分在 `src/`（`config/`、`core/`、`runtime/`、`ui/`），由零依赖脚本 `scripts/build.mjs` 根据 `package.json` 打包至 `dist/autodl-helper.user.js`：

```bash
npm run build        # 构建稳定版（更新链接指向 latest）
npm run build:alpha  # 构建预览版（更新链接指向 alpha，版本号自动对齐远端 alpha 序号 + 1）
npm run check        # 构建并校验语法
npm test             # 构建并运行 tests/core.test.cjs 单元测试
```

推送到 `main` 分支后，GitHub Actions（`.github/workflows/release.yml`）会自动构建并发布：版本号递增时按 `{版本号}` → `alpha`（重置为 `<nextPatch>-alpha.1` 基线及 `version.json`）→ `latest`（含 `version.json`）顺序发布，使 GitHub Releases 页面保持 `latest` → `alpha` → 最新正式版顺序；版本号未变时按每个 commit 一条独立记录原地更新 `alpha` 与 `alpha/version.json`。`latest/version.json` 仅维护正式版记录，`alpha/version.json` 仅维护测试版记录。

## 问题反馈

如遇问题或有改进建议，欢迎前往 [realcwj/AutoDL-Helper](https://github.com/realcwj/AutoDL-Helper) 或在 [GitHub Issues](https://github.com/realcwj/AutoDL-Helper/issues) 反馈（面板右上角提供快捷入口）。

## 致谢

本项目基于原始项目 [JuntaoTang/AutoDL-GPU-Catcher](https://github.com/JuntaoTang/AutoDL-GPU-Catcher) 二次开发（该项目参考了 [Fo-OLLL/autodl-card-helper](https://github.com/Fo-OLLL/autodl-card-helper) 开发），感谢各位原作者提供的开源实现与基础思路。
