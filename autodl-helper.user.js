// ==UserScript==
// @name         AutoDL 抢卡脚本
// @name:en      AutoDL Helper
// @namespace    autodl-card-helper
// @version      1.2.1
// @homepageURL  https://github.com/realcwj/AutoDL-Helper
// @supportURL   https://github.com/realcwj/AutoDL-Helper/issues
// @updateURL    https://raw.githubusercontent.com/realcwj/AutoDL-Helper/main/autodl-helper.user.js
// @downloadURL  https://raw.githubusercontent.com/realcwj/AutoDL-Helper/main/autodl-helper.user.js
// @description  多实例抢开机、多任务抢新实例、实例克隆、刷新恢复与桌面/声音通知
// @description:en  Multi-instance GPU startup, filtered instance creation, cloning, refresh recovery, and desktop/sound notifications
// @match        https://www.autodl.com/*
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addValueChangeListener
// @grant        GM_notification
// ==/UserScript==

(function () {
  'use strict';

  const VERSION = '1.2.1';
  const NAME = 'AutoDL 抢卡脚本';
  const KEY = 'autodl-helper-v1';
  const GiB = 1024 ** 3;
  const MIN_INTERVAL_SECONDS = 5;
  const DEFAULT_SETTINGS = { intervalSeconds: 10, sound: false, desktop: true, language: 'auto', debugMode: false, debugMockStock: false };
  const I18N = {
    appName: { zh: 'AutoDL 抢卡脚本', en: 'AutoDL Helper' },
    subCaption: { zh: '普通容器实例 · 按量计费 · 保持本页面打开', en: 'Standard container · Pay-as-you-go · Keep this tab open' },
    collapsePanel: { zh: '收起控制面板', en: 'Collapse panel' },
    close: { zh: '收起', en: 'Close' },
    closeNotice: { zh: '关闭提示', en: 'Dismiss notice' },
    clickToDismiss: { zh: '点击关闭', en: 'Click to dismiss' },
    launcherTitle: { zh: '{name} · {count} 待完成', en: '{name} · {count} pending' },
    pillWaitLogin: { zh: '等待登录', en: 'Sign in' },
    pillMonitoring: { zh: '监控中', en: 'Running' },
    pillWaitTurn: { zh: '等待轮次', en: 'Standby' },
    pillReady: { zh: '已就绪', en: 'Ready' },
    statusWaitLogin: { zh: '等待登录；已保存的任务继续保留', en: 'Waiting for sign-in; saved tasks are preserved' },
    statusLine: { zh: '{count} 个任务待完成 · {role} · {interval} 秒间隔', en: '{count} pending · {role} · {interval}s interval' },
    roleRunner: { zh: '此页面执行监控', en: 'active in this tab' },
    roleStandby: { zh: '等待执行轮次 / 其他页面监控', en: 'standby / another tab active' },
    tabTasks: { zh: '我的任务', en: 'My tasks' },
    tabCreate: { zh: '创建任务', en: 'Create task' },
    tabExisting: { zh: '抢开机', en: 'Start existing' },
    tabNew: { zh: '抢新实例', en: 'New instance' },
    tabSettings: { zh: '设置', en: 'Settings' },
    tabLogs: { zh: '日志', en: 'Logs' },
    statActive: { zh: '监控中', en: 'Active' },
    statSuccess: { zh: '已成功', en: 'Succeeded' },
    statCancelled: { zh: '已取消', en: 'Cancelled' },
    tasksLead: { zh: '两种模式独立完成。创建请求发出后，取消任务不会撤回请求或关闭实例。', en: 'Start and Create tasks finish independently. Once a create request is sent, cancelling does not undo it or shut down the instance.' },
    tasksEmpty: { zh: '还没有任务，前往“创建任务”开始。', en: 'No tasks yet. Open Create task to begin.' },
    logsEmpty: { zh: '暂无日志记录。', en: 'No logs yet.' },
    btnClearLogs: { zh: '清空日志', en: 'Clear logs' },
    logsCount: { zh: '共 {count} 条通知与运行记录', en: '{count} notification & runtime log(s)' },
    foreignTasks: { zh: '其他账号有 {count} 个待完成任务；切回对应账号后自动继续。', en: '{count} pending task(s) belong to another account and resume when you switch back.' },
    btnCancelTask: { zh: '取消任务', en: 'Cancel' },
    btnRemoveTask: { zh: '移除记录', en: 'Remove' },
    chipReconciling: { zh: '待核对', en: 'Verifying' },
    chipActive: { zh: '监控中', en: 'Active' },
    chipSuccess: { zh: '已成功', en: 'Succeeded' },
    chipCancelled: { zh: '已取消', en: 'Cancelled' },
    msgWaitFirstCheck: { zh: '等待首次检查', en: 'Waiting for first check' },
    msgCancelledWithIntent: { zh: '已取消，已发送创建请求请核对控制台', en: 'Cancelled; create request was sent, check console' },
    msgCancelledByUser: { zh: '已由你取消', en: 'Cancelled by user' },
    bubbleCancelIntent: { zh: '已取消：{name}，请核对控制台创建结果', en: 'Cancelled: {name}. Check console for any created instance.' },
    bubbleCancel: { zh: '已取消任务：{name}', en: 'Cancelled task: {name}' },
    bubbleRemoved: { zh: '已移除记录：{name}', en: 'Removed record: {name}' },
    bubbleSuccess: { zh: '抢卡成功：{name}', en: 'GPU ready: {name}' },
    bubbleClearedIntent: { zh: '已清除核对标记：{name}', en: 'Cleared verification flag: {name}' },
    metaNewLine1: { zh: '{gpus} · {count} 卡 · {regions}{mem}\n镜像：{image}', en: '{gpus} · {count} GPU · {regions}{mem}\nImage: {image}' },
    metaMemSuffix: { zh: ' · 内存≥{gb}GB', en: ' · RAM≥{gb}GB' },
    metaNewLine2: { zh: '实际额外扩容：{expand}GB · 主机可扩容≥{minExpand}GB{cpu}{cpuPer}', en: 'Extra disk: {expand}GB · Host max≥{minExpand}GB{cpu}{cpuPer}' },
    metaCpuSuffix: { zh: ' · 实例 CPU≥{n}核', en: ' · CPU≥{n}' },
    metaCpuPerSuffix: { zh: ' · 每卡 CPU≥{n}核', en: ' · CPU/GPU≥{n}' },
    metaPrice: { zh: '折后单卡价格：{min}–{max}元/小时', en: 'Discounted price/GPU: ¥{min}–{max}/hr' },
    priceNoLimit: { zh: '不限', en: 'any' },
    metaQuote: { zh: '下单前报价：{per}元/卡/小时 · GPU 合计{total}元/小时 · 数据盘{disk}元/天', en: 'Pre-order quote: ¥{per}/GPU/hr · GPU total ¥{total}/hr · Disk ¥{disk}/day' },
    metaClone: { zh: '克隆源：{src}\n系统盘＋数据盘 · 地区固定为源实例地区 · 原实例保留\n目标：{target}', en: 'Source: {src}\nSystem + data disk · Region locked to source · Source kept\nTarget: {target}' },
    metaCloneKeep: { zh: '沿用原型号和卡数', en: 'Keep source GPU & count' },
    metaCloneTarget: { zh: '{gpus} · {count} 卡{mem}', en: '{gpus} · {count} GPU{mem}' },
    metaInstance: { zh: '实例：{uuid}', en: 'Instance: {uuid}' },
    metaMarker: { zh: '创建核对名称：{marker}', en: 'Marker name: {marker}' },
    metaEventRetry: { zh: '{error}；通知稍后重试', en: '{error}; notification will retry' },
    btnReconcileRetry: { zh: '已核对未创建，重新尝试', en: 'Confirmed absent, retry' },
    btnReconcileDone: { zh: '已核对未创建，结束核对', en: 'Confirmed absent, finish' },
    confirmReconcileActive: { zh: '请先到控制台核对不存在名称为 {marker} 的实例和正在创建的实例。确认后重新发送创建请求？', en: 'Confirm in the console that no instance or pending creation named {marker} exists. Resend the create request?' },
    confirmReconcileCancel: { zh: '请先到控制台核对不存在名称为 {marker} 的实例和正在创建的实例。确认后结束核对？不会重新下单。', en: 'Confirm in the console that no instance or pending creation named {marker} exists. End verification without placing a new order?' },
    msgReconcileClearedActive: { zh: '你已核对未创建，继续抢卡', en: 'Confirmed absent; resuming search' },
    msgReconcileClearedCancel: { zh: '已取消；你已核对未创建', en: 'Cancelled; confirmed absent' },
    errCannotRemove: { zh: '任务仍在运行或创建结果待核对，暂不能移除记录', en: 'Task is still active or awaiting verification and cannot be removed yet' },
    gpuUnknown: { zh: '型号未知', en: 'Unknown GPU' },
    nonGpuMode: { zh: '无卡模式', en: 'No-GPU mode' },
    sourceSystemDisk: { zh: '源实例系统盘', en: 'Source system disk' },
    errCloneSourceInfo: { zh: '无法确认源实例的地区、显卡或数据盘容量，保留任务等待核对', en: 'Cannot verify source region, GPU, or data disk size; keeping task for review' },
    errTargetDiskUnknown: { zh: '目标主机的数据盘容量未知', en: 'Target host data disk capacity is unknown' },
    errNeedLogin: { zh: '请登录 AutoDL，任务会在登录后继续', en: 'Please sign in to AutoDL; tasks resume automatically after login' },
    errAccountChanged: { zh: '当前账号与任务所属账号不同，等待切回原账号', en: 'Signed-in account differs from the task owner; waiting to switch back' },
    errHttp: { zh: '接口 HTTP {status}', en: 'API HTTP {status}' },
    errInvalidResponse: { zh: '接口返回异常', en: 'Unexpected API response' },
    errNetwork: { zh: '网络中断或请求超时，等待下一轮核对', en: 'Network error or timeout; retrying on next cycle' },
    errInvalidPrice: { zh: '未读到有效折后报价', en: 'Could not read a valid discounted quote' },
    msgGpuSuccess: { zh: 'GPU 开机成功', en: 'GPU instance started' },
    logGpuSuccess: { zh: '{name}：GPU 开机成功 ({uuid})', en: '{name}: GPU started ({uuid})' },
    msgCancelledFound: { zh: '已取消；已找到创建实例，请核对控制台计费', en: 'Cancelled; created instance found, check console billing' },
    msgCancelledVerifying: { zh: '已取消；创建结果仍待核对：{marker}', en: 'Cancelled; verifying creation result: {marker}' },
    msgCreatedWaitGpu: { zh: '创建已受理，等待 GPU 运行', en: 'Creation accepted; waiting for GPU startup' },
    msgCreatedChecking: { zh: '创建已受理，正在核对实例列表', en: 'Creation accepted; verifying instance list' },
    msgCancelledSent: { zh: '已取消；创建请求已发送，请核对控制台', en: 'Cancelled; create request was sent, check console' },
    errGenericRetry: { zh: '发生异常，稍后重试', en: 'Unexpected error; retrying later' },
    msgDuplicateMarkers: { zh: '发现多个同名创建结果，请在控制台核对；任务保留', en: 'Multiple instances matched marker name; check console (task kept)' },
    msgVerifyingIntent: { zh: '创建结果待核对，持续查找实例 {marker}，不会重复下单', en: 'Verifying creation result for {marker}; will not duplicate order' },
    msgWaitSourceAppear: { zh: '等待源实例出现，未创建新实例', en: 'Waiting for source instance; no new instance created' },
    msgWaitSourceOff: { zh: '克隆前等待源实例关机；系统盘和数据盘都将复制', en: 'Waiting for source shutdown before cloning; both disks will be copied' },
    msgWaitFreeGpu: { zh: '等待符合条件的空闲 GPU', en: 'Waiting for a matching available GPU' },
    msgWaitPriceGpu: { zh: '等待折后单卡价格符合区间的空闲 GPU', en: 'Waiting for a matching GPU within price range' },
    msgCreating: { zh: '正在创建：{gpu} / {region}', en: 'Creating: {gpu} / {region}' },
    msgWaitInstanceAppear: { zh: '等待实例出现在列表中；请确认实例未被释放', en: 'Waiting for instance in list; ensure it was not released' },
    msgRetryClone: { zh: '重试原克隆实例，不重复创建', en: 'Retrying existing clone instance without duplicating' },
    msgWaitCloneData: { zh: 'GPU 已运行，等待数据盘复制完成：{status}', en: 'GPU running; waiting for data disk copy: {status}' },
    statusPendingConfirm: { zh: '状态待确认', en: 'pending' },
    msgWaitNonGpuOff: { zh: '等待无卡实例关机完成', en: 'Waiting for no-GPU instance to shut down' },
    msgRequestedNonGpuOff: { zh: '已请求关闭无卡实例，等待关机完成', en: 'Requested shutdown of no-GPU instance' },
    msgWaitPowerOn: { zh: '等待开机结果', en: 'Waiting for startup result' },
    msgPowerOnAccepted: { zh: '开机已受理，等待 GPU 运行', en: 'Startup accepted; waiting for GPU' },
    msgRetryInit: { zh: '请求重试创建原实例', en: 'Retrying initialization of existing instance' },
    msgWaitStatusChange: { zh: '等待实例状态变化：{status} / {mode}', en: 'Waiting for state change: {status} / {mode}' },
    modeUnknown: { zh: '模式未知', en: 'unknown mode' },
    errValidateRequired: { zh: '请选择 GPU、地区和镜像', en: 'Select GPU, region, and image' },
    errValidateGpuCount: { zh: 'GPU 数量必须为正整数', en: 'GPU count must be a positive integer' },
    errValidateDisk: { zh: '磁盘容量必须为非负整数', en: 'Disk size must be a non-negative integer' },
    errValidateMem: { zh: '最低内存容量必须为非负数', en: 'Minimum memory must be non-negative' },
    errValidateCpuPrice: { zh: 'CPU 核数和单卡价格必须为非负数', en: 'CPU cores and price must be non-negative' },
    errValidatePriceOrder: { zh: '单卡价格下限不能高于上限', en: 'Minimum price cannot exceed maximum price' },
    errValidatePriceDigits: { zh: '价格最多保留三位小数', en: 'Price supports up to 3 decimal places' },
    errValidateDriverMin: { zh: '请等待驱动加载完成并选择最低版本', en: 'Wait for drivers to load and pick a minimum version' },
    errValidateDriverExactEmpty: { zh: '请等待驱动加载完成并选择指定版本', en: 'Wait for drivers to load and pick exact version(s)' },
    errValidateDriverExactFormat: { zh: '驱动版本请用数字和点，多版本用逗号分隔', en: 'Driver versions must use digits and dots, separated by commas' },
    errUnlockAudio: { zh: '请点击“测试通知”解锁提示音', en: 'Click "Test notification" to unlock sound playback' },
    notifyTitle: { zh: 'AutoDL 抢卡成功：{name}', en: 'AutoDL GPU ready: {name}' },
    notifyBody: { zh: '实例 {uuid} 已进入 GPU 运行状态', en: 'Instance {uuid} is now running with GPU' },
    noInstances: { zh: '当前账号没有普通容器实例', en: 'No standard container instances in this account' },
    instanceGpuMeta: { zh: '{gpu} · {count} 卡', en: '{gpu} · {count} GPU' },
    modeExistingOpt: { zh: '原实例开机', en: 'Start existing instance' },
    modeCloneOpt: { zh: '克隆为新实例并开机（含数据盘）', en: 'Clone to new instance & start (with data disk)' },
    secSelectInstances: { zh: '选择已有实例', en: 'Select existing instances' },
    descSelectInstances: { zh: '可多选目标，每个实例都需要成功。', en: 'Select one or more targets; each must succeed.' },
    secStartExisting: { zh: '开始抢开机', en: 'Start task' },
    descStartExisting: { zh: '原实例开机：无卡模式会先关机。克隆模式：源实例先关机，在同地区其他主机创建按量计费实例，复制系统盘和数据盘；原实例保留。', en: 'Start mode shuts down no-GPU instances before starting with GPU. Clone mode shuts down the source, creates a pay-as-you-go instance in the same region copying both disks, and keeps the source.' },
    lblPowerMode: { zh: '开机方式', en: 'Mode' },
    btnStartSelected: { zh: '启动所选实例抢卡', en: 'Start selected instances' },
    errSelectInstance: { zh: '请先选择实例', en: 'Select at least one instance' },
    errLoginFirst: { zh: '请先登录 AutoDL', en: 'Please sign in to AutoDL first' },
    taskClonePrefix: { zh: '克隆：{name}', en: 'Clone: {name}' },
    msgWaitClone: { zh: '等待克隆（含数据盘）', en: 'Waiting to clone (with data disk)' },
    msgWaitStart: { zh: '等待抢开机', en: 'Waiting to start' },
    bubbleAddedExisting: { zh: '已添加 {count} 个抢开机任务', en: 'Added {count} start task(s)' },
    bubbleAddedClone: { zh: '已添加 {count} 个克隆任务', en: 'Added {count} clone task(s)' },
    bubbleAlreadyMonitored: { zh: '所选实例已在监控中', en: 'Selected instances are already monitored' },
    pickerRegionTitle: { zh: '可选地区 · 多选，↑↓调整地区优先级', en: 'Regions · multi-select, ↑↓ to prioritize' },
    pickerGpuTitle: { zh: '可选 GPU 型号 · 多选，↑↓调整优先级', en: 'GPUs · multi-select, ↑↓ to prioritize' },
    pickerCloneGpuTitle: { zh: '目标 GPU · 多选，↑↓调整优先级', en: 'Target GPUs · multi-select, ↑↓ to prioritize' },
    phTaskName: { zh: '例如：训练任务 A', en: 'e.g. Training job A' },
    optDriverAny: { zh: '不限制', en: 'Any' },
    optDriverMin: { zh: '最低版本', en: 'Minimum' },
    optDriverExact: { zh: '指定版本', en: 'Exact' },
    optLoadDriversFirst: { zh: '先读取已有驱动版本', en: 'Select GPU to load drivers' },
    optWaitDrivers: { zh: '等待自动加载驱动版本', en: 'Waiting for drivers…' },
    optPickMinDriver: { zh: '请选择最低驱动版本', en: 'Select minimum driver' },
    optNoDrivers: { zh: '没有可用的驱动版本', en: 'No drivers available' },
    hintSelectGpuForDrivers: { zh: '选择 GPU 后读取已有驱动版本。', en: 'Select GPU(s) to load available driver versions.' },
    hintLoadingDrivers: { zh: '正在加载主机显卡驱动…', en: 'Loading host driver versions…' },
    hintDriversLoaded: { zh: '读取到 {count} 个已有版本，包含当前无空闲卡主机的驱动。指定版本可多选。', en: 'Loaded {count} version(s), including hosts without idle GPUs. Exact mode supports multi-select.' },
    hintDriversEmpty: { zh: '未读到有效驱动版本，可保持“不限制”或稍后重试。', en: 'No valid driver versions found; keep "Any" or retry later.' },
    hintDriversFailed: { zh: '驱动读取失败，请重试。', en: 'Failed to load drivers; please retry.' },
    optImageBase: { zh: '官方基础镜像', en: 'Base image' },
    optImagePrivate: { zh: '我的私有镜像', en: 'Private image' },
    optImageWaitGpu: { zh: '选择 GPU 后自动加载镜像', en: 'Select GPU to load images' },
    optImageLoading: { zh: '正在自动加载镜像…', en: 'Loading images…' },
    optImagePick: { zh: '请选择镜像', en: 'Select an image' },
    optImageEmpty: { zh: '没有可用镜像', en: 'No images available' },
    hintSelectRegionFirst: { zh: '请先选择地区。', en: 'Select region(s) first.' },
    hintLoadingGpus: { zh: '正在加载所选地区的 GPU 型号…', en: 'Loading GPUs in selected regions…' },
    hintGpusLoaded: { zh: '所选地区共有 {count} 种 GPU 可选，暂时无空闲卡的型号也可以监控。', en: '{count} GPU model(s) available in selected regions; models with 0 idle GPUs can still be monitored.' },
    hintGpusEmpty: { zh: '这些地区没有可选 GPU，请更换地区。', en: 'No GPUs available in selected regions.' },
    hintGpusFailed: { zh: 'GPU 读取失败，请重试。', en: 'Failed to load GPUs; please retry.' },
    errPickGpuFirst: { zh: '先选择 GPU 型号', en: 'Select GPU model(s) first' },
    errPickRegionFirst: { zh: '请先选择地区', en: 'Select region(s) first' },
    errRegionSchema: { zh: '地区列表结构发生变化', en: 'Unexpected region list schema' },
    errImageSchema: { zh: '镜像列表结构发生变化', en: 'Unexpected image list schema' },
    errMixedArch: { zh: '同一任务的 GPU 需使用相同芯片厂商和 CPU 架构，以匹配镜像', en: 'All GPUs in one task must share the same chip vendor and CPU architecture' },
    errArchChanged: { zh: 'GPU 架构已更改，请重新读取镜像', en: 'GPU architecture changed; reload images' },
    lblMinDriver: { zh: '最低驱动版本', en: 'Min driver version' },
    lblGpuCount: { zh: '每个实例 GPU 数量', en: 'GPUs per instance' },
    lblMinMem: { zh: '实例最低内存（GB，0 不限制）', en: 'Min RAM (GB, 0 = any)' },
    hintMemFormula: { zh: '内存按每张 GPU 分配的容量 × 所选卡数计算，筛选实例总内存。', en: 'Calculated as RAM per GPU × selected GPU count.' },
    lblMinCpu: { zh: '实例 CPU 至少（核，0 不限制）', en: 'Min instance CPU (0 = any)' },
    lblMinCpuPerGpu: { zh: '每卡 CPU 至少（核，0 不限制）', en: 'Min CPU / GPU (0 = any)' },
    lblMinPrice: { zh: '折后单卡最低价（元/小时，0 不限制）', en: 'Min price / GPU (¥/hr, 0 = any)' },
    lblMaxPrice: { zh: '折后单卡最高价（元/小时，0 不限制）', en: 'Max price / GPU (¥/hr, 0 = any)' },
    hintPriceFormula: { zh: '使用当前账号的平台报价，计入账号折扣；区间包含上下限，两端填同值即精确匹配。数据盘日费单列，不计入单卡价格。', en: 'Uses account-discounted platform quotes (inclusive bounds; equal values match exactly). Data disk daily fee is listed separately.' },
    lblDriverFilter: { zh: '显卡驱动筛选', en: 'Driver filter' },
    lblMinExpand: { zh: '主机可扩容容量至少（GB）', en: 'Min host expandable disk (GB)' },
    lblExpand: { zh: '实际额外扩容（GB，0 使用基础盘）', en: 'Extra disk (GB, 0 = base)' },
    lblImageSource: { zh: '镜像来源', en: 'Image source' },
    lblImageUse: { zh: '使用的镜像', en: 'Image' },
    btnCreateNew: { zh: '添加并启动新实例任务', en: 'Create & start task' },
    defaultNewTaskName: { zh: '新实例任务 {n}', en: 'New instance task {n}' },
    bubbleNewStarted: { zh: '已启动新实例任务{suffix}', en: 'Started new instance task{suffix}' },
    secStep1: { zh: '选择地区', en: 'Regions' },
    descStep1: { zh: '选择需要监控的机房（多选可排序）。', en: 'Pick regions to monitor (multi-select, sortable).' },
    secStep2: { zh: '选择 GPU', en: 'GPUs' },
    descStep2: { zh: '只展示所选地区中存在的型号。', en: 'Shows models available in selected regions.' },
    secStep3: { zh: '设置筛选条件', en: 'Filters' },
    descStep3: { zh: '选择 GPU 后设置卡数、内存、CPU、折后单卡价、驱动与磁盘。', en: 'Set GPU count, RAM, CPU, discounted price, driver, and disk.' },
    secStep4: { zh: '选择镜像', en: 'Image' },
    descStep4: { zh: '支持官方基础镜像和私有镜像。', en: 'Base or private container images.' },
    secStep5: { zh: '创建监控任务', en: 'Create task' },
    descStep5: { zh: '抢到一个实例即完成此任务。', en: 'Completes once one instance is ready.' },
    lblTaskName: { zh: '任务名称', en: 'Task name' },
    newLead: { zh: '每个任务创建一个实例，可添加多个独立任务；抢卡时优先 GPU 型号，再按地区排序。', en: 'Each task creates one instance. Matching prioritizes GPU model order first, then region order.' },
    hintCloneSelectSource: { zh: '请先选择源实例，地区固定为源实例地区。', en: 'Select source instance(s); region is locked to source.' },
    hintCloneLoadingGpus: { zh: '正在自动加载源实例地区的 GPU…', en: 'Loading GPUs in source region…' },
    hintCloneGpusLoaded: { zh: '地区固定：{regions}。{extra}', en: 'Locked region: {regions}. {extra}' },
    hintCloneGpusMulti: { zh: '仅列出各源地区共同支持的卡型；每个任务在自己的源地区克隆。', en: 'Only GPUs common to all source regions are listed; each clones in its own region.' },
    hintCloneGpusSingle: { zh: '可选择该地区的其他卡型，暂时无空闲卡的型号也能监控。', en: 'Other models in this region can be selected, even with 0 idle GPUs.' },
    errCloneRegionUnknown: { zh: '无法确定源实例地区，暂不允许克隆', en: 'Cannot determine source region; cloning disabled' },
    errCloneNotReady: { zh: '请等待克隆目标卡型加载完成', en: 'Wait for target GPUs to finish loading' },
    hintCloneDriverWait: { zh: '选择目标 GPU 后自动加载已有驱动。', en: 'Select target GPU(s) to load drivers.' },
    hintCloneDriverLoading: { zh: '正在加载目标 GPU 的驱动…', en: 'Loading target GPU drivers…' },
    hintCloneDriverLoaded: { zh: '已加载 {count} 个驱动版本，指定版本可多选。', en: 'Loaded {count} driver version(s). Exact mode supports multi-select.' },
    hintCloneDriverEmpty: { zh: '暂无有效驱动版本，可选择“不限制”。', en: 'No valid driver versions found; keep "Any".' },
    optSelectGpuAutoLoad: { zh: '选择 GPU 后自动加载', en: 'Select GPU to load' },
    secCloneFilter: { zh: '克隆目标筛选', en: 'Clone target filters' },
    descCloneFilter: { zh: '可更换显卡和卡数；源实例地区及系统盘固定，不提供地区或镜像选择。', en: 'Change GPU model/count; source region and system disk stay fixed.' },
    lblCloneGpuCount: { zh: '克隆 GPU 数量', en: 'Clone GPU count' },
    lblCloneMinMem: { zh: '克隆实例最低内存（GB，0 不限制）', en: 'Min clone RAM (GB, 0 = any)' },
    hintCloneMem: { zh: '按每张 GPU 分配的内存 × 目标卡数筛选实例总内存。', en: 'Calculated as RAM per GPU × target GPU count.' },
    lblCloneDriverFilter: { zh: '克隆显卡驱动筛选', en: 'Clone driver filter' },
    lblCloneMinDriver: { zh: '克隆最低驱动版本', en: 'Min clone driver' },
    lblCloneMinExpand: { zh: '克隆主机可扩容容量至少（GB）', en: 'Min host expandable disk (GB)' },
    lblCloneExpand: { zh: '克隆实际额外扩容（GB）', en: 'Extra disk (GB)' },
    hintCloneDisk: { zh: '始终复制系统盘和数据盘。若所选扩容小于完整复制所需容量，会自动提高目标盘容量。', en: 'Both system and data disks are always copied. Target disk expands automatically if needed.' },
    secFrequency: { zh: '监控频率', en: 'Monitoring' },
    descFrequency: { zh: '所有任务共用一个检查间隔。', en: 'Shared polling interval for all tasks.' },
    lblInterval: { zh: '全局检查间隔（秒，最小 5，默认 10）', en: 'Global interval (seconds, min 5, default 10)' },
    secNotifications: { zh: '通知', en: 'Notifications' },
    descNotifications: { zh: '首次点击“测试通知”解锁声音；浏览器可能限制后台定时器和声音。', en: 'Click "Test notification" once to unlock sound; browsers may throttle background tabs.' },
    lblSound: { zh: '提示音', en: 'Sound alert' },
    lblDesktop: { zh: '浏览器桌面通知', en: 'Desktop notifications' },
    secLanguage: { zh: '语言', en: 'Language' },
    descLanguage: { zh: '默认根据浏览器语言自动选择，也可手动指定。', en: 'Follows your browser language by default, or override manually.' },
    lblLanguage: { zh: '界面语言', en: 'Display language' },
    optLangAuto: { zh: '浏览器默认', en: 'Browser default' },
    optLangZh: { zh: '简体中文', en: '简体中文' },
    optLangEn: { zh: 'English', en: 'English' },
    btnTestAlert: { zh: '测试通知', en: 'Test notification' },
    errInvalidInterval: { zh: '检查间隔应为至少 {min} 秒的整数', en: 'Interval must be an integer ≥ {min} seconds' },
    noticeSettingsSaved: { zh: '设置已自动保存', en: 'Settings saved' },
    notifyTestBody: { zh: '测试通知：通知已启用', en: 'Test notification: notifications are enabled' },
    noticeTestSent: { zh: '测试通知已发送', en: 'Test notification sent' },
    secConfigIO: { zh: '配置备份', en: 'Backup' },
    descConfigIO: { zh: '导出或导入 JSON 格式的设置与任务数据（不包含登录凭证）。', en: 'Export or import settings and tasks as JSON (excludes credentials).' },
    btnExportConfig: { zh: '导出配置', en: 'Export JSON' },
    btnImportConfig: { zh: '导入配置', en: 'Import JSON' },
    noticeExported: { zh: '配置已导出（{count} 个任务）', en: 'Exported config ({count} task(s))' },
    noticeImported: { zh: '配置已导入：设置已更新，导入 {added} 个任务，更新 {updated} 个任务{kept}', en: 'Imported config: settings updated, {added} added, {updated} updated{kept}' },
    noticeImportedKept: { zh: '（保留 {count} 个待核对任务未覆盖）', en: ' ({count} reconciling task(s) kept untouched)' },
    logConfigImported: { zh: '导入配置：新增 {added} 个任务，更新 {updated} 个任务', en: 'Imported config: {added} added, {updated} updated' },
    errImportJson: { zh: '配置文件不是有效的 JSON', en: 'Config file is not valid JSON' },
    errImportSchema: { zh: '配置文件格式不正确', en: 'Invalid config file schema' },
    errImportTask: { zh: '导入任务无效：{name}', en: 'Invalid task in config: {name}' },
    secDebug: { zh: '调试模式', en: 'Debug mode' },
    descDebug: { zh: '开启后仅执行只读查询，跳过开关机、下单、克隆与重试操作，并模拟成功汇报。', en: 'Runs read-only checks only, skips power, create, clone, and retry requests, and simulates success.' },
    lblDebugMode: { zh: '启用调试模式（不执行计费操作）', en: 'Enable debug mode (dry run, no charges)' },
    lblDebugMockStock: { zh: '模拟有库存（跳过缺货与报价等待）', en: 'Simulate stock (skip wait & quote)' },
    pillDebug: { zh: '调试模式', en: 'Dry run' },
    pillDebugMock: { zh: '调试模式 · 模拟库存', en: 'Dry run · Mock stock' },
    msgDebugMockStockCreate: { zh: '[调试模拟] 已跳过库存监控与真实下单，模拟命中：{gpu} / {region}', en: '[Dry run] Skipped stock wait & real order; simulated match: {gpu} / {region}' },
    logDebugMockStockCreate: { zh: '[调试模拟] {name}：已模拟有库存 ({gpu} / {region})，跳过监控与下单', en: '[Dry run] {name}: simulated stock ({gpu} / {region}); wait & order skipped' },
    msgDebugMockStockClone: { zh: '[调试模拟] 已跳过库存监控、源实例关机与真实克隆，模拟命中：{gpu} / {region}', en: '[Dry run] Skipped stock wait, shutdown & real clone; simulated match: {gpu} / {region}' },
    logDebugMockStockClone: { zh: '[调试模拟] {name}：已模拟有库存 ({gpu} / {region})，跳过监控、关机与克隆', en: '[Dry run] {name}: simulated stock ({gpu} / {region}); wait, shutdown & clone skipped' },
    chipSimulated: { zh: '模拟成功', en: 'Simulated' },
    noticeSettingsSavedDebug: { zh: '已自动保存（调试模式已开启，不会产生费用）', en: 'Saved (debug mode on; no charges)' },
    msgDebugCreateSuccess: { zh: '[调试模拟] 检测到可用 GPU，已跳过真实下单：{gpu} / {region}', en: '[Dry run] Matching GPU found; skipped real order: {gpu} / {region}' },
    logDebugCreateSuccess: { zh: '[调试模拟] {name}：检测到可用 GPU ({gpu} / {region})，已跳过下单', en: '[Dry run] {name}: matching GPU found ({gpu} / {region}); order skipped' },
    msgDebugCloneSuccess: { zh: '[调试模拟] 检测到可克隆目标，已跳过关机源实例与真实克隆：{gpu} / {region}', en: '[Dry run] Clone target found; skipped source shutdown & real clone: {gpu} / {region}' },
    logDebugCloneSuccess: { zh: '[调试模拟] {name}：检测到可克隆目标 ({gpu} / {region})，已跳过关机与克隆', en: '[Dry run] {name}: clone target found ({gpu} / {region}); shutdown & clone skipped' },
    msgDebugPowerOnSuccess: { zh: '[调试模拟] 已跳过真实 GPU 开机操作，模拟开机成功', en: '[Dry run] Skipped real GPU power-on; simulated success' },
    msgDebugPowerOnFromNonGpu: { zh: '[调试模拟] 检测到无卡实例，已跳过关机与 GPU 开机操作', en: '[Dry run] No-GPU instance detected; skipped shutdown & GPU power-on' },
    msgDebugRetryCloneSuccess: { zh: '[调试模拟] 已跳过克隆重试请求，模拟成功', en: '[Dry run] Skipped clone retry request; simulated success' },
    msgDebugInitSuccess: { zh: '[调试模拟] 已跳过实例初始化重试请求，模拟成功', en: '[Dry run] Skipped instance init retry request; simulated success' },
    logDebugActionSuccess: { zh: '[调试模拟] {name}：{detail}', en: '[Dry run] {name}: {detail}' },
    notifyDebugTitle: { zh: '[调试模拟] AutoDL 模拟成功：{name}', en: '[Dry run] AutoDL simulated: {name}' },
    notifyDebugBody: { zh: '调试模式已跳过计费操作（{uuid}）', en: 'Debug mode skipped billable actions ({uuid})' }
  };
  const detectBrowserLang = (nav = globalThis.navigator) => {
    const raw = String(nav?.languages?.[0] || nav?.language || '').trim().toLowerCase();
    return raw ? (raw.startsWith('zh') ? 'zh' : 'en') : 'zh';
  };
  const resolveLang = (pref, nav = globalThis.navigator) =>
    pref === 'zh' || pref === 'en' ? pref : detectBrowserLang(nav);
  let currentLang = 'zh';
  const setLang = lang => { currentLang = lang === 'en' ? 'en' : 'zh'; };
  const tr = (key, vars = {}) => {
    const entry = I18N[key];
    if (!entry) return key;
    const template = entry[currentLang] ?? entry.zh ?? key;
    return template.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
  };
  const active = t => t?.status === 'active';
  const awaitingReconciliation = t => t?.status === 'cancelled' && !!t.intent;
  const monitored = t => active(t) || awaitingReconciliation(t);
  const uid = () => globalThis.crypto.randomUUID();
  const fresh = () => ({ version: 1, nextCycleAt: 0, settings: { ...DEFAULT_SETTINGS }, tasks: [], events: [], logs: [] });
  const clone = x => JSON.parse(JSON.stringify(x));
  // 只有确认未受理的前置校验错误，才允许清除创建意图并再次下单。
  const rejectedCodes = new Set(['AuthorizeFailed', 'AccountChanged', 'TORecharge', 'TORealName', 'MachineGpuNumUpdateFailed']);
  const canRemoveTask = t => !!t && !active(t) && !t.intent;
  function appendLog(state, at, text, kind = 'neutral') {
    state.logs.unshift({ at, text, ...(kind && kind !== 'neutral' ? { kind } : {}) });
    state.logs = state.logs.slice(0, 100);
  }
  function removeTask(state, id) {
    const task = state.tasks.find(t => t.id === id);
    if (!task) return;
    if (!canRemoveTask(task)) throw new Error(tr('errCannotRemove'));
    state.tasks = state.tasks.filter(t => t.id !== id);
    state.events = state.events.filter(e => e.id !== id);
  }
  // 平台数据与主机筛选
  function compareVersion(a, b) {
    const parts = v => /^\d+(?:\.\d+)*$/.test(String(v).trim()) ? String(v).trim().split('.').map(Number) : null;
    const x = parts(a), y = parts(b);
    if (!x || !y) return null;
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const d = (x[i] || 0) - (y[i] || 0);
      if (d) return Math.sign(d);
    }
    return 0;
  }
  function groupRegions(rows) {
    const groups = new Map();
    for (const r of rows) {
      if (r.visible !== 'all' || r.used_for !== 'all') continue;
      const key = r.data_center || r.region_name;
      if (!groups.has(key)) groups.set(key, { id: key, name: r.region_name, signs: [] });
      groups.get(key).signs.push(r.region_sign);
    }
    return [...groups.values()];
  }
  function flattenImages(nodes, path = [], out = []) {
    for (const node of nodes) {
      const label = node.label_name;
      if (node.children) flattenImages(node.children, [...path, String(label)], out);
      else if (label && typeof label === 'object' && label.uuid) out.push({
        type: 'base', uuid: label.uuid, name: [...path, label.v].join(' / '),
        chip_corp: label.chip_corp, cpu_arch: label.cpu_arch, cuda: label.v
      });
    }
    return out;
  }
  function regionalGpuOptions(rows, catalog) {
    // 保留暂时没有空闲卡的型号，仍可用它建立持续监控任务。
    const names = new Set(rows.flatMap(row => Object.keys(row)));
    return catalog.filter(g => names.has(g.gpu_name) && g.chip_corp !== 'cpu')
      .map(g => ({ ...g, id: g.gpu_name, name: g.gpu_name }));
  }
  function availableDrivers(rows) {
    return [...new Set(rows.map(r => String(r.driver_version || '').trim()).filter(v => compareVersion(v, '0') !== null))]
      .sort((a, b) => compareVersion(b, a));
  }
  function instanceDisplay(row) {
    return { gpu: row.snapshot_gpu_alias_name || row.gpu_name || tr('gpuUnknown'),
      status: row.status, tone: row.status === 'running' ? 'running' : shutdownStates.has(row.status) ? 'shutdown' : 'pending',
      mode: row.start_mode === 'non_gpu' ? tr('nonGpuMode') : '', count: row.req_gpu_amount || '?' };
  }
  function priceRange(c) {
    return { min: c.minGpuPriceYuan ?? c.exactGpuPriceYuan ?? 0, max: c.maxGpuPriceYuan ?? c.exactGpuPriceYuan ?? 0 };
  }
  function matchesPrice(quote, c) {
    const { min, max } = priceRange(c);
    return (!min || quote.gpuHourlyMilli >= Math.round(min * 1000) * c.gpuCount) &&
      (!max || quote.gpuHourlyMilli <= Math.round(max * 1000) * c.gpuCount);
  }
  const yuan = milli => Number((milli / 1000).toFixed(4));
  function matchesMachine(m, c) {
    if (!c.gpus.includes(m.gpu_name) || !(m.gpu_idle_num >= c.gpuCount)) return false;
    if (c.minCpuCores > 0 && !(m.cpu_per_gpu * c.gpuCount >= c.minCpuCores)) return false;
    if (c.minCpuPerGpu > 0 && !(m.cpu_per_gpu >= c.minCpuPerGpu)) return false;
    if (c.minMemoryGb > 0 && !(m.mem_per_gpu * c.gpuCount >= c.minMemoryGb * GiB)) return false;
    if ([3, 4, 5, 6].includes(Number(m.on_line))) return false;
    if (m.max_instance_num != null && Number(m.max_instance_num) <= Number(m.binding_instance_num)) return false;
    if (!c.regions.some(r => r.signs.includes(m.region_sign))) return false;
    const expandGb = Math.max(c.minExpandGb, c.expandGb);
    if (expandGb > 0 && !(m.max_data_disk_expand_size >= expandGb * GiB)) return false;
    if (c.driver.mode === 'minimum') {
      const d = compareVersion(m.driver_version, c.driver.value);
      if (d === null || d < 0) return false;
    }
    if (c.driver.mode === 'exact' && !c.driver.value.split(/[,，\s]+/).some(v => compareVersion(m.driver_version, v) === 0)) return false;
    if (c.image.chip_corp && c.image.chip_corp !== m.chip_corp) return false;
    if (c.image.cpu_arch && c.image.cpu_arch !== m.cpu_arch) return false;
    // 没有 CUDA 筛选项；只排除网站明确不兼容的镜像/主机组合。
    if (m.chip_corp === 'nvidia' && c.image.cuda && m.highest_cuda_version) {
      const d = compareVersion(m.highest_cuda_version, c.image.cuda);
      if (d !== null && d < 0) return false;
    }
    return true;
  }
  function sortMachines(rows, c) {
    const rank = m => [c.gpus.indexOf(m.gpu_name), c.regions.findIndex(r => r.signs.includes(m.region_sign))];
    return rows.filter(m => matchesMachine(m, c)).sort((a, b) => {
      const x = rank(a), y = rank(b);
      return x[0] - y[0] || x[1] - y[1] || String(a.machine_id).localeCompare(String(b.machine_id));
    });
  }
  // 创建与克隆
  function createPayload(task, machine) {
    const c = task.config, disk = c.expandGb * GiB;
    return { instance_info: { machine_id: machine.machine_id, charge_type: 'payg', req_gpu_amount: c.gpuCount,
      base_image_uuid: c.image.type === 'base' ? c.image.uuid : '',
      private_image_uuid: c.image.type === 'private' ? c.image.uuid : '',
      reproduction_uuid: '', reproduction_id: 0, cg_application_uuid: '',
      cg_application_info: { image_name: '', current_version_id: 0, current_version: '', image_id: 0 },
      instance_name: task.marker, expand_data_disk: disk },
    price_info: { coupon_id_list: [], machine_id: machine.machine_id, charge_type: 'payg',
      duration: 1, num: c.gpuCount, expand_data_disk: disk } };
  }
  function isGpuRunning(row) { return row.status === 'running' && row.start_mode === 'gpu'; }
  function cloneSourceConfig(source, snapshot, regions) {
    const machine = snapshot.machine_info_snapshot, image = snapshot.image;
    const region = groupRegions(regions).find(r => r.signs.includes(source.region_sign));
    const gpu = machine?.gpu_name || source.snapshot_gpu_alias_name;
    const extra = Number(snapshot.expand_data_disk_size ?? source.expand_data_disk_size);
    const base = Number(machine?.max_instance_disk_size);
    if (!region || !gpu || !image || !Number.isInteger(source.req_gpu_amount) || source.req_gpu_amount < 1 ||
      !Number.isFinite(extra) || extra < 0 || !Number.isFinite(base) || base <= 0) {
      throw new Error(tr('errCloneSourceInfo'));
    }
    return { gpus: [gpu], gpuCount: source.req_gpu_amount, regions: [region], driver: { mode: 'any', value: '' },
      minExpandGb: 0, expandGb: Math.ceil(extra / GiB), sourceDataBytes: base + extra,
      image: { type: source.private_image_uuid ? 'private' : 'base', uuid: source.private_image_uuid || image.image_name || '',
        name: tr('sourceSystemDisk'), chip_corp: image.chip_corp, cpu_arch: image.cpu_arch, cuda: image.cuda_version },
      cloneImage: { base_image_uuid: image.image_type === 'public' ? image.image_name : '',
        private_image_uuid: source.private_image_uuid || '', reproduction_uuid: source.reproduction_uuid || '',
        reproduction_id: Number(source.reproduction_id) || 0, cg_application_uuid: snapshot.cg_application_uuid || '',
        cg_application_info: snapshot.cg_application_info || {} } };
  }
  function cloneTargetConfig(c, machine) {
    const base = Number(machine.max_instance_disk_size);
    if (!Number.isFinite(base) || base <= 0) return null;
    const expandGb = Math.max(c.expandGb, Math.ceil(Math.max(0, c.sourceDataBytes - base) / GiB));
    return { ...c, expandGb };
  }
  function applyCloneFilters(sourceConfig, filters) {
    if (!filters) return sourceConfig; // 兼容已保存的旧版克隆任务。
    const c = { ...sourceConfig, gpus: [...filters.gpus], gpuCount: filters.gpuCount,
      driver: { ...filters.driver }, minExpandGb: filters.minExpandGb, minMemoryGb: filters.minMemoryGb || 0,
      expandGb: Math.max(sourceConfig.expandGb, filters.expandGb) };
    validateNew({ ...c, image: { uuid: 'source-instance' } });
    return c; // 地区、镜像及源盘容量始终由源实例决定。
  }
  function clonePayload(task, machine) {
    const c = cloneTargetConfig(task.config, machine);
    if (!c) throw new Error(tr('errTargetDiskUnknown'));
    const payload = createPayload({ ...task, config: c }, machine);
    payload.instance_uuid = task.sourceUuid;
    Object.assign(payload.instance_info, c.cloneImage, { copy_data_disk_after_clone: true,
      keep_src_user_service_address_after_clone: false, ft_sparse: false });
    return payload;
  }
  function cloneDataReady(row) {
    return ['Succeed', 'Success'].includes(row.additional_info?.copy_data_disk_after_clone_status);
  }
  const shutdownStates = new Set(['shutdown', 'shutdown_by_starting_error', 'shutdown_by_running_error']);
  // API
  class ApiError extends Error {
    constructor(message, code = 'NetworkError', uncertain = false) {
      super(message); this.code = code; this.uncertain = uncertain;
    }
  }
  class Api {
    constructor(session, fetcher = (...args) => globalThis.fetch(...args)) { this.session = session; this.fetcher = fetcher; }
    async call(path, body, account) {
      const session = this.session();
      if (!session.token || !session.account) throw new ApiError(tr('errNeedLogin'), 'AuthorizeFailed');
      if (account && account !== session.account) throw new ApiError(tr('errAccountChanged'), 'AccountChanged');
      if (session.subUser) path = path.replace('/api/v1/', '/api/v1/sub_user/');
      const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 15_000);
      try {
        const res = await this.fetcher(path, { method: body === undefined ? 'GET' : 'POST', credentials: 'include',
          headers: { Authorization: session.token, AppVersion: session.appVersion, 'Content-Type': 'application/json' },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: controller.signal });
        if (!res.ok) throw new ApiError(tr('errHttp', { status: res.status }), `HTTP${res.status}`, ![401, 403].includes(res.status));
        const json = await res.json();
        if (json.code !== 'Success') throw new ApiError(String(json.msg || json.code || tr('errInvalidResponse')).slice(0, 240), json.code || 'InvalidResponse', !rejectedCodes.has(json.code));
        return json.data;
      } catch (error) {
        if (error instanceof ApiError) throw error;
        throw new ApiError(tr('errNetwork'), 'NetworkError', true);
      } finally { clearTimeout(timer); }
    }
    async pages(path, body, account) {
      const result = [];
      for (let page = 1; ; page++) {
        const { list, page_size = 90, result_total } = await this.call(path, { ...body, page_index: page, page_size: 90 }, account);
        result.push(...list);
        if (!list.length || (result_total != null ? result.length >= result_total : list.length < page_size)) return result;
      }
    }
    instances(account) { return this.pages('/api/v1/instance', { status: [], charge_type: [], name: '', sub_name: '' }, account); }
    machines(c, account, includeBusy = false) { return this.pages('/api/v1/user/machine/list', {
      charge_type: 'payg', gpu_type_name: c.gpus, gpu_idle_num: includeBusy ? 0 : c.gpuCount,
      region_sign_list: c.regions.flatMap(r => r.signs), default_order: true,
      machine_tag_name: [], mount_net_disk: false, cpu_arch: [], chip_corp: [],
      instance_disk_size_order: '', date_range: '', date_from: '', date_to: '', pay_price_order: '', gpu_idle_type: ''
    }, account); }
    powerOn(uuid, account) { return this.call('/api/v1/instance/power_on', { instance_uuid: uuid }, account); }
    powerOff(uuid, account) { return this.call('/api/v1/instance/power_off', { instance_uuid: uuid }, account); }
    async quote(task, machine) {
      const payload = task.kind === 'clone' ? clonePayload(task, machine) : createPayload(task, machine);
      const data = await this.call('/api/v1/order/price/preview', payload.price_info, task.account);
      // 与官网一致，最后一条 instance 折扣记录给出最终 GPU 费用。
      const instance = data.discount_list.filter(d => d.product_type === 'instance').at(-1);
      const gpuHourlyMilli = instance ? instance.origin_price - instance.total_reduction : data.origin_price;
      if (!(gpuHourlyMilli >= 0)) throw new ApiError(tr('errInvalidPrice'), 'InvalidPrice');
      return { gpuHourlyMilli, diskDailyMilli: data.data_disk_info?.data_disk_deal_daily_price || 0 };
    }
    create(task, m) { return this.call('/api/v1/order/instance/create/payg', createPayload(task, m), task.account); }
    clone(task, m) { return this.call('/api/v1/order/instance/clone/payg', clonePayload(task, m), task.account); }
    snapshot(uuid, account) { return this.call(`/api/v1/instance/snapshot?instance_uuid=${encodeURIComponent(uuid)}`, undefined, account); }
    regions(account) { return this.call('/api/v1/region/list', undefined, account); }
    retryClone(uuid, account) { return this.call('/api/v1/instance/clone/retry', { instance_uuid: uuid }, account); }
    init(uuid, account) { return this.call('/api/v1/instance/init', { instance_uuid: uuid }, account); }
  }
  // 任务状态机
  class Engine {
    constructor({ api, read, update, now = Date.now }) { Object.assign(this, { api, read, update, now }); }
    async patch(id, fn) {
      return this.update(s => { const task = s.tasks.find(t => t.id === id); if (task && active(task)) return fn(task, s); });
    }
    async message(id, text) { await this.patch(id, t => { t.message = text; }); }
    async success(id, instance) {
      await this.patch(id, (t, s) => {
        t.status = 'success'; t.simulated = false; t.instanceUuid = instance.uuid; t.message = tr('msgGpuSuccess'); t.completedAt = this.now();
        s.events.push({ id: t.id, taskName: t.name, instanceUuid: instance.uuid, createdAt: this.now(),
          desktop: false, sound: false });
        appendLog(s, this.now(), tr('logGpuSuccess', { name: t.name, uuid: instance.uuid }), 'ok');
      });
    }
    async simulatedSuccess(id, instanceUuid, message, logText, quote = null) {
      await this.patch(id, (t, s) => {
        if (quote) t.quote = quote;
        t.intent = null;
        t.status = 'success';
        t.simulated = true;
        t.instanceUuid = instanceUuid;
        t.message = message;
        t.completedAt = this.now();
        s.events.push({ id: t.id, taskName: t.name, instanceUuid, simulated: true, createdAt: this.now(),
          desktop: false, sound: false });
        appendLog(s, this.now(), logText, 'warn');
      });
    }
    async reconcileCancelled(id, rows) {
      await this.update(s => {
        const task = s.tasks.find(t => t.id === id);
        if (!awaitingReconciliation(task)) return;
        const found = rows.filter(row => row.name === task.marker);
        if (found.length === 1) { task.instanceUuid = found[0].uuid; task.intent = null; }
        task.message = found.length === 1 ? tr('msgCancelledFound') : tr('msgCancelledVerifying', { marker: task.marker });
      });
      // 仅核对已发出请求的结果，不执行开机、关机或重新创建。
    }
    async recordCreation(id, result) {
      const uuid = typeof result === 'string' ? result : result?.instance_uuid || result?.uuid;
      // 即使任务在请求期间被取消，也保留服务器返回的实例 UUID。
      await this.update(s => {
        const task = s.tasks.find(t => t.id === id);
        if (!task) return;
        if (uuid) { task.instanceUuid = uuid; task.intent = null; }
        task.message = active(task) ? tr(uuid ? 'msgCreatedWaitGpu' : 'msgCreatedChecking') : tr('msgCancelledSent');
      });
    }
    async handleError(id, error) {
      await this.patch(id, (t, s) => {
        t.errors = (t.errors || 0) + 1;
        t.nextAt = this.now() + Math.min(300_000, s.settings.intervalSeconds * 1000 * 2 ** Math.min(t.errors - 1, 5));
        const text = error.message || tr('errGenericRetry');
        if (t.message !== text) appendLog(s, this.now(), `${t.name}：${text}`, 'error');
        t.message = text;
      });
    }
    async step(id) {
      let t = this.read().tasks.find(t => t.id === id);
      if (!monitored(t) || (t.nextAt || 0) > this.now()) return;
      const debug = Boolean(this.read().settings?.debugMode);
      const mockStock = debug && Boolean(this.read().settings?.debugMockStock);
      try {
        const rows = await this.api.instances(t.account);
        t = this.read().tasks.find(t => t.id === id);
        if (awaitingReconciliation(t)) { await this.reconcileCancelled(id, rows); return; }
        if (!t || !active(t)) return;
        if (['new', 'clone'].includes(t.kind) && !t.instanceUuid) {
          const found = rows.filter(r => r.name === t.marker);
          if (found.length > 1) { await this.message(id, tr('msgDuplicateMarkers')); return; }
          if (found.length === 1) {
            await this.patch(id, t => { t.instanceUuid = found[0].uuid; t.intent = null; });
            t = this.read().tasks.find(t => t.id === id);
            if (!active(t)) return;
          } else if (t.intent) {
            await this.message(id, tr('msgVerifyingIntent', { marker: t.marker })); return;
          } else {
            if (mockStock) {
              const isClone = t.kind === 'clone';
              const source = isClone ? rows.find(r => r.uuid === t.sourceUuid) : null;
              const gpu = isClone ? (t.targetFilters?.gpus?.[0] || source?.snapshot_gpu_alias_name || 'DEBUG-GPU') : (t.config.gpus?.[0] || 'DEBUG-GPU');
              const region = isClone ? (source?.region_sign || 'DEBUG-REGION') : (t.config.regions?.[0]?.name || t.config.regions?.[0]?.signs?.[0] || 'DEBUG-REGION');
              await this.simulatedSuccess(
                id,
                'DEBUG-DRY-RUN',
                tr(isClone ? 'msgDebugMockStockClone' : 'msgDebugMockStockCreate', { gpu, region }),
                tr(isClone ? 'logDebugMockStockClone' : 'logDebugMockStockCreate', { name: t.name, gpu, region })
              );
              return;
            }
            if (t.kind === 'clone') {
              const source = rows.find(r => r.uuid === t.sourceUuid);
              if (!source) { await this.message(id, tr('msgWaitSourceAppear')); return; }
              if (!debug && !shutdownStates.has(source.status)) {
                if (source.status === 'running' && (!t.lastAction || this.now() - t.lastAction.at >= 60_000)) {
                  if (!await this.patch(id, t => { t.lastAction = { type: 'off', at: this.now() }; return true; })) return;
                  await this.api.powerOff(source.uuid, t.account);
                }
                await this.message(id, tr('msgWaitSourceOff')); return;
              }
              const config = applyCloneFilters(cloneSourceConfig(source, await this.api.snapshot(source.uuid, t.account), await this.api.regions(t.account)), t.targetFilters);
              if (!await this.patch(id, task => { task.config = config; return true; })) return;
              t = this.read().tasks.find(t => t.id === id);
              if (!active(t)) return;
            }
            const inventory = await this.api.machines(t.config, t.account);
            const machines = t.kind === 'clone' ? sortMachines(inventory.filter(m => {
              const c = cloneTargetConfig(t.config, m);
              return c && m.machine_id !== rows.find(r => r.uuid === t.sourceUuid)?.machine_id && matchesMachine(m, c);
            }), t.config) : sortMachines(inventory, t.config);
            if (!machines.length) { await this.message(id, tr('msgWaitFreeGpu')); return; }
            let machine, quote;
            for (const candidate of machines) {
              if (!active(this.read().tasks.find(t => t.id === id))) return;
              const candidateQuote = await this.api.quote(t, candidate);
              if (matchesPrice(candidateQuote, t.config)) { machine = candidate; quote = candidateQuote; break; }
            }
            if (!machine) { await this.message(id, tr('msgWaitPriceGpu')); return; }
            if (debug) {
              const region = machine.region_name || machine.region_sign;
              const isClone = t.kind === 'clone';
              await this.simulatedSuccess(
                id,
                'DEBUG-DRY-RUN',
                tr(isClone ? 'msgDebugCloneSuccess' : 'msgDebugCreateSuccess', { gpu: machine.gpu_name, region }),
                tr(isClone ? 'logDebugCloneSuccess' : 'logDebugCreateSuccess', { name: t.name, gpu: machine.gpu_name, region }),
                quote
              );
              return;
            }
            const prepared = await this.patch(id, t => {
              t.quote = quote;
              t.intent = { at: this.now(), machineId: machine.machine_id };
              t.message = tr('msgCreating', { gpu: machine.gpu_name, region: machine.region_name || machine.region_sign });
              return clone(t);
            });
            if (!prepared || !active(this.read().tasks.find(t => t.id === id))) return;
            try {
              const result = prepared.kind === 'clone' ? await this.api.clone(prepared, machine) : await this.api.create(prepared, machine);
              await this.recordCreation(id, result);
            } catch (error) {
              if (error instanceof ApiError && error.uncertain === false) await this.update(s => {
                const task = s.tasks.find(t => t.id === id); if (task) task.intent = null;
              });
              throw error;
            }
            return;
          }
        }
        const row = rows.find(r => r.uuid === t.instanceUuid);
        if (!row) { await this.message(id, tr('msgWaitInstanceAppear')); return; }
        if (t.kind === 'clone' && row.status === 'created_clone_failed') {
          if (debug) {
            const msg = tr('msgDebugRetryCloneSuccess');
            await this.simulatedSuccess(id, row.uuid, msg, tr('logDebugActionSuccess', { name: t.name, detail: msg })); return;
          }
          if (t.lastAction?.type === 'retryClone' && this.now() - t.lastAction.at < 60_000) return;
          if (!await this.patch(id, t => { t.lastAction = { type: 'retryClone', at: this.now() }; return true; })) return;
          await this.api.retryClone(row.uuid, t.account); await this.message(id, tr('msgRetryClone')); return;
        }
        if (isGpuRunning(row)) {
          if (t.kind === 'clone' && !cloneDataReady(row)) {
            await this.message(id, tr('msgWaitCloneData', { status: row.additional_info?.copy_data_disk_after_clone_status || tr('statusPendingConfirm') })); return;
          }
          await this.success(id, row); return;
        }
        if (row.status === 'running' && row.start_mode === 'non_gpu') {
          if (debug) {
            const msg = tr('msgDebugPowerOnFromNonGpu');
            await this.simulatedSuccess(id, row.uuid, msg, tr('logDebugActionSuccess', { name: t.name, detail: msg })); return;
          }
          if (t.lastAction?.type === 'off' && this.now() - t.lastAction.at < 60_000) {
            await this.message(id, tr('msgWaitNonGpuOff')); return;
          }
          if (!await this.patch(id, t => { t.lastAction = { type: 'off', at: this.now() }; return true; })) return;
          await this.api.powerOff(row.uuid, t.account);
          await this.message(id, tr('msgRequestedNonGpuOff'));
        } else if (shutdownStates.has(row.status)) {
          if (debug) {
            const msg = tr('msgDebugPowerOnSuccess');
            await this.simulatedSuccess(id, row.uuid, msg, tr('logDebugActionSuccess', { name: t.name, detail: msg })); return;
          }
          if (t.lastAction?.type === 'on' && this.now() - t.lastAction.at < 30_000) {
            await this.message(id, tr('msgWaitPowerOn')); return;
          }
          if (!await this.patch(id, t => { t.lastAction = { type: 'on', at: this.now() }; return true; })) return;
          try { await this.api.powerOn(row.uuid, t.account); }
          catch (error) {
            if (error instanceof ApiError && error.uncertain === false) await this.patch(id, t => { t.lastAction = null; });
            throw error;
          }
          await this.message(id, tr('msgPowerOnAccepted'));
        } else if (['new', 'clone'].includes(t.kind) && ['create_failed', 're_init_failed'].includes(row.status)) {
          if (debug) {
            const msg = tr('msgDebugInitSuccess');
            await this.simulatedSuccess(id, row.uuid, msg, tr('logDebugActionSuccess', { name: t.name, detail: msg })); return;
          }
          if (t.lastAction?.type === 'init' && this.now() - t.lastAction.at < 60_000) return;
          if (!await this.patch(id, t => { t.lastAction = { type: 'init', at: this.now() }; return true; })) return;
          await this.api.init(row.uuid, t.account);
          await this.message(id, tr('msgRetryInit'));
        } else await this.message(id, tr('msgWaitStatusChange', { status: row.status, mode: row.start_mode || tr('modeUnknown') }));
        await this.patch(id, t => { t.errors = 0; });
      } catch (error) {
        await this.handleError(id, error);
      }
    }
    async tick() {
      // 每个目标一轮最多一个写请求，独立完成；顺序提交避免库存和创建请求互相竞争。
      for (const t of this.read().tasks.filter(monitored)) await this.step(t.id);
    }
  }
  function validateNew(c) {
    if (!c.gpus?.length || !c.regions?.length || !c.image?.uuid) throw new Error(tr('errValidateRequired'));
    if (!Number.isInteger(c.gpuCount) || c.gpuCount < 1) throw new Error(tr('errValidateGpuCount'));
    if (![c.minExpandGb, c.expandGb].every(x => Number.isInteger(x) && x >= 0)) throw new Error(tr('errValidateDisk'));
    if (c.minMemoryGb !== undefined && (!Number.isFinite(c.minMemoryGb) || c.minMemoryGb < 0)) throw new Error(tr('errValidateMem'));
    for (const key of ['minCpuCores', 'minCpuPerGpu', 'minGpuPriceYuan', 'maxGpuPriceYuan']) {
      if (c[key] !== undefined && (!Number.isFinite(c[key]) || c[key] < 0)) throw new Error(tr('errValidateCpuPrice'));
    }
    const { min, max } = priceRange(c);
    if (max > 0 && min > max) throw new Error(tr('errValidatePriceOrder'));
    if ([min, max].some(v => Math.abs(v * 1000 - Math.round(v * 1000)) > 1e-8)) throw new Error(tr('errValidatePriceDigits'));
    if (c.driver.mode === 'minimum' && compareVersion(c.driver.value, '0') === null) throw new Error(tr('errValidateDriverMin'));
    if (c.driver.mode === 'exact' && !c.driver.value.split(/[,，\s]+/).filter(Boolean).length) throw new Error(tr('errValidateDriverExactEmpty'));
    if (c.driver.mode === 'exact' && c.driver.value.split(/[,，\s]+/).filter(Boolean).some(v => compareVersion(v, '0') === null)) throw new Error(tr('errValidateDriverExactFormat'));
  }
  function normalizeSettings(raw = {}) {
    const interval = Number(raw?.intervalSeconds);
    const intervalSeconds = Number.isInteger(interval) && interval >= MIN_INTERVAL_SECONDS ? interval : DEFAULT_SETTINGS.intervalSeconds;
    const language = ['auto', 'zh', 'en'].includes(raw?.language) ? raw.language : DEFAULT_SETTINGS.language;
    return {
      intervalSeconds,
      sound: Boolean(raw?.sound),
      desktop: raw?.desktop !== undefined ? Boolean(raw.desktop) : DEFAULT_SETTINGS.desktop,
      language,
      debugMode: Boolean(raw?.debugMode),
      debugMockStock: Boolean(raw?.debugMockStock)
    };
  }
  function buildExportData(state, nowIso = new Date().toISOString()) {
    return {
      format: 'autodl-helper-config',
      version: 1,
      exportedAt: nowIso,
      settings: normalizeSettings(state?.settings),
      tasks: clone(Array.isArray(state?.tasks) ? state.tasks : [])
    };
  }
  function applyImportedConfig(state, payload, now = Date.now()) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error(tr('errImportSchema'));
    const hasSettings = payload.settings !== undefined;
    const hasTasks = payload.tasks !== undefined;
    if (!hasSettings && !hasTasks) throw new Error(tr('errImportSchema'));
    if (payload.format !== undefined && payload.format !== 'autodl-helper-config') throw new Error(tr('errImportSchema'));
    let nextSettings = normalizeSettings(state.settings);
    if (hasSettings) {
      if (!payload.settings || typeof payload.settings !== 'object' || Array.isArray(payload.settings)) throw new Error(tr('errImportSchema'));
      if (payload.settings.intervalSeconds !== undefined) {
        const n = Number(payload.settings.intervalSeconds);
        if (!Number.isInteger(n) || n < MIN_INTERVAL_SECONDS) throw new Error(tr('errInvalidInterval', { min: MIN_INTERVAL_SECONDS }));
      }
      nextSettings = normalizeSettings({ ...state.settings, ...payload.settings });
    }
    const incomingTasks = [];
    if (hasTasks) {
      if (!Array.isArray(payload.tasks)) throw new Error(tr('errImportSchema'));
      for (const t of payload.tasks) {
        const validTask = t && typeof t === 'object' &&
          typeof t.id === 'string' && t.id.trim() &&
          typeof t.name === 'string' && t.name.trim() &&
          typeof t.account === 'string' &&
          ['existing', 'new', 'clone'].includes(t.kind) &&
          ['active', 'success', 'cancelled'].includes(t.status);
        if (!validTask) throw new Error(tr('errImportTask', { name: String(t?.name || t?.id || '?') }));
        if (t.kind === 'new') validateNew(t.config);
        incomingTasks.push(clone(t));
      }
    }
    state.settings = nextSettings;
    let added = 0, updated = 0, kept = 0;
    for (const task of incomingTasks) {
      const idx = state.tasks.findIndex(x => x.id === task.id);
      if (idx < 0) { state.tasks.push(task); added++; }
      else if (state.tasks[idx].intent) { kept++; }
      else { state.tasks[idx] = task; updated++; }
    }
    appendLog(state, now, tr('logConfigImported', { added, updated }), 'ok');
    return { added, updated, kept };
  }
  // 无需构建即可在 Node 中测试业务逻辑；浏览器执行从此处开始。
  if (typeof module === 'object' && module.exports) {
    module.exports = { VERSION, NAME, DEFAULT_SETTINGS, I18N, detectBrowserLang, resolveLang, setLang, tr, Api, ApiError, Engine, fresh, compareVersion, matchesMachine, sortMachines, createPayload,
      cloneSourceConfig, cloneTargetConfig, clonePayload, cloneDataReady, applyCloneFilters,
      groupRegions, regionalGpuOptions, availableDrivers, instanceDisplay, flattenImages, isGpuRunning, validateNew, canRemoveTask, removeTask, priceRange, matchesPrice,
      normalizeSettings, buildExportData, applyImportedConfig }; return;
  }
  if (window.top !== window.self || document.getElementById('autodl-helper-host')) return;

  // 浏览器存储与通知
  function session() {
    try {
      const user = JSON.parse(localStorage.getItem('user') || '{}');
      const identity = user.uuid || user.id;
      return { token: localStorage.getItem('token'), account: identity ? `${identity}:${user.sub_name || ''}` : '',
        subUser: !!user.sub_name, appVersion: JSON.parse(localStorage.getItem('app_version') || '{}').version || '0.0.0' };
    } catch { return { token: null, account: '' }; }
  }
  const read = () => GM_getValue(KEY, fresh());
  setLang(resolveLang(read().settings?.language));
  let onState = () => {};
  async function update(fn) {
    return navigator.locks.request(`${KEY}-state`, async () => {
      const s = read(), result = fn(s); GM_setValue(KEY, s); onState(); return result;
    });
  }
  const api = new Api(session), engine = new Engine({ api, read, update });
  let audio;
  async function enableSound() {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    await audio.resume();
  }
  async function beep() {
    await enableSound();
    if (audio.state !== 'running') throw new Error(tr('errUnlockAudio'));
    for (const offset of [0, 0.25, 0.5]) {
      const o = audio.createOscillator(), gain = audio.createGain();
      o.type = 'sine'; o.frequency.value = 880; gain.gain.value = 0.08;
      o.connect(gain); gain.connect(audio.destination); o.start(audio.currentTime + offset); o.stop(audio.currentTime + offset + 0.15);
    }
  }
  async function dispatchEvents() {
    for (const event of read().events) {
      const settings = read().settings;
      const title = tr(event.simulated ? 'notifyDebugTitle' : 'notifyTitle', { name: event.taskName });
      const text = tr(event.simulated ? 'notifyDebugBody' : 'notifyBody', { uuid: event.instanceUuid });
      if (!event.desktop && settings.desktop) {
        try {
          GM_notification({ title, text, timeout: 10000 });
          await update(s => { const e = s.events.find(e => e.id === event.id); if (e) e.desktop = true; });
        } catch { /* 通知权限异常不影响声音和其他任务。 */ }
      }
      if (!event.sound && settings.sound) {
        try { await beep(); await update(s => { const e = s.events.find(e => e.id === event.id); if (e) e.sound = true; }); }
        catch { /* 浏览器的自动播放限制不会影响抢卡；面板提醒用户解锁声音。 */ }
      }
    }
  }
  let runner = false, busy = false, loopTimer;
  async function loop() {
    if (busy) return;
    clearTimeout(loopTimer);
    busy = true;
    try {
      await navigator.locks.request(`${KEY}-runner`, { ifAvailable: true }, async lock => {
        runner = !!lock; renderTasks(); if (!lock) return;
        if ((read().nextCycleAt || 0) > Date.now()) return;
        await update(s => { s.nextCycleAt = Date.now() + s.settings.intervalSeconds * 1000; });
        await engine.tick(); await dispatchEvents();
        await update(s => { s.nextCycleAt = Date.now() + s.settings.intervalSeconds * 1000; });
      });
    } catch (error) { notice(error.message, 'error'); }
    finally { busy = false; loopTimer = setTimeout(loop, Math.max(MIN_INTERVAL_SECONDS, Number(read().settings.intervalSeconds) || DEFAULT_SETTINGS.intervalSeconds) * 1000); }
  }

  // 界面
  const BUBBLE_TTL_MS = 3800;
  const BUBBLE_ERROR_TTL_MS = 6000;
  const BUBBLE_MAX_CLOSED = 4;
  const BUBBLE_MAX_OPEN = 3;
  const ICON_SLIDERS = '<svg class="fab-icon fab-icon-main" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" y1="6" x2="20" y2="6"></line><circle cx="9" cy="6" r="2.2" fill="currentColor"></circle><line x1="4" y1="12" x2="20" y2="12"></line><circle cx="15" cy="12" r="2.2" fill="currentColor"></circle><line x1="4" y1="18" x2="20" y2="18"></line><circle cx="10" cy="18" r="2.2" fill="currentColor"></circle></svg>';
  const ICON_CLOSE = '<svg class="fab-icon fab-icon-close" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><line x1="6" y1="6" x2="18" y2="18"></line><line x1="18" y1="6" x2="6" y2="18"></line></svg>';
  const ICON_CLOSE_SM = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><line x1="6" y1="6" x2="18" y2="18"></line><line x1="18" y1="6" x2="6" y2="18"></line></svg>';
  const host = document.createElement('div'); host.id = 'autodl-helper-host';
  document.documentElement.appendChild(host);
  const root = host.attachShadow({ mode: 'open' });
  const el = (tag, attrs = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key.startsWith('on')) node.addEventListener(key.slice(2).toLowerCase(), value);
      else if (key === 'class') node.className = value;
      else if (key in node) node[key] = value;
      else node.setAttribute(key, value);
    }
    node.append(...children.filter(x => x != null)); return node;
  };
  const svgNode = markup => {
    const tpl = document.createElement('template');
    tpl.innerHTML = markup;
    return tpl.content.firstElementChild;
  };
  const langBindings = [];
  const bindLang = fn => { fn(); langBindings.push(fn); return fn; };
  const bindText = (node, key, vars) => bindLang(() => { node.textContent = tr(key, vars); });
  const hintState = new WeakMap();
  const setHint = (node, key, vars) => { hintState.set(node, { key, vars }); node.textContent = tr(key, vars); };
  const bindHint = (node, key, vars) => {
    hintState.set(node, { key, vars });
    return bindLang(() => { const st = hintState.get(node); if (st) node.textContent = tr(st.key, st.vars); });
  };
  const button = (textOrKey, fn, cls = '', isKey = false) => {
    const b = el('button', { type: 'button', onclick: fn, class: cls }, isKey ? '' : textOrKey);
    if (isKey) bindText(b, textOrKey);
    return b;
  };
  const input = (type, value, attrs = {}) => el('input', { type, value, ...attrs });
  const label = (key, field) => {
    const span = el('span', { class: 'field-label' });
    bindLang(() => { const text = tr(key); span.textContent = text; field.setAttribute('aria-label', text); });
    return el('label', {}, span, field);
  };
  const switchRow = (key, checkbox) => {
    const span = el('span', { class: 'switch-text' });
    bindText(span, key);
    return el('label', { class: 'check switch-row' }, span, el('span', { class: 'switch' }, checkbox, el('span', { class: 'slider' })));
  };
  const section = (step, titleKey, descKey, ...children) => {
    const titleNode = el('span');
    bindText(titleNode, titleKey);
    const descNode = descKey ? el('p', { class: 'muted' }) : null;
    if (descNode) bindText(descNode, descKey);
    return el('section', { class: 'section' },
      el('h3', { class: 'section-title' }, ...(step ? [el('span', { class: 'step' }, String(step))] : []), titleNode),
      descNode, ...children);
  };
  const safeAction = fn => async () => { try { await fn(); } catch (error) { notice(error.message, 'error'); } };
  const style = el('style', {}, `
    :host{
      all:initial;
      color-scheme:light dark;
      position:fixed;right:22px;bottom:22px;z-index:2147483640;
      font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;
      font-size:13.5px;line-height:1.55;pointer-events:none;
      --fg:#111827;--fg-strong:#0b1220;--fg-body:#1e293b;--fg-muted:#3f4e63;--fg-subtle:#4e5e75;--placeholder:#6e7d92;
      --panel-bg:radial-gradient(260px circle at var(--lg-mx,22%) var(--lg-my,8%),rgba(255,255,255,.5),transparent 70%),radial-gradient(ellipse 85% 42% at 14% 0%,rgba(255,255,255,.56),transparent 60%),radial-gradient(ellipse 65% 48% at 92% 96%,rgba(110,185,255,.22),transparent 66%),linear-gradient(155deg,rgba(255,255,255,.42) 0%,rgba(238,245,255,.34) 100%);
      --panel-filter:blur(22px) saturate(210%) brightness(1.04);
      --panel-border:rgba(255,255,255,.8);
      --panel-shadow:inset 0 1.5px 1px rgba(255,255,255,.96),inset 0 -1.5px 1px rgba(15,23,42,.1),inset 1.5px 0 1px rgba(255,255,255,.76),inset -1.5px 0 1px rgba(150,205,255,.52),0 0 0 1px rgba(15,23,42,.1),0 24px 60px rgba(15,23,42,.2),0 6px 18px rgba(30,64,175,.08);
      --top-bg:linear-gradient(180deg,rgba(255,255,255,.62) 0%,rgba(248,251,255,.46) 100%);
      --divider:rgba(15,23,42,.08);
      --top-divider:rgba(255,255,255,.62);
      --scroll-thumb:rgba(15,23,42,.24);--scroll-thumb-hover:rgba(15,23,42,.38);
      --surface:rgba(255,255,255,.68);--surface-border:rgba(255,255,255,.82);--surface-shadow:inset 0 1px 0 rgba(255,255,255,.94),0 0 0 1px rgba(15,23,42,.05),0 6px 18px rgba(15,23,42,.05);
      --well:rgba(255,255,255,.28);--well-border:rgba(15,23,42,.1);
      --btn-bg:linear-gradient(180deg,rgba(255,255,255,.74),rgba(244,248,255,.5));--btn-bg-hover:linear-gradient(180deg,rgba(255,255,255,.92),rgba(240,246,255,.72));--btn-border:rgba(255,255,255,.72);--btn-border-hover:rgba(15,23,42,.18);--btn-fg:#111827;
      --btn-shadow:inset 0 1px 0 rgba(255,255,255,.9),0 0 0 1px rgba(15,23,42,.08),0 2px 6px rgba(15,23,42,.06);
      --danger-bg:rgba(239,68,68,.12);--danger-bg-hover:rgba(239,68,68,.2);--danger-border:rgba(220,38,38,.3);--danger-border-hover:rgba(220,38,38,.48);--danger-fg:#b91c1c;--danger-fg-hover:#991b1b;
      --primary-bg:linear-gradient(160deg,rgba(32,138,255,.92),rgba(0,102,230,.86));--primary-bg-hover:linear-gradient(160deg,rgba(52,150,255,.96),rgba(10,114,245,.92));--primary-border:rgba(255,255,255,.42);--primary-shadow:inset 0 1px 0 rgba(255,255,255,.48),0 6px 18px rgba(0,102,230,.3);--primary-shadow-hover:inset 0 1px 0 rgba(255,255,255,.56),0 8px 22px rgba(0,102,230,.38);
      --tabs-bg:rgba(15,23,42,.065);--tabs-border:rgba(255,255,255,.5);--tabs-shadow:inset 0 1px 2px rgba(15,23,42,.09);--tab-fg:#3f4e63;--tab-hover-bg:rgba(255,255,255,.36);--tab-active-bg:linear-gradient(180deg,rgba(255,255,255,.88),rgba(244,248,255,.68));--tab-active-fg:#0b1220;--tab-active-shadow:0 2px 10px rgba(15,23,42,.12),inset 0 1px 0 rgba(255,255,255,.98);
      --input-bg:rgba(255,255,255,.46);--input-bg-focus:rgba(255,255,255,.78);--input-border:rgba(15,23,42,.14);--opt-bg:#f8fafc;
      --focus-border:rgba(0,122,255,.72);--focus-ring:rgba(0,122,255,.22);
      --check-bg:rgba(255,255,255,.62);--check-border:rgba(15,23,42,.26);
      --switch-bg:rgba(15,23,42,.18);--switch-border:rgba(255,255,255,.45);--switch-thumb-shadow:0 2px 6px rgba(15,23,42,.24);
      --chip-sel-bg:rgba(0,122,255,.15);--chip-sel-border:rgba(0,122,255,.46);--chip-sel-fg:#0052b3;--chip-sel-shadow:inset 0 1px 0 rgba(255,255,255,.65);
      --step-bg:rgba(0,122,255,.14);--step-border:rgba(0,122,255,.3);--step-fg:#0059c2;
      --accent-blue:#005ec2;--accent-blue-bg:rgba(0,122,255,.13);--accent-blue-border:rgba(0,122,255,.3);
      --accent-green:#146c35;--dot-green:#22c55e;--accent-green-bg:rgba(34,197,94,.16);--accent-green-border:rgba(22,163,74,.34);
      --accent-amber:#8c5d00;--dot-amber:#d97706;--accent-amber-bg:rgba(245,158,11,.16);--accent-amber-border:rgba(217,119,6,.34);
      --accent-red:#b91c1c;--dot-red:#dc2626;--accent-red-bg:rgba(239,68,68,.13);--accent-red-border:rgba(220,38,38,.32);
      --neutral-bg:rgba(15,23,42,.075);--neutral-border:rgba(15,23,42,.12);--neutral-fg:#3f4e63;
      --card-bg:rgba(255,255,255,.36);--card-border:rgba(255,255,255,.62);
      --card-active-bg:linear-gradient(155deg,rgba(219,238,255,.48),rgba(255,255,255,.3));--card-active-border:rgba(0,122,255,.36);
      --card-success-bg:linear-gradient(155deg,rgba(214,248,226,.5),rgba(255,255,255,.3));--card-success-border:rgba(22,163,74,.38);
      --card-cancel-bg:rgba(241,245,252,.36);--card-cancel-border:rgba(255,255,255,.52);
      --card-recon-bg:linear-gradient(155deg,rgba(255,244,210,.52),rgba(255,255,255,.32));--card-recon-border:rgba(217,119,6,.4);
      --empty-bg:rgba(255,255,255,.22);--empty-border:rgba(15,23,42,.16);
      --bubble-bg:linear-gradient(155deg,rgba(255,255,255,.62),rgba(240,246,255,.48));--bubble-border:rgba(255,255,255,.74);--bubble-fg:#111827;--bubble-shadow:inset 0 1.5px 1px rgba(255,255,255,.94),0 0 0 1px rgba(15,23,42,.08),0 12px 30px rgba(15,23,42,.16);
      --bubble-ok-bg:linear-gradient(155deg,rgba(220,252,231,.68),rgba(205,246,220,.52));--bubble-ok-border:rgba(22,163,74,.4);--bubble-ok-fg:#14532d;
      --bubble-warn-bg:linear-gradient(155deg,rgba(255,246,214,.7),rgba(254,236,184,.54));--bubble-warn-border:rgba(217,119,6,.42);--bubble-warn-fg:#78350f;
      --bubble-err-bg:linear-gradient(155deg,rgba(254,226,226,.7),rgba(254,208,208,.56));--bubble-err-border:rgba(220,38,38,.42);--bubble-err-fg:#7f1d1d;
      --fab-bg:radial-gradient(circle at 28% 22%,rgba(255,255,255,.72),rgba(255,255,255,0) 52%),radial-gradient(circle at 78% 82%,rgba(110,190,255,.26),transparent 58%),linear-gradient(155deg,rgba(255,255,255,.22),rgba(230,242,255,.12));
      --fab-bg-hover:radial-gradient(circle at 28% 22%,rgba(255,255,255,.88),rgba(255,255,255,0) 56%),radial-gradient(circle at 78% 82%,rgba(110,190,255,.36),transparent 60%),linear-gradient(155deg,rgba(255,255,255,.34),rgba(224,238,255,.2));
      --fab-filter:blur(18px) saturate(230%) brightness(1.06);
      --fab-border:rgba(255,255,255,.78);--fab-border-hover:rgba(255,255,255,.95);--fab-fg:#111827;
      --fab-shadow:inset 0 1.5px 1.5px rgba(255,255,255,.98),inset 0 -2px 6px rgba(30,64,175,.1),0 0 0 1px rgba(15,23,42,.1),0 14px 34px rgba(15,23,42,.18);
      --fab-shadow-hover:inset 0 1.5px 1.5px #fff,inset 0 -2px 6px rgba(30,64,175,.12),0 0 0 1px rgba(15,23,42,.12),0 18px 40px rgba(15,23,42,.24);
      --fab-rim:rgba(255,255,255,.92);
      --close-bg:rgba(255,255,255,.42);--close-bg-hover:rgba(255,255,255,.76);--close-border:rgba(255,255,255,.68);
      color:var(--fg);
    }
    @media(prefers-color-scheme:dark){
      :host{
        --fg:#f5f7fb;--fg-strong:#ffffff;--fg-body:rgba(245,248,255,.94);--fg-muted:rgba(226,232,245,.76);--fg-subtle:rgba(214,224,240,.64);--placeholder:rgba(205,216,235,.46);
        --panel-bg:radial-gradient(260px circle at var(--lg-mx,22%) var(--lg-my,8%),rgba(255,255,255,.18),transparent 70%),radial-gradient(ellipse 85% 42% at 14% 0%,rgba(255,255,255,.14),transparent 60%),radial-gradient(ellipse 65% 48% at 92% 96%,rgba(56,145,255,.24),transparent 66%),linear-gradient(155deg,rgba(16,20,30,.64) 0%,rgba(10,13,20,.56) 100%);
        --panel-filter:blur(24px) saturate(210%) brightness(.95);
        --panel-border:rgba(255,255,255,.32);
        --panel-shadow:inset 0 1.5px 1px rgba(255,255,255,.5),inset 0 -1.5px 1px rgba(255,255,255,.1),inset 1.5px 0 1px rgba(255,255,255,.24),inset -1.5px 0 1px rgba(120,190,255,.22),0 0 0 1px rgba(0,0,0,.36),0 26px 64px rgba(0,0,0,.5);
        --top-bg:linear-gradient(180deg,rgba(24,28,38,.58) 0%,rgba(16,20,28,.42) 100%);
        --divider:rgba(255,255,255,.12);
        --top-divider:rgba(255,255,255,.18);
        --scroll-thumb:rgba(255,255,255,.32);--scroll-thumb-hover:rgba(255,255,255,.48);
        --surface:rgba(16,20,30,.58);--surface-border:rgba(255,255,255,.2);--surface-shadow:inset 0 1px 0 rgba(255,255,255,.24),0 6px 18px rgba(0,0,0,.2);
        --well:rgba(0,0,0,.22);--well-border:rgba(255,255,255,.13);
        --btn-bg:linear-gradient(180deg,rgba(255,255,255,.14),rgba(255,255,255,.06));--btn-bg-hover:linear-gradient(180deg,rgba(255,255,255,.24),rgba(255,255,255,.12));--btn-border:rgba(255,255,255,.2);--btn-border-hover:rgba(255,255,255,.34);--btn-fg:#f8fafc;
        --btn-shadow:inset 0 1px 0 rgba(255,255,255,.24),0 2px 6px rgba(0,0,0,.2);
        --danger-bg:rgba(255,69,58,.18);--danger-bg-hover:rgba(255,69,58,.3);--danger-border:rgba(255,95,86,.42);--danger-border-hover:rgba(255,115,106,.6);--danger-fg:#ff9a92;--danger-fg-hover:#ffc0ba;
        --primary-bg:linear-gradient(160deg,rgba(48,148,255,.92),rgba(10,104,230,.86));--primary-bg-hover:linear-gradient(160deg,rgba(68,160,255,.96),rgba(20,118,242,.92));--primary-border:rgba(155,212,255,.5);--primary-shadow:inset 0 1px 0 rgba(255,255,255,.42),0 6px 18px rgba(10,112,245,.36);--primary-shadow-hover:inset 0 1px 0 rgba(255,255,255,.5),0 8px 22px rgba(10,112,245,.46);
        --tabs-bg:rgba(0,0,0,.24);--tabs-border:rgba(255,255,255,.12);--tabs-shadow:inset 0 1px 2px rgba(0,0,0,.28);--tab-fg:rgba(235,242,255,.76);--tab-hover-bg:rgba(255,255,255,.1);--tab-active-bg:linear-gradient(180deg,rgba(255,255,255,.24),rgba(255,255,255,.12));--tab-active-fg:#ffffff;--tab-active-shadow:inset 0 1px 0 rgba(255,255,255,.36),0 2px 10px rgba(0,0,0,.28);
        --input-bg:rgba(0,0,0,.24);--input-bg-focus:rgba(0,0,0,.38);--input-border:rgba(255,255,255,.18);--opt-bg:#1c222e;
        --focus-border:rgba(100,210,255,.78);--focus-ring:rgba(100,210,255,.22);
        --check-bg:rgba(0,0,0,.28);--check-border:rgba(255,255,255,.32);
        --switch-bg:rgba(255,255,255,.22);--switch-border:rgba(255,255,255,.18);--switch-thumb-shadow:0 2px 6px rgba(0,0,0,.32);
        --chip-sel-bg:rgba(10,132,255,.28);--chip-sel-border:rgba(110,214,255,.6);--chip-sel-fg:#cceeff;--chip-sel-shadow:inset 0 1px 0 rgba(255,255,255,.28);
        --step-bg:rgba(10,132,255,.28);--step-border:rgba(110,214,255,.42);--step-fg:#9be0ff;
        --accent-blue:#9adfff;--accent-blue-bg:rgba(100,210,255,.18);--accent-blue-border:rgba(100,210,255,.38);
        --accent-green:#96f2ae;--dot-green:#34c759;--accent-green-bg:rgba(52,199,89,.2);--accent-green-border:rgba(52,199,89,.42);
        --accent-amber:#ffe885;--dot-amber:#ffd60a;--accent-amber-bg:rgba(255,214,10,.18);--accent-amber-border:rgba(255,214,10,.42);
        --accent-red:#ffa8a2;--dot-red:#ff453a;--accent-red-bg:rgba(255,69,58,.2);--accent-red-border:rgba(255,69,58,.44);
        --neutral-bg:rgba(255,255,255,.12);--neutral-border:rgba(255,255,255,.18);--neutral-fg:rgba(240,245,255,.84);
        --card-bg:rgba(255,255,255,.065);--card-border:rgba(255,255,255,.15);
        --card-active-bg:linear-gradient(155deg,rgba(24,84,140,.32),rgba(255,255,255,.05));--card-active-border:rgba(110,214,255,.38);
        --card-success-bg:linear-gradient(155deg,rgba(28,108,58,.34),rgba(255,255,255,.05));--card-success-border:rgba(52,199,89,.46);
        --card-cancel-bg:rgba(255,255,255,.05);--card-cancel-border:rgba(255,255,255,.14);
        --card-recon-bg:linear-gradient(155deg,rgba(112,86,24,.34),rgba(255,255,255,.05));--card-recon-border:rgba(255,214,10,.46);
        --empty-bg:rgba(255,255,255,.05);--empty-border:rgba(255,255,255,.18);
        --bubble-bg:linear-gradient(155deg,rgba(36,42,58,.62),rgba(20,24,34,.52));--bubble-border:rgba(255,255,255,.26);--bubble-fg:#f8fafc;--bubble-shadow:inset 0 1.5px 1px rgba(255,255,255,.36),0 12px 32px rgba(0,0,0,.38);
        --bubble-ok-bg:linear-gradient(155deg,rgba(24,78,48,.66),rgba(14,44,28,.54));--bubble-ok-border:rgba(52,199,89,.52);--bubble-ok-fg:rgba(232,255,240,.98);
        --bubble-warn-bg:linear-gradient(155deg,rgba(88,68,22,.66),rgba(48,36,12,.54));--bubble-warn-border:rgba(255,214,10,.48);--bubble-warn-fg:rgba(255,246,208,.98);
        --bubble-err-bg:linear-gradient(155deg,rgba(98,32,36,.68),rgba(52,16,20,.56));--bubble-err-border:rgba(255,69,58,.58);--bubble-err-fg:rgba(255,232,230,.98);
        --fab-bg:radial-gradient(circle at 28% 22%,rgba(255,255,255,.42),rgba(255,255,255,0) 54%),radial-gradient(circle at 78% 82%,rgba(80,170,255,.26),transparent 58%),linear-gradient(155deg,rgba(48,56,74,.32),rgba(18,22,30,.24));
        --fab-bg-hover:radial-gradient(circle at 28% 22%,rgba(255,255,255,.54),rgba(255,255,255,0) 56%),radial-gradient(circle at 78% 82%,rgba(80,170,255,.34),transparent 60%),linear-gradient(155deg,rgba(58,68,90,.42),rgba(22,28,38,.32));
        --fab-filter:blur(18px) saturate(230%) brightness(1.04);
        --fab-border:rgba(255,255,255,.34);--fab-border-hover:rgba(255,255,255,.5);--fab-fg:#ffffff;
        --fab-shadow:inset 0 1.5px 1.5px rgba(255,255,255,.56),inset 0 -2px 6px rgba(0,0,0,.28),0 14px 36px rgba(0,0,0,.42);
        --fab-shadow-hover:inset 0 1.5px 1.5px rgba(255,255,255,.68),inset 0 -2px 6px rgba(0,0,0,.28),0 18px 44px rgba(0,0,0,.5);
        --fab-rim:rgba(24,28,38,.86);
        --close-bg:rgba(255,255,255,.1);--close-bg-hover:rgba(255,255,255,.24);--close-border:rgba(255,255,255,.2);
      }
    }
    *,*::before,*::after{box-sizing:border-box}
    [hidden]{display:none!important}
    button,input,select{font:inherit}
    button{cursor:pointer;border:1px solid var(--btn-border);border-radius:9999px;padding:6px 13px;background:var(--btn-bg);color:var(--btn-fg);box-shadow:var(--btn-shadow);transition:background .18s ease,border-color .18s ease,color .18s ease,transform .16s cubic-bezier(.22,1,.36,1),box-shadow .18s ease}
    button:hover:not(:disabled){background:var(--btn-bg-hover);border-color:var(--btn-border-hover)}
    button:active:not(:disabled){transform:scale(.96)}
    button:disabled{opacity:.45;cursor:not-allowed}
    button:focus-visible,input:focus-visible,select:focus-visible{outline:none;box-shadow:0 0 0 3px var(--focus-ring)}
    .primary{background:var(--primary-bg);border-color:var(--primary-border);color:#fff;font-weight:600;box-shadow:var(--primary-shadow)}
    .primary:hover:not(:disabled){background:var(--primary-bg-hover);border-color:var(--primary-border);box-shadow:var(--primary-shadow-hover)}
    .danger{background:var(--danger-bg);border-color:var(--danger-border);color:var(--danger-fg)}
    .danger:hover:not(:disabled){background:var(--danger-bg-hover);border-color:var(--danger-border-hover);color:var(--danger-fg-hover)}

    .root{display:flex;flex-direction:column;align-items:flex-end;gap:12px;pointer-events:none}

    /* 悬浮聊天气泡通知栈（折叠态） */
    .chat-stack{position:fixed;right:22px;bottom:92px;z-index:2147483647;display:flex;flex-direction:column;align-items:flex-end;gap:8px;max-width:340px;pointer-events:none}
    .bubble{pointer-events:auto;cursor:pointer;max-width:340px;padding:9px 15px;border-radius:20px 20px 7px 20px;font-size:12.5px;font-weight:500;line-height:1.45;letter-spacing:.01em;color:var(--bubble-fg);background:var(--bubble-bg);backdrop-filter:blur(24px) saturate(220%);-webkit-backdrop-filter:blur(24px) saturate(220%);border:1px solid var(--bubble-border);box-shadow:var(--bubble-shadow);word-break:break-word;transform-origin:bottom right;animation:bubbleIn .28s cubic-bezier(.22,1,.36,1) forwards}
    .bubble.out{animation:bubbleToFab .36s cubic-bezier(.4,0,.2,1) forwards}
    .bubble.kind-ok{border-color:var(--bubble-ok-border);background:var(--bubble-ok-bg);color:var(--bubble-ok-fg)}
    .bubble.kind-warn{border-color:var(--bubble-warn-border);background:var(--bubble-warn-bg);color:var(--bubble-warn-fg)}
    .bubble.kind-error{border-color:var(--bubble-err-border);background:var(--bubble-err-bg);color:var(--bubble-err-fg)}
    @keyframes bubbleIn{from{opacity:0;transform:translateY(10px) scale(.92)}to{opacity:1;transform:translateY(0) scale(1)}}
    @keyframes bubbleToFab{0%{opacity:1;transform:translateY(0) scale(1)}100%{opacity:0;transform:translateY(34px) scale(.28)}}

    /* 展开态通知浮层（展示后飞入“日志”页签） */
    .notice-layer{position:fixed;inset:0;z-index:2147483647;pointer-events:none}
    .notice-toast{position:fixed;pointer-events:auto;cursor:pointer;display:flex;align-items:center;gap:8px;max-width:min(680px,calc(100vw - 64px));padding:8px 14px;border-radius:14px;font-size:12.5px;font-weight:500;line-height:1.45;color:var(--bubble-fg);background:var(--bubble-bg);backdrop-filter:blur(24px) saturate(220%);-webkit-backdrop-filter:blur(24px) saturate(220%);border:1px solid var(--bubble-border);box-shadow:var(--bubble-shadow);word-break:break-word;transform-origin:center center;animation:noticeIn .26s cubic-bezier(.22,1,.36,1) forwards;transition:transform .54s cubic-bezier(.5,.02,.24,1),opacity .48s cubic-bezier(.4,0,.2,1)}
    .notice-toast.kind-ok{border-color:var(--bubble-ok-border);background:var(--bubble-ok-bg);color:var(--bubble-ok-fg)}
    .notice-toast.kind-warn{border-color:var(--bubble-warn-border);background:var(--bubble-warn-bg);color:var(--bubble-warn-fg)}
    .notice-toast.kind-error{border-color:var(--bubble-err-border);background:var(--bubble-err-bg);color:var(--bubble-err-fg)}
    .notice-toast.flying{pointer-events:none;animation:none}
    .notice-dot{width:7px;height:7px;border-radius:50%;flex:none;background:#8e8e93}
    .notice-toast.kind-ok .notice-dot{background:var(--dot-green);box-shadow:0 0 7px var(--dot-green)}
    .notice-toast.kind-warn .notice-dot{background:var(--dot-amber);box-shadow:0 0 7px var(--dot-amber)}
    .notice-toast.kind-error .notice-dot{background:var(--dot-red);box-shadow:0 0 7px var(--dot-red)}
    @keyframes noticeIn{from{opacity:0;transform:translate(-50%,-10px) scale(.94)}to{opacity:1;transform:translate(-50%,0) scale(1)}}
    @keyframes logTabPulse{0%{box-shadow:0 0 0 0 rgba(10,132,255,.45)}55%{box-shadow:0 0 0 7px rgba(10,132,255,.16)}100%{box-shadow:0 0 0 0 rgba(10,132,255,0)}}
    .tabs button.tab-log-hit{animation:logTabPulse .56s cubic-bezier(.22,1,.36,1)}

    /* Liquid Glass 固定尺寸展开面板 */
    .panel{width:min(980px,calc(100vw - 32px));height:min(660px,calc(100vh - 112px));overflow-y:auto;overflow-x:hidden;padding:0 16px 14px;border-radius:28px;color:var(--fg);background:var(--panel-bg);backdrop-filter:var(--panel-filter);-webkit-backdrop-filter:var(--panel-filter);border:1px solid var(--panel-border);box-shadow:var(--panel-shadow);pointer-events:auto;transform-origin:bottom right;opacity:0;transform:translateY(14px) scale(.94);transition:opacity .26s cubic-bezier(.22,1,.36,1),transform .3s cubic-bezier(.22,1,.36,1);scrollbar-width:thin;scrollbar-color:var(--scroll-thumb) transparent}
    .root.open .panel{opacity:1;transform:translateY(0) scale(1)}
    .panel::-webkit-scrollbar,.picks::-webkit-scrollbar,.driver-choices::-webkit-scrollbar{width:6px;height:6px}
    .panel::-webkit-scrollbar-thumb,.picks::-webkit-scrollbar-thumb,.driver-choices::-webkit-scrollbar-thumb{background:var(--scroll-thumb);border-radius:9999px}
    .panel::-webkit-scrollbar-thumb:hover,.picks::-webkit-scrollbar-thumb:hover,.driver-choices::-webkit-scrollbar-thumb:hover{background:var(--scroll-thumb-hover)}
    .panel::-webkit-scrollbar-track,.picks::-webkit-scrollbar-track,.driver-choices::-webkit-scrollbar-track{background:transparent}

    /* 吸顶头部（去掉内层重度模糊，保留外层 SDF 实时折射边缘） */
    .top{position:sticky;top:0;z-index:5;margin:0 -16px 10px;padding:12px 16px 10px;background:var(--top-bg);border-bottom:1px solid var(--top-divider);box-shadow:0 1px 0 var(--divider)}
    .head,.bar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
    .title-group{display:flex;align-items:center;gap:9px;min-width:0;flex-wrap:wrap}
    .head strong{font-size:15px;font-weight:650;letter-spacing:-.01em;color:var(--fg-strong)}
    .status-pill{display:inline-flex;align-items:center;gap:6px;padding:2px 9px;border-radius:9999px;font-size:11px;font-weight:600;background:var(--neutral-bg);border:1px solid var(--neutral-border);color:var(--neutral-fg);white-space:nowrap}
    .status-pill-dot{width:6px;height:6px;border-radius:50%;flex-shrink:0;background:#8e8e93}
    .status-pill.ok{background:var(--accent-green-bg);border-color:var(--accent-green-border);color:var(--accent-green)}
    .status-pill.ok .status-pill-dot{background:var(--dot-green);box-shadow:0 0 7px var(--dot-green)}
    .status-pill.warn{background:var(--accent-amber-bg);border-color:var(--accent-amber-border);color:var(--accent-amber)}
    .status-pill.warn .status-pill-dot{background:var(--dot-amber);box-shadow:0 0 7px var(--dot-amber)}
    .status-pill.err{background:var(--accent-red-bg);border-color:var(--accent-red-border);color:var(--accent-red)}
    .status-pill.err .status-pill-dot{background:var(--dot-red);box-shadow:0 0 7px var(--dot-red);animation:dotPulse 1.8s ease-in-out infinite}
    .close-btn{width:28px;height:28px;padding:0;border-radius:9999px;border:1px solid var(--close-border);background:var(--close-bg);color:var(--fg-body);display:inline-flex;align-items:center;justify-content:center;flex-shrink:0}
    .close-btn:hover:not(:disabled){background:var(--close-bg-hover);color:var(--fg-strong);transform:scale(1.06)}
    .header-meta{margin-top:4px;display:flex;flex-direction:row;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
    .sub-caption{color:var(--fg-subtle);font-size:11.5px}
    .status-line{color:var(--fg-muted);font-size:12px;font-variant-numeric:tabular-nums}

    /* 分段胶囊导航 */
    .tabs{position:relative;display:grid;grid-template-columns:repeat(4,1fr);margin:9px 0 0;padding:4px;border-radius:9999px;background:var(--tabs-bg);border:1px solid var(--tabs-border);box-shadow:var(--tabs-shadow);user-select:none}
    .tabs-thumb,.seg-thumb{position:absolute;top:4px;left:4px;height:calc(100% - 8px);border-radius:9999px;background:var(--tab-active-bg);box-shadow:var(--tab-active-shadow);transition:transform .26s cubic-bezier(.22,1,.36,1);pointer-events:none}
    .tabs-thumb{width:calc((100% - 8px) / 4)}
    .tabs button{position:relative;z-index:1;min-width:0;border:0;box-shadow:none;border-radius:9999px;padding:6px 8px;background:transparent;color:var(--tab-fg);font-size:12.5px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .tabs button:hover:not(:disabled){background:transparent;color:var(--fg-strong)}
    .tabs button.selected{color:var(--tab-active-fg);font-weight:600}
    .tabs button:active:not(:disabled){transform:none}

    /* 内联提示栏 */
    .notice{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;border-radius:14px;padding:8px 12px;margin:10px 0 0;font-size:12.5px;line-height:1.45;background:var(--accent-amber-bg);border:1px solid var(--accent-amber-border);color:var(--accent-amber);white-space:pre-wrap;overflow-wrap:anywhere}
    .notice.kind-ok{background:var(--accent-green-bg);border-color:var(--accent-green-border);color:var(--accent-green)}
    .notice.kind-error{background:var(--accent-red-bg);border-color:var(--accent-red-border);color:var(--accent-red)}
    .notice-close{width:20px;height:20px;padding:0;border:0;border-radius:9999px;background:transparent;color:inherit;opacity:.75;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0}
    .notice-close:hover:not(:disabled){background:var(--neutral-bg);opacity:1}

    /* 统计玻璃卡 */
    .stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:2px 0 12px}
    .stat-card{padding:10px 8px;border-radius:18px;text-align:center;background:var(--surface);border:1px solid var(--surface-border);box-shadow:var(--surface-shadow)}
    .stat-val{font-size:19px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:-.02em;color:var(--fg-strong);line-height:1.2}
    .stat-card.active .stat-val{color:var(--accent-blue)}
    .stat-card.success .stat-val{color:var(--accent-green)}
    .stat-card.cancelled .stat-val{color:var(--fg-muted)}
    .stat-label{margin-top:2px;font-size:11px;color:var(--fg-muted)}

    /* 内凹玻璃分组 */
    .section{background:var(--surface);border:1px solid var(--surface-border);border-radius:20px;padding:14px;margin:12px 0;min-width:0;box-shadow:var(--surface-shadow)}
    .section-title{display:flex;align-items:center;gap:8px;font-size:13.5px;font-weight:600;margin:0 0 6px;color:var(--fg-strong)}
    .section-title + .muted{margin:0 0 10px}
    .step{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;flex:none;border-radius:9999px;background:var(--step-bg);border:1px solid var(--step-border);color:var(--step-fg);font-size:11.5px;font-weight:700;font-variant-numeric:tabular-nums}
    .section .picks{margin:10px 0}
    .section label:last-child{margin-bottom:0}
    .section .grid label{margin:6px 0}
    .section fieldset{border:0;padding:0;margin:0;min-width:0}
    .section fieldset:disabled{opacity:.66}
    .section-footer{border-top:1px solid var(--divider);padding-top:12px;margin-top:12px}
    .section-footer button{width:100%;padding:10px 16px;font-size:13.5px}
    .picker-title{color:var(--fg-muted);font-size:11.5px;font-weight:500}
    .muted{color:var(--fg-muted);font-size:12px;line-height:1.5;white-space:pre-line;margin:4px 0}

    /* 表单控件 */
    label{display:flex;flex-direction:column;gap:5px;margin:10px 0}
    .field-label{font-size:11.5px;font-weight:500;color:var(--fg-muted);padding-left:6px}
    input,select{width:100%;border:1px solid var(--input-border);border-radius:12px;padding:7px 12px;background:var(--input-bg);color:var(--fg);font-size:13px;outline:none;transition:border-color .18s ease,background-color .18s ease,box-shadow .18s ease;font-variant-numeric:tabular-nums}
    input::placeholder{color:var(--placeholder)}
    input:focus,select:focus{border-color:var(--focus-border);background-color:var(--input-bg-focus);box-shadow:0 0 0 3px var(--focus-ring)}
    input:disabled,select:disabled{opacity:.5;cursor:not-allowed}
    select{cursor:pointer;padding-right:10px}
    select option{background:var(--opt-bg);color:var(--fg)}
    input[type=checkbox]{appearance:none;-webkit-appearance:none;width:16px;height:16px;margin:0;padding:0;border-radius:5px;border:1px solid var(--check-border);background:var(--check-bg);cursor:pointer;flex:none;transition:background-color .16s ease,border-color .16s ease}
    input[type=checkbox]:hover:not(:disabled){border-color:var(--focus-border)}
    input[type=checkbox]:checked{border-color:#0a84ff;background:#0a84ff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12' fill='none' stroke='%23ffffff' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='2.2 6.4 4.8 9 9.8 3.2'/%3E%3C/svg%3E") center/11px 11px no-repeat}

    /* iOS 胶囊开关 */
    .switch-row{display:flex;flex-direction:row;align-items:center;justify-content:space-between;gap:12px;margin:8px 0;padding:3px 4px;cursor:pointer;user-select:none}
    .switch-text{font-size:13px;color:var(--fg-body)}
    .switch{position:relative;display:inline-block;width:42px;height:24px;flex-shrink:0}
    .switch input{opacity:0;width:0;height:0;position:absolute;margin:0}
    .slider{position:absolute;inset:0;border-radius:9999px;background:var(--switch-bg);border:1px solid var(--switch-border);transition:background .22s ease,border-color .22s ease}
    .slider::before{content:"";position:absolute;width:18px;height:18px;left:2px;top:2px;border-radius:9999px;background:#fff;box-shadow:var(--switch-thumb-shadow);transition:transform .24s cubic-bezier(.22,1,.36,1)}
    .switch input:checked + .slider{background:#34c759;border-color:rgba(255,255,255,.24)}
    .switch input:checked + .slider::before{transform:translateX(18px)}
    .switch input:focus-visible + .slider{box-shadow:0 0 0 3px var(--focus-ring)}

    /* 选择器与实例卡片 */
    .check{display:flex;flex-direction:row;align-items:center;margin:8px 0;cursor:pointer}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
    .picks{display:flex;gap:7px;flex-wrap:wrap;max-height:164px;overflow-y:auto;padding:2px 0}
    .picks button{padding:5px 12px;font-size:12.5px;border-radius:9999px;background:var(--btn-bg);border-color:var(--btn-border)}
    .picks button.selected{background:var(--chip-sel-bg);border-color:var(--chip-sel-border);color:var(--chip-sel-fg);font-weight:600;box-shadow:var(--chip-sel-shadow)}
    .ordered-list{display:flex;flex-wrap:wrap;gap:5px;margin-top:4px}
    .ordered-list:empty{display:none}
    .ordered{margin:0;display:inline-flex;gap:4px;align-items:center;background:var(--well);border:1px solid var(--well-border);border-radius:9999px;padding:2px 4px 2px 9px;font-size:12px}
    .ordered span{color:var(--fg-body);font-variant-numeric:tabular-nums;white-space:nowrap}
    .ordered button{padding:1px 7px;font-size:11.5px;border-radius:9999px}
    /* 抢新实例双栏紧凑布局 */
    .create-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 8px;flex-wrap:wrap}
    .create-bar .seg-control{flex:0 0 260px;padding:3px}
    .create-bar .seg-thumb{top:3px;left:3px;height:calc(100% - 6px);width:calc((100% - 6px) / 2)}
    .create-bar .seg-control button{padding:4px 10px;font-size:12px}
    .create-bar .new-lead{flex:1 1 260px;margin:0;font-size:11.5px;text-align:right}
    .new-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.22fr);gap:8px;align-items:start}
    .new-col{display:flex;flex-direction:column;gap:8px;min-width:0}
    .new-layout .section{margin:0;padding:8px 12px;border-radius:16px}
    .new-layout .section-title{font-size:13px;margin:0 0 2px}
    .new-layout .section-title + .muted{font-size:11px;margin:0 0 3px}
    .new-layout .muted{font-size:11px;line-height:1.32;margin:2px 0}
    .new-layout .picks{margin:3px 0 2px;max-height:76px;gap:5px}
    .new-layout .picks button{padding:3px 9px;font-size:11.5px}
    .new-layout .grid{gap:4px 9px}
    .new-layout .grid + .muted{margin:2px 0 3px}
    .new-layout label{margin:1px 0;gap:2px}
    .new-layout .section .grid label{margin:1px 0}
    .new-layout .field-label{font-size:11px;padding-left:4px;line-height:1.25}
    .new-layout input,.new-layout select{padding:4px 10px;font-size:12.5px;border-radius:10px}
    .new-layout .driver-choices{grid-template-columns:repeat(auto-fill,minmax(106px,1fr));gap:5px;margin:3px 0;max-height:60px;overflow-y:auto}
    .new-layout .driver-choices label.check{min-height:26px;padding:3px 8px;font-size:11.5px;border-radius:9px}
    .driver-row{display:grid;grid-template-columns:1fr 1fr;gap:8px;align-items:end;margin-top:2px}
    .driver-row:has(> :nth-child(2)[hidden]){grid-template-columns:1fr}
    .image-grid{display:grid;grid-template-columns:126px minmax(0,1fr);gap:8px}
    .new-submit-card{grid-column:1 / -1;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:7px 12px}
    .new-submit-head{display:flex;align-items:center;gap:10px;flex:0 1 auto;flex-wrap:wrap}
    .new-submit-head .section-title{margin:0}
    .new-submit-head .muted{margin:0}
    .submit-row{display:flex;align-items:center;gap:8px;flex:1 1 320px;min-width:0}
    .submit-row label{flex:1;min-width:0;margin:0;flex-direction:row;align-items:center;gap:8px}
    .submit-row .field-label{padding-left:0;white-space:nowrap}
    .submit-row button{flex:none;padding:5px 16px;font-size:12.5px;white-space:nowrap;height:30px}
    .instance-option{background:var(--well);border:1px solid var(--well-border);border-radius:14px;padding:10px 12px;gap:10px;transition:background .18s ease,border-color .18s ease}
    .instance-option:hover{background:var(--btn-bg-hover);border-color:var(--btn-border-hover)}
    .instance-option:has(input:checked){background:var(--chip-sel-bg);border-color:var(--chip-sel-border)}
    .instance-detail{display:flex;flex-direction:column;gap:4px;min-width:0;flex:1}
    .instance-detail strong{font-size:13px;color:var(--fg-strong);overflow-wrap:anywhere}
    .instance-meta{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:12px;color:var(--fg-muted);font-variant-numeric:tabular-nums}
    .state-badge{border-radius:9999px;padding:1px 8px;font-size:11px;font-weight:600;background:var(--neutral-bg);border:1px solid var(--neutral-border);color:var(--neutral-fg)}
    .state-running{background:var(--accent-green-bg);border-color:var(--accent-green-border);color:var(--accent-green)}
    .state-shutdown{background:var(--accent-red-bg);border-color:var(--accent-red-border);color:var(--accent-red)}
    .state-pending{background:var(--accent-amber-bg);border-color:var(--accent-amber-border);color:var(--accent-amber)}
    .driver-choices{display:grid;grid-template-columns:repeat(auto-fill,minmax(136px,1fr));gap:8px;margin:10px 0}
    .driver-choices label.check{display:flex;align-items:center;gap:8px;margin:0;padding:7px 11px;min-height:36px;background:var(--well);border:1px solid var(--well-border);border-radius:12px;font-size:12.5px;color:var(--fg-body);font-variant-numeric:tabular-nums;transition:background .18s ease,border-color .18s ease}
    .driver-choices label.check:hover{background:var(--btn-bg-hover)}
    .driver-choices label:has(input:checked){background:var(--chip-sel-bg);border-color:var(--chip-sel-border);color:var(--chip-sel-fg)}

    /* 任务卡片与日志 */
    .card{border:1px solid var(--card-border);background:var(--card-bg);border-radius:18px;padding:13px 14px;margin:10px 0;overflow-wrap:anywhere;box-shadow:var(--surface-shadow);transition:border-color .2s ease,background .2s ease}
    .card.active{border-color:var(--card-active-border);background:var(--card-active-bg)}
    .card.success{border-color:var(--card-success-border);background:var(--card-success-bg)}
    .card.cancelled{border-color:var(--card-cancel-border);background:var(--card-cancel-bg);opacity:.92}
    .card.reconciling{border-color:var(--card-recon-border);background:var(--card-recon-bg)}
    .card-title{font-size:13.5px;font-weight:600;color:var(--fg-strong)}
    .card-message{font-size:12.5px;color:var(--fg-body);margin:4px 0 6px}
    .task-meta{display:flex;flex-direction:column;gap:2px;padding-top:6px;margin-top:6px;border-top:1px solid var(--divider)}
    .task-actions-footer{margin-top:9px}
    .status-chip{display:inline-flex;align-items:center;gap:5px;padding:1px 8px;margin:4px 0 2px;border-radius:9999px;font-size:11px;font-weight:600;background:var(--accent-blue-bg);border:1px solid var(--accent-blue-border);color:var(--accent-blue)}
    .status-chip::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}
    .card.active .status-chip::before{animation:dotPulse 1.8s ease-in-out infinite}
    .card.success .status-chip{background:var(--accent-green-bg);border-color:var(--accent-green-border);color:var(--accent-green)}
    .card.cancelled .status-chip{background:var(--neutral-bg);border-color:var(--neutral-border);color:var(--neutral-fg)}
    .card.reconciling .status-chip{background:var(--accent-amber-bg);border-color:var(--accent-amber-border);color:var(--accent-amber)}
    .empty-state{text-align:center;padding:24px 14px;border-radius:18px;background:var(--empty-bg);border:1px dashed var(--empty-border);color:var(--fg-muted);font-size:12.5px}
    .log-toolbar{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 0 8px}
    .log-toolbar .muted{margin:0}
    .log-toolbar button{padding:4px 12px;font-size:12px}
    .log-list{display:flex;flex-direction:column;gap:6px}
    .log{display:flex;align-items:flex-start;gap:8px;font:12px/1.55 ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--fg-body);padding:7px 11px;border-radius:12px;background:var(--well);border:1px solid var(--well-border);white-space:pre-wrap;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
    .log-dot{width:7px;height:7px;border-radius:50%;flex:none;margin-top:6px;background:#8e8e93}
    .log.kind-ok .log-dot{background:var(--dot-green);box-shadow:0 0 6px var(--dot-green)}
    .log.kind-warn .log-dot{background:var(--dot-amber);box-shadow:0 0 6px var(--dot-amber)}
    .log.kind-error .log-dot{background:var(--dot-red);box-shadow:0 0 6px var(--dot-red)}
    .log-body{min-width:0;flex:1}
    .log-time{color:var(--fg-subtle);margin-right:8px}
    .settings-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:2px 0 10px}
    .settings-grid .section{margin:0;padding:12px 14px}
    .notify-actions{margin-top:8px;display:flex;justify-content:flex-end}
    .config-io-card{grid-column:1 / -1;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
    .config-io-head{min-width:0;flex:1 1 260px}
    .config-io-head .muted{margin:0}
    .config-io-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .seg-control{position:relative;display:grid;grid-template-columns:repeat(3,1fr);padding:4px;border-radius:9999px;background:var(--tabs-bg);border:1px solid var(--tabs-border);box-shadow:var(--tabs-shadow);user-select:none}
    .seg-control.seg-2{grid-template-columns:repeat(2,1fr)}
    .seg-thumb{width:calc((100% - 8px) / 3)}
    .seg-control.seg-2 .seg-thumb{width:calc((100% - 8px) / 2)}
    .seg-control button{position:relative;z-index:1;border:0;box-shadow:none;background:transparent;color:var(--tab-fg);padding:6px 4px;font-size:12.5px;font-weight:500;border-radius:9999px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .seg-control button:hover:not(:disabled){background:transparent;color:var(--fg-strong)}
    .seg-control button.selected{color:var(--tab-active-fg);font-weight:600}
    .seg-control button:active:not(:disabled){transform:none}
    .seg-field{display:flex;flex-direction:column;gap:5px;margin:10px 0 0}
    .switch-row.is-disabled{opacity:.5;cursor:not-allowed}
    .switch-row.is-disabled .switch input{cursor:not-allowed}
    .card.simulated{border-color:var(--card-recon-border);background:var(--card-recon-bg)}
    .card.simulated .status-chip{background:var(--accent-amber-bg);border-color:var(--accent-amber-border);color:var(--accent-amber)}

    /* 悬浮圆形气泡按钮 (FAB) — 弹性阻尼悬停与按压 */
    .fab{pointer-events:auto;position:relative;width:56px;height:56px;padding:0;border-radius:9999px;border:1px solid var(--fab-border);background:var(--fab-bg);backdrop-filter:var(--fab-filter);-webkit-backdrop-filter:var(--fab-filter);box-shadow:var(--fab-shadow);color:var(--fab-fg);display:inline-flex;align-items:center;justify-content:center;transition:transform .42s cubic-bezier(.34,1.56,.64,1),box-shadow .24s ease,background .2s ease}
    .fab:hover:not(:disabled){transform:translateY(-2px) scale(1.08);background:var(--fab-bg-hover);border-color:var(--fab-border-hover);box-shadow:var(--fab-shadow-hover)}
    .fab:active:not(:disabled){transform:scale(.9);transition-duration:.14s}
    .fab-icon{position:absolute;transition:transform .28s cubic-bezier(.22,1,.36,1),opacity .2s ease}
    .fab-icon-close{opacity:0;transform:rotate(-90deg) scale(.6)}
    .root.open .fab-icon-main{opacity:0;transform:rotate(90deg) scale(.6)}
    .root.open .fab-icon-close{opacity:1;transform:rotate(0deg) scale(1)}
    .fab-dot{position:absolute;top:2px;right:2px;width:13px;height:13px;border-radius:9999px;background:#8e8e93;border:2px solid var(--fab-rim);box-shadow:0 0 8px rgba(0,0,0,.22);transition:background .2s ease,box-shadow .2s ease}
    .fab-dot.ok{background:var(--dot-green);box-shadow:0 0 9px var(--dot-green)}
    .fab-dot.warn{background:var(--dot-amber);box-shadow:0 0 9px var(--dot-amber)}
    .fab-dot.err{background:var(--dot-red);box-shadow:0 0 9px var(--dot-red);animation:dotPulse 1.8s ease-in-out infinite}
    .fab-badge{position:absolute;left:-3px;bottom:-2px;min-width:20px;height:20px;padding:0 5px;border-radius:9999px;background:var(--primary-bg);border:2px solid var(--fab-rim);color:#fff;font-size:11px;font-weight:700;line-height:16px;text-align:center;font-variant-numeric:tabular-nums;box-shadow:0 3px 10px rgba(0,102,230,.38)}

    @keyframes dotPulse{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(1.16);opacity:.76}}
    @media(max-width:1360px){.root.open .chat-stack{bottom:82px;right:12px}}
    @media(max-width:780px){.new-layout,.image-grid,.driver-row,.settings-grid{grid-template-columns:1fr}.create-bar .seg-control{flex:1 1 100%}.create-bar .new-lead{text-align:left}.new-submit-card{flex-direction:column;align-items:stretch;gap:8px}.submit-row{flex-direction:column;align-items:stretch;flex:none}.submit-row label{flex-direction:column;align-items:stretch;gap:3px}}
    @media(max-width:560px){:host{right:12px;bottom:14px}.chat-stack{right:12px;bottom:82px;max-width:calc(100vw - 24px)}.root.open .chat-stack{top:12px;right:12px;bottom:auto}.grid{grid-template-columns:1fr;gap:0}.panel{width:calc(100vw - 24px);height:min(660px,calc(100vh - 96px));padding:0 14px 14px;border-radius:24px}.top{margin:0 -14px 10px;padding:12px 14px 10px}}
    @media(prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}
  `);
  const uiRoot = el('div', { class: 'root' });
  const chatStack = el('div', { class: 'chat-stack' });
  const noticeLayer = el('div', { class: 'notice-layer' });
  const panel = el('section', { class: 'panel', role: 'dialog', hidden: true });
  bindLang(() => panel.setAttribute('aria-label', tr('appName')));
  const launcherDot = el('span', { class: 'fab-dot' });
  const launcherBadge = el('span', { class: 'fab-badge', hidden: true });
  let panelOpen = false, hideTimer = null;
  const launcher = el('button', { type: 'button', class: 'fab launcher', 'aria-expanded': 'false',
    onclick: () => setPanelOpen(!panelOpen) }, svgNode(ICON_SLIDERS), svgNode(ICON_CLOSE), launcherDot, launcherBadge);
  function setPanelOpen(nextOpen) {
    clearTimeout(hideTimer);
    panelOpen = Boolean(nextOpen);
    launcher.setAttribute('aria-expanded', String(panelOpen));
    launcher.setAttribute('aria-label', panelOpen ? tr('collapsePanel') : launcher.title);
    if (panelOpen) {
      panel.hidden = false;
      void panel.offsetHeight;
      updatePanelGlass();
      uiRoot.classList.add('open');
      renderTasks();
    } else {
      uiRoot.classList.remove('open');
      hideTimer = setTimeout(() => { if (!panelOpen) panel.hidden = true; }, 260);
    }
  }
  function recordNotificationLog(text, kind = 'neutral') {
    if (!text) return;
    void update(s => appendLog(s, Date.now(), text, kind));
  }
  function pulseLogsTab() {
    const logBtn = tabs.querySelector('button[data-name="logs"]');
    if (!logBtn) return;
    logBtn.classList.remove('tab-log-hit');
    void logBtn.offsetWidth;
    logBtn.classList.add('tab-log-hit');
    setTimeout(() => logBtn.classList.remove('tab-log-hit'), 620);
  }
  function showCollapsedBubble(text, kind = 'neutral') {
    while (chatStack.children.length >= BUBBLE_MAX_CLOSED) chatStack.firstElementChild.remove();
    const bubble = el('div', { class: `bubble kind-${kind}`, title: tr('clickToDismiss') }, text);
    let dismissed = false, timer = null;
    const dismiss = () => {
      if (dismissed) return;
      dismissed = true;
      clearTimeout(timer);
      bubble.classList.add('out');
      setTimeout(() => bubble.remove(), 380);
    };
    const startTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(dismiss, kind === 'error' ? BUBBLE_ERROR_TTL_MS : BUBBLE_TTL_MS);
    };
    bubble.addEventListener('click', dismiss);
    bubble.addEventListener('mouseenter', () => clearTimeout(timer));
    bubble.addEventListener('mouseleave', startTimer);
    chatStack.append(bubble);
    attachPillGlass(bubble, 'adlh-lg-bubble', 14, 28, 0.9);
    startTimer();
  }
  function showPanelToastToLogs(text, kind = 'neutral') {
    while (noticeLayer.children.length >= BUBBLE_MAX_OPEN) noticeLayer.firstElementChild.remove();
    const panelRect = panel.getBoundingClientRect();
    const topEl = panel.querySelector('.top');
    const topRect = topEl ? topEl.getBoundingClientRect() : panelRect;
    const offsetIndex = noticeLayer.children.length;
    const startX = panelRect.left + panelRect.width / 2;
    const startY = topRect.bottom + 8 + offsetIndex * 42;
    const toast = el('div', { class: `notice-toast kind-${kind}`, title: tr('clickToDismiss'),
      style: `left:${startX}px;top:${startY}px;transform:translate(-50%,0)` },
      el('span', { class: 'notice-dot', 'aria-hidden': 'true' }), el('span', {}, text));
    let archived = false, timer = null;
    const flyToLogs = () => {
      if (archived) return;
      archived = true;
      clearTimeout(timer);
      const logBtn = tabs.querySelector('button[data-name="logs"]');
      if (!panelOpen || !logBtn) {
        toast.remove();
        return;
      }
      const from = toast.getBoundingClientRect();
      const to = logBtn.getBoundingClientRect();
      const dx = (to.left + to.width / 2) - (from.left + from.width / 2);
      const dy = (to.top + to.height / 2) - (from.top + from.height / 2);
      toast.classList.add('flying');
      void toast.offsetWidth;
      toast.style.transform = `translate(calc(-50% + ${dx}px), ${dy}px) scale(.22)`;
      toast.style.opacity = '0';
      setTimeout(() => {
        toast.remove();
        if (panelOpen) pulseLogsTab();
      }, 540);
    };
    const startTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(flyToLogs, kind === 'error' ? 3600 : 2000);
    };
    toast.addEventListener('click', flyToLogs);
    toast.addEventListener('mouseenter', () => clearTimeout(timer));
    toast.addEventListener('mouseleave', startTimer);
    noticeLayer.append(toast);
    attachPillGlass(toast, 'adlh-lg-toast', 14, 30, 0.9);
    startTimer();
  }
  function pushBubble(text, kind = 'neutral', options = {}) {
    if (!text) return;
    if (!options.skipLog) recordNotificationLog(text, kind);
    if (panelOpen) showPanelToastToLogs(text, kind);
    else showCollapsedBubble(text, kind);
  }
  function notice(text, kind = 'warn', options = {}) {
    if (!text) return;
    pushBubble(text, kind, options);
  }
  const statusPillText = el('span');
  const statusPill = el('span', { class: 'status-pill' }, el('span', { class: 'status-pill-dot' }), statusPillText);
  const debugPillText = el('span');
  bindText(debugPillText, 'pillDebug');
  const debugPill = el('span', { class: 'status-pill warn', hidden: true }, el('span', { class: 'status-pill-dot' }), debugPillText);
  const statusLine = el('div', { class: 'status-line' });
  const views = {}, tabNames = ['tasks', 'create', 'settings', 'logs'];
  const tabsThumb = el('span', { class: 'tabs-thumb', 'aria-hidden': 'true' });
  const tabs = el('nav', { class: 'tabs', role: 'tablist' }, tabsThumb);
  let createMode = 'existing';
  const createSubViews = { existing: el('div'), new: el('div', { hidden: true }) };
  const createThumb = el('span', { class: 'seg-thumb', 'aria-hidden': 'true' });
  const createModeButtons = ['existing', 'new'].map(mode => {
    const b = el('button', { type: 'button', role: 'tab', 'data-create-mode': mode, onclick: () => setCreateMode(mode) });
    bindText(b, mode === 'existing' ? 'tabExisting' : 'tabNew');
    return [mode, b];
  });
  const newLead = el('p', { class: 'muted new-lead', hidden: true }); bindText(newLead, 'newLead');
  const createSwitch = el('div', { class: 'seg-control seg-2', role: 'tablist' }, createThumb, ...createModeButtons.map(([, b]) => b));
  bindLang(() => createSwitch.setAttribute('aria-label', tr('tabCreate')));
  function setCreateMode(mode, shouldLoad = true) {
    createMode = mode === 'new' ? 'new' : 'existing';
    createThumb.style.transform = `translateX(${createMode === 'new' ? 100 : 0}%)`;
    for (const [m, b] of createModeButtons) {
      const selected = m === createMode;
      b.classList.toggle('selected', selected);
      b.setAttribute('aria-selected', String(selected));
    }
    createSubViews.existing.hidden = createMode !== 'existing';
    createSubViews.new.hidden = createMode !== 'new';
    newLead.hidden = createMode !== 'new';
    panel.scrollTop = 0;
    if (shouldLoad) {
      if (createMode === 'existing') autoLoad('instances', loadInstances, 0);
      if (createMode === 'new' && !regionsLoaded) autoLoad('regions', loadRegions, 0);
    }
  }
  function show(name) {
    if (name === 'existing' || name === 'new') {
      setCreateMode(name, false);
      name = 'create';
    }
    for (const key of tabNames) views[key].hidden = key !== name;
    createSubViews.existing.hidden = createMode !== 'existing';
    createSubViews.new.hidden = createMode !== 'new';
    newLead.hidden = createMode !== 'new';
    const idx = tabNames.indexOf(name);
    if (idx >= 0) tabsThumb.style.transform = `translateX(${idx * 100}%)`;
    for (const b of tabs.querySelectorAll('button')) {
      const selected = b.dataset.name === name;
      b.classList.toggle('selected', selected);
      b.setAttribute('aria-selected', String(selected));
    }
    panel.scrollTop = 0;
    renderTasks();
    if (name === 'create') {
      if (createMode === 'existing') autoLoad('instances', loadInstances, 0);
      if (createMode === 'new' && !regionsLoaded) autoLoad('regions', loadRegions, 0);
    }
  }
  for (const [name, key] of [['tasks', 'tabTasks'], ['create', 'tabCreate'], ['settings', 'tabSettings'], ['logs', 'tabLogs']]) {
    const b = button(key, () => show(name), '', true); b.dataset.name = name; b.setAttribute('role', 'tab'); tabs.append(b);
    views[name] = el('div', { hidden: name !== 'tasks' });
  }
  views.create.append(el('div', { class: 'create-bar' }, createSwitch, newLead), createSubViews.existing, createSubViews.new);
  views.existing = createSubViews.existing;
  views.new = createSubViews.new;
  setCreateMode('existing', false);
  const headTitle = el('strong');
  bindLang(() => { headTitle.textContent = `${tr('appName')} v${VERSION}`; });
  const subCaption = el('div', { class: 'sub-caption' });
  bindText(subCaption, 'subCaption');
  const closeBtn = el('button', { type: 'button', class: 'close-btn', onclick: () => setPanelOpen(false) }, svgNode(ICON_CLOSE_SM));
  bindLang(() => { const t = tr('close'); closeBtn.title = t; closeBtn.setAttribute('aria-label', t); });
  panel.append(el('div', { class: 'top' },
    el('header', { class: 'head' },
      el('div', { class: 'title-group' }, headTitle, statusPill, debugPill), closeBtn),
    el('div', { class: 'header-meta' }, subCaption, statusLine),
    tabs), views.tasks, views.create, views.settings, views.logs);
  uiRoot.append(chatStack, noticeLayer, panel, launcher);
  root.append(style, uiRoot);

  // 真实液态玻璃 SVG SDF 位移折射引擎（支持边缘透镜折射、三通道 RGB 色散与无支持环境降级）
  const LG_NS = 'http://www.w3.org/2000/svg';
  const canSvgBackdrop = (() => {
    try {
      const ua = navigator.userAgent || '';
      return /Chrome|Chromium|Edg\//.test(ua) && !/Firefox/.test(ua) && Boolean(globalThis.CSS?.supports?.('backdrop-filter', 'url(#x)'));
    } catch { return false; }
  })();
  const createLgSvgNode = (tag, attrs = {}) => {
    const node = document.createElementNS(LG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    return node;
  };
  let lgDefs = null;
  if (canSvgBackdrop) {
    const lgSvg = createLgSvgNode('svg', { width: 0, height: 0, 'aria-hidden': 'true' });
    lgSvg.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;pointer-events:none;overflow:hidden';
    lgDefs = createLgSvgNode('defs');
    lgSvg.appendChild(lgDefs);
    root.appendChild(lgSvg);
  }
  const sdfRoundRect = (x, y, hw, hh, r) => {
    const dx = Math.abs(x) - hw + r;
    const dy = Math.abs(y) - hh + r;
    return Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) - r;
  };
  const lgMapCache = new Map();
  function getDisplacementMap(width, height, radius, bevel) {
    const key = `${width}x${height}r${radius}b${bevel}`;
    if (lgMapCache.has(key)) return lgMapCache.get(key);
    const ratio = Math.max(width, height) > 220 ? 0.5 : 1;
    const mw = Math.max(16, Math.round(width * ratio));
    const mh = Math.max(16, Math.round(height * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = mw;
    canvas.height = mh;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(mw, mh);
    const data = img.data;
    const hw = width / 2, hh = height / 2;
    const r = Math.min(radius, hw, hh);
    const b = Math.max(4, Math.min(bevel, Math.min(hw, hh)));
    const eps = 1;
    for (let py = 0; py < mh; py++) {
      const y = (py + 0.5) / ratio - hh;
      for (let px = 0; px < mw; px++) {
        const x = (px + 0.5) / ratio - hw;
        const d = sdfRoundRect(x, y, hw, hh, r);
        let dispX = 0, dispY = 0;
        if (d <= 0 && d > -b) {
          // 凸面 squircle 菲涅尔折射曲线：边缘折射最强，中心平坦保证文字清晰。
          const t = Math.min(1, Math.max(0, -d / b));
          const oneMinus = 1 - t;
          const strength = Math.pow(oneMinus, 1.55) * (1 - Math.pow(t, 4));
          const gx = sdfRoundRect(x + eps, y, hw, hh, r) - sdfRoundRect(x - eps, y, hw, hh, r);
          const gy = sdfRoundRect(x, y + eps, hw, hh, r) - sdfRoundRect(x, y - eps, hw, hh, r);
          const gl = Math.hypot(gx, gy) || 1;
          dispX = -(gx / gl) * strength;
          dispY = -(gy / gl) * strength;
        }
        const i = (py * mw + px) * 4;
        data[i] = Math.max(0, Math.min(255, Math.round(128 + dispX * 127)));
        data[i + 1] = Math.max(0, Math.min(255, Math.round(128 + dispY * 127)));
        data[i + 2] = 128;
        data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const url = canvas.toDataURL('image/png');
    if (lgMapCache.size > 24) lgMapCache.delete(lgMapCache.keys().next().value);
    lgMapCache.set(key, url);
    return url;
  }
  function applyLiquidGlassFilter(target, id, { width, height, radius, bevel, scale, blur = 1.2, saturate = 1.55, chroma = 0.06 }) {
    if (!lgDefs || width < 16 || height < 16) return;
    const w = Math.round(width), h = Math.round(height);
    const href = getDisplacementMap(w, h, radius, bevel);
    let filter = lgDefs.querySelector(`#${id}`);
    if (filter) filter.remove();
    const sr = scale, sg = scale * (1 - chroma), sb = scale * (1 - chroma * 2);
    filter = createLgSvgNode('filter', {
      id, x: '0%', y: '0%', width: '100%', height: '100%',
      filterUnits: 'objectBoundingBox', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB'
    });
    const feImg = createLgSvgNode('feImage', { href, x: 0, y: 0, width: w, height: h, preserveAspectRatio: 'none', result: 'map' });
    feImg.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', href);
    filter.append(
      feImg,
      createLgSvgNode('feDisplacementMap', { in: 'SourceGraphic', in2: 'map', scale: sr, xChannelSelector: 'R', yChannelSelector: 'G', result: 'dr' }),
      createLgSvgNode('feColorMatrix', { in: 'dr', type: 'matrix', values: '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', result: 'r' }),
      createLgSvgNode('feDisplacementMap', { in: 'SourceGraphic', in2: 'map', scale: sg, xChannelSelector: 'R', yChannelSelector: 'G', result: 'dg' }),
      createLgSvgNode('feColorMatrix', { in: 'dg', type: 'matrix', values: '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', result: 'g' }),
      createLgSvgNode('feDisplacementMap', { in: 'SourceGraphic', in2: 'map', scale: sb, xChannelSelector: 'R', yChannelSelector: 'G', result: 'db' }),
      createLgSvgNode('feColorMatrix', { in: 'db', type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0', result: 'b' }),
      createLgSvgNode('feBlend', { in: 'r', in2: 'g', mode: 'screen', result: 'rg' }),
      createLgSvgNode('feBlend', { in: 'rg', in2: 'b', mode: 'screen', result: 'rgb' }),
      createLgSvgNode('feGaussianBlur', { in: 'rgb', stdDeviation: blur, result: 'soft' }),
      createLgSvgNode('feColorMatrix', { in: 'soft', type: 'saturate', values: saturate })
    );
    lgDefs.appendChild(filter);
    const val = `url(#${id})`;
    target.style.backdropFilter = val;
    target.style.webkitBackdropFilter = val;
  }
  function updatePanelGlass() {
    if (!lgDefs || panel.hidden) return;
    const w = panel.offsetWidth, h = panel.offsetHeight;
    if (w < 100 || h < 100) return;
    const radius = w <= 560 ? 24 : 28;
    applyLiquidGlassFilter(panel, 'adlh-lg-panel', {
      width: w, height: h, radius, bevel: 42, scale: 52, blur: 3.4, saturate: 1.55, chroma: 0.06
    });
  }
  applyLiquidGlassFilter(launcher, 'adlh-lg-fab', {
    width: 56, height: 56, radius: 28, bevel: 25, scale: 46, blur: 0.35, saturate: 1.65, chroma: 0.12
  });
  let lgResizeTimer = null;
  if (typeof ResizeObserver === 'function' && lgDefs) {
    new ResizeObserver(() => {
      clearTimeout(lgResizeTimer);
      lgResizeTimer = setTimeout(updatePanelGlass, 60);
    }).observe(panel);
  }
  panel.addEventListener('pointermove', e => {
    const r = panel.getBoundingClientRect();
    if (!r.width || !r.height) return;
    panel.style.setProperty('--lg-mx', `${((e.clientX - r.left) / r.width * 100).toFixed(1)}%`);
    panel.style.setProperty('--lg-my', `${((e.clientY - r.top) / r.height * 100).toFixed(1)}%`);
  });
  let lgToastSeq = 0;
  function attachPillGlass(elNode, prefix, bevel = 16, scale = 32, blur = 1.0) {
    if (!lgDefs) return;
    requestAnimationFrame(() => {
      const r = elNode.getBoundingClientRect();
      if (r.width >= 20 && r.height >= 18) {
        const fid = `${prefix}-${++lgToastSeq % 8}`;
        applyLiquidGlassFilter(elNode, fid, { width: r.width, height: r.height, radius: Math.min(20, r.height / 2), bevel, scale, blur, saturate: 1.5 });
      }
    });
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && panelOpen) setPanelOpen(false); });
  let taskStatusSnapshot = null;
  function renderTasks() {
    const s = read(), account = session().account;
    const current = s.tasks.filter(t => t.account === account);
    const count = current.filter(active).length;
    const successCount = current.filter(t => t.status === 'success').length;
    const cancelledCount = current.filter(t => t.status === 'cancelled').length;
    const nextSnapshot = new Map(s.tasks.map(t => [t.id, t.status]));
    if (taskStatusSnapshot) {
      for (const t of current) {
        if (taskStatusSnapshot.get(t.id) === 'active' && t.status === 'success') pushBubble(tr('bubbleSuccess', { name: t.name }), 'ok', { skipLog: true });
      }
    }
    taskStatusSnapshot = nextSnapshot;
    const loggedIn = !!session().token;
    const dotTone = !loggedIn ? 'err' : count > 0 ? (runner ? 'ok' : 'warn') : 'ok';
    const pillLabel = tr(!loggedIn ? 'pillWaitLogin' : count > 0 ? (runner ? 'pillMonitoring' : 'pillWaitTurn') : 'pillReady');
    launcherDot.className = `fab-dot ${dotTone}`;
    statusPill.className = `status-pill ${dotTone}`;
    statusPillText.textContent = pillLabel;
    debugPill.hidden = !s.settings?.debugMode;
    debugPillText.textContent = tr(s.settings?.debugMockStock ? 'pillDebugMock' : 'pillDebug');
    launcherBadge.textContent = String(count);
    launcherBadge.hidden = count === 0;
    launcher.title = tr('launcherTitle', { name: tr('appName'), count });
    launcher.setAttribute('aria-label', panelOpen ? tr('collapsePanel') : launcher.title);
    statusLine.textContent = !loggedIn ? tr('statusWaitLogin') :
      tr('statusLine', { count, role: tr(runner ? 'roleRunner' : 'roleStandby'), interval: s.settings.intervalSeconds });
    const statsRow = el('div', { class: 'stats' },
      el('div', { class: 'stat-card active' }, el('div', { class: 'stat-val' }, String(count)), el('div', { class: 'stat-label' }, tr('statActive'))),
      el('div', { class: 'stat-card success' }, el('div', { class: 'stat-val' }, String(successCount)), el('div', { class: 'stat-label' }, tr('statSuccess'))),
      el('div', { class: 'stat-card cancelled' }, el('div', { class: 'stat-val' }, String(cancelledCount)), el('div', { class: 'stat-label' }, tr('statCancelled'))));
    views.tasks.replaceChildren(statsRow, el('p', { class: 'muted' }, tr('tasksLead')));
    if (!current.length) views.tasks.append(el('div', { class: 'empty-state' }, tr('tasksEmpty')));
    for (const t of current) {
      const reconciling = awaitingReconciliation(t);
      const card = el('article', { class: `card ${t.status}${reconciling ? ' reconciling' : ''}${t.simulated ? ' simulated' : ''}` });
      const actions = el('div', { class: 'bar' }, el('strong', { class: 'card-title' }, t.name));
      if (active(t)) actions.append(button(tr('btnCancelTask'), safeAction(async () => {
        let hadIntent = false;
        await update(s => { const task = s.tasks.find(x => x.id === t.id); if (active(task)) {
          hadIntent = !!task.intent;
          task.status = 'cancelled'; task.message = tr(task.intent ? 'msgCancelledWithIntent' : 'msgCancelledByUser');
        } });
        pushBubble(tr(hadIntent ? 'bubbleCancelIntent' : 'bubbleCancel', { name: t.name }), hadIntent ? 'warn' : 'neutral');
      }), 'danger'));
      else {
        const remove = button(tr('btnRemoveTask'), safeAction(async () => {
          await update(s => removeTask(s, t.id));
          pushBubble(tr('bubbleRemoved', { name: t.name }), 'neutral');
        }));
        remove.disabled = !canRemoveTask(t); actions.append(remove);
      }
      const meta = el('div', { class: 'task-meta' });
      if (t.kind === 'new') meta.append(el('div', { class: 'muted' }, tr('metaNewLine1', {
        gpus: t.config.gpus.join(' → '), count: t.config.gpuCount, regions: t.config.regions.map(r => r.name).join(' → '),
        mem: t.config.minMemoryGb ? tr('metaMemSuffix', { gb: t.config.minMemoryGb }) : '', image: t.config.image.name
      })));
      if (t.kind === 'new') meta.append(el('div', { class: 'muted' }, tr('metaNewLine2', {
        expand: t.config.expandGb, minExpand: t.config.minExpandGb,
        cpu: t.config.minCpuCores ? tr('metaCpuSuffix', { n: t.config.minCpuCores }) : '',
        cpuPer: t.config.minCpuPerGpu ? tr('metaCpuPerSuffix', { n: t.config.minCpuPerGpu }) : ''
      })));
      if (t.kind === 'new') {
        const { min, max } = priceRange(t.config);
        if (min || max) meta.append(el('div', { class: 'muted' }, tr('metaPrice', { min, max: max || tr('priceNoLimit') })));
      }
      if (t.quote) meta.append(el('div', { class: 'muted' }, tr('metaQuote', {
        per: yuan(t.quote.gpuHourlyMilli / t.config.gpuCount), total: yuan(t.quote.gpuHourlyMilli), disk: yuan(t.quote.diskDailyMilli)
      })));
      if (t.kind === 'clone') meta.append(el('div', { class: 'muted' }, tr('metaClone', {
        src: t.sourceUuid,
        target: t.targetFilters ? tr('metaCloneTarget', {
          gpus: t.targetFilters.gpus.join(' → '), count: t.targetFilters.gpuCount,
          mem: t.targetFilters.minMemoryGb ? tr('metaMemSuffix', { gb: t.targetFilters.minMemoryGb }) : ''
        }) : tr('metaCloneKeep')
      })));
      if (t.instanceUuid) meta.append(el('div', { class: 'muted' }, tr('metaInstance', { uuid: t.instanceUuid })));
      if (t.marker) meta.append(el('div', { class: 'muted' }, tr('metaMarker', { marker: t.marker })));
      const event = s.events.find(e => e.id === t.id);
      if (event?.error) meta.append(el('div', { class: 'muted' }, tr('metaEventRetry', { error: event.error })));
      const chipKey = reconciling ? 'chipReconciling' : t.simulated ? 'chipSimulated' : { active: 'chipActive', success: 'chipSuccess', cancelled: 'chipCancelled' }[t.status];
      card.append(actions,
        el('div', { class: 'status-chip' }, tr(chipKey)),
        el('div', { class: 'card-message' }, t.message || tr('msgWaitFirstCheck')),
        ...(meta.children.length ? [meta] : []));
      if ((active(t) || t.status === 'cancelled') && t.intent && Date.now() - t.intent.at > 120_000) {
        card.append(el('div', { class: 'task-actions-footer' }, button(tr(active(t) ? 'btnReconcileRetry' : 'btnReconcileDone'), safeAction(async () => {
          if (!window.confirm(tr(active(t) ? 'confirmReconcileActive' : 'confirmReconcileCancel', { marker: t.marker }))) return;
          await update(s => { const task = s.tasks.find(x => x.id === t.id); if (task && !task.instanceUuid && task.intent?.at === t.intent.at) {
            task.intent = null; task.nextAt = 0; task.message = tr(active(task) ? 'msgReconcileClearedActive' : 'msgReconcileClearedCancel');
          } });
          pushBubble(tr('bubbleClearedIntent', { name: t.name }), 'neutral');
        }))));
      }
      views.tasks.append(card);
    }
    const foreign = s.tasks.filter(t => t.account !== account && active(t)).length;
    if (foreign) views.tasks.append(el('p', { class: 'muted' }, tr('foreignTasks', { count: foreign })));
    const locale = currentLang === 'zh' ? 'zh-CN' : 'en-US';
    const logToolbar = el('div', { class: 'log-toolbar' },
      el('span', { class: 'muted' }, tr('logsCount', { count: s.logs.length })),
      button(tr('btnClearLogs'), safeAction(async () => { await update(st => { st.logs = []; }); })));
    if (!s.logs.length) views.logs.replaceChildren(el('div', { class: 'empty-state' }, tr('logsEmpty')));
    else views.logs.replaceChildren(logToolbar, el('div', { class: 'log-list' }, ...s.logs.map(l => {
      const k = ['ok', 'warn', 'error'].includes(l.kind) ? l.kind : 'neutral';
      return el('div', { class: `log kind-${k}` },
        el('span', { class: 'log-dot', 'aria-hidden': 'true' }),
        el('span', { class: 'log-body' },
          el('span', { class: 'log-time' }, new Date(l.at).toLocaleString(locale)), l.text));
    })));
  }
  function applyLanguage() {
    currentLang = resolveLang(read().settings?.language);
    for (const fn of langBindings) fn();
    renderInstanceRows();
    renderTasks();
  }
  let syncSettingsControls = () => {};
  onState = () => {
    syncSettingsControls();
    const next = resolveLang(read().settings?.language);
    if (next !== currentLang) applyLanguage();
    else renderTasks();
  };
  GM_addValueChangeListener(KEY, () => onState());

  const autoTimers = new Map();
  function cancelAuto(key) { clearTimeout(autoTimers.get(key)); autoTimers.delete(key); }
  function autoLoad(key, fn, delay = 200) {
    cancelAuto(key);
    autoTimers.set(key, setTimeout(async () => {
      autoTimers.delete(key);
      try { await fn(); } catch (error) {
        notice(error.message, 'error');
        if (error instanceof ApiError && session().token && error.code !== 'AccountChanged') autoLoad(key, fn, 10000);
      }
    }, delay));
  }
  let regionsLoaded = false, instancesGeneration = 0, loadedInstances = null;
  const instanceList = el('div'), selectedInstances = new Map();
  function renderInstanceRows() {
    if (!loadedInstances) return;
    instanceList.replaceChildren();
    for (const r of loadedInstances) {
      const cb = input('checkbox', '', { checked: selectedInstances.has(r.uuid), onchange: () => {
        if (cb.checked) selectedInstances.set(r.uuid, r); else selectedInstances.delete(r.uuid);
        refreshCloneEditor();
      } });
      const display = instanceDisplay(r);
      instanceList.append(el('label', { class: 'check instance-option' }, cb, el('span', { class: 'instance-detail' },
        el('strong', {}, r.name || r.uuid), el('span', { class: 'instance-meta' },
          el('span', { class: `state-badge state-${display.tone}` }, display.status),
          el('span', {}, tr('instanceGpuMeta', { gpu: display.gpu, count: display.count })), display.mode ? el('span', { class: 'muted' }, display.mode) : null))));
    }
    if (!loadedInstances.length) instanceList.append(el('p', {}, tr('noInstances')));
  }
  async function loadInstances() {
    const generation = ++instancesGeneration, account = session().account;
    const rows = await api.instances(account);
    if (generation !== instancesGeneration || account !== session().account) return;
    const previouslySelected = new Set(selectedInstances.keys());
    selectedInstances.clear();
    for (const r of rows) if (previouslySelected.has(r.uuid)) selectedInstances.set(r.uuid, r);
    loadedInstances = rows;
    renderInstanceRows();
    refreshCloneEditor();
  }
  const existingModeOpt = el('option', { value: 'existing' }), cloneModeOpt = el('option', { value: 'clone' });
  bindText(existingModeOpt, 'modeExistingOpt'); bindText(cloneModeOpt, 'modeCloneOpt');
  const existingMode = el('select', {}, existingModeOpt, cloneModeOpt);
  const clonePanel = el('div', { hidden: true });
  existingMode.addEventListener('change', () => refreshCloneEditor());
  views.existing.append(section(null, 'secSelectInstances', 'descSelectInstances', instanceList),
    section(null, 'secStartExisting', 'descStartExisting',
    label('lblPowerMode', existingMode), clonePanel,
    button('btnStartSelected', safeAction(async () => {
      if (!selectedInstances.size) throw new Error(tr('errSelectInstance'));
      const account = session().account;
      if (!account) throw new Error(tr('errLoginFirst'));
      const rows = [...selectedInstances.values()];
      const targetFilters = existingMode.value === 'clone' ? readCloneFilters() : null;
      let added = 0;
      await update(s => { for (const r of rows) {
        if (s.tasks.some(t => t.account === account && active(t) && (t.sourceUuid || t.instanceUuid) === r.uuid)) continue;
        const id = uid(), cloning = existingMode.value === 'clone';
        s.tasks.push({ id, kind: existingMode.value, name: cloning ? tr('taskClonePrefix', { name: r.name || r.uuid }) : (r.name || r.uuid), account,
          ...(cloning ? { sourceUuid: r.uuid, marker: `ADLH-${id}`, targetFilters } : { instanceUuid: r.uuid }),
          status: 'active', createdAt: Date.now(), message: tr(cloning ? 'msgWaitClone' : 'msgWaitStart'), nextAt: 0 });
        added++;
      } });
      pushBubble(added ? tr(existingMode.value === 'clone' ? 'bubbleAddedClone' : 'bubbleAddedExisting', { count: added }) : tr('bubbleAlreadyMonitored'), added ? 'ok' : 'neutral');
      show('tasks'); loop();
    }), 'primary', true)));

  function orderedPicker(titleKey, onChange = () => {}) {
    const selected = [], available = el('div', { class: 'picks' }), ordered = el('div', { class: 'ordered-list' }); let options = [];
    const titleNode = el('div', { class: 'picker-title' });
    bindText(titleNode, titleKey);
    function render() {
      available.replaceChildren(...options.map(o => button(o.name, () => {
        const i = selected.findIndex(x => x.id === o.id);
        if (i >= 0) selected.splice(i, 1); else selected.push(o);
        render(); onChange();
      }, selected.some(x => x.id === o.id) ? 'selected' : '')));
      ordered.replaceChildren(...selected.map((o, i) => el('div', { class: 'ordered' }, el('span', {}, `${i + 1}. ${o.name}`),
        button('↑', () => { if (i > 0) { [selected[i - 1], selected[i]] = [selected[i], selected[i - 1]]; render(); } }),
        button('↓', () => { if (i < selected.length - 1) { [selected[i + 1], selected[i]] = [selected[i], selected[i + 1]]; render(); } }))));
    }
    return { node: el('div', {}, titleNode, available, ordered), get: () => clone(selected),
      setOptions(list) {
        options = list;
        const refreshed = selected.map(s => list.find(o => o.id === s.id)).filter(Boolean);
        selected.splice(0, selected.length, ...refreshed); render(); onChange();
      } };
  }
  const gpuHint = el('p', { class: 'muted' });
  bindHint(gpuHint, 'hintSelectRegionFirst');
  const gpuPicker = orderedPicker('pickerGpuTitle', () => {
    resetImages('optImageWaitGpu'); resetDrivers(); refreshNewForm();
    if (gpuPicker.get().length) { autoLoad('drivers', loadDrivers); autoLoad('images', loadImages); }
  });
  const regionPicker = orderedPicker('pickerRegionTitle', () => {
    gpuQueryGeneration++; gpuPicker.setOptions([]);
    cancelAuto('gpus');
    setHint(gpuHint, regionPicker.get().length ? 'hintLoadingGpus' : 'hintSelectRegionFirst');
    refreshNewForm();
    if (regionPicker.get().length) autoLoad('gpus', loadRegionGpus);
  });
  const taskName = input('text', '');
  bindLang(() => { taskName.placeholder = tr('phTaskName'); });
  const gpuCount = input('number', 1, { min: 1, step: 1 });
  const minMemory = input('number', 0, { min: 0, step: 'any' });
  const minCpu = input('number', 0, { min: 0, step: 'any' });
  const minCpuPerGpu = input('number', 0, { min: 0, step: 'any' });
  const minGpuPrice = input('number', 0, { min: 0, step: '0.001' });
  const maxGpuPrice = input('number', 0, { min: 0, step: '0.001' });
  const minExpand = input('number', 0, { min: 0, step: 1 });
  const expand = input('number', 0, { min: 0, step: 1 });
  const driverModeOpt = value => { const o = el('option', { value }); bindText(o, { any: 'optDriverAny', minimum: 'optDriverMin', exact: 'optDriverExact' }[value]); return o; };
  const driverMode = el('select', {}, driverModeOpt('any'), driverModeOpt('minimum'), driverModeOpt('exact'));
  let driverPlaceholderKey = 'optLoadDriversFirst';
  const driverValue = el('select', {}, el('option', { value: '' }));
  bindLang(() => { const opt = driverValue.querySelector('option[value=""]'); if (opt) opt.textContent = tr(driverPlaceholderKey); });
  const driverExact = el('div', { class: 'driver-choices', hidden: true });
  const driverHint = el('p', { class: 'muted' });
  bindHint(driverHint, 'hintSelectGpuForDrivers');
  let driverVersions = [], driverQueryGeneration = 0;
  const exactVersions = new Set();
  function renderDriverOptions() {
    driverExact.replaceChildren(...driverVersions.map(v => {
      const cb = input('checkbox', '', { checked: exactVersions.has(v), onchange: () => {
        if (cb.checked) exactVersions.add(v); else exactVersions.delete(v);
      } });
      return el('label', { class: 'check' }, cb, v);
    }));
  }
  function resetDrivers() {
    cancelAuto('drivers');
    driverQueryGeneration++; driverVersions = []; exactVersions.clear();
    driverPlaceholderKey = 'optWaitDrivers';
    driverValue.replaceChildren(el('option', { value: '' }, tr(driverPlaceholderKey))); renderDriverOptions();
    setHint(driverHint, 'hintSelectGpuForDrivers');
  }
  async function loadDrivers() {
    const gpus = gpuPicker.get(); if (!gpus.length) throw new Error(tr('errPickGpuFirst'));
    const generation = ++driverQueryGeneration, account = session().account;
    setHint(driverHint, 'hintLoadingDrivers');
    try {
      const c = { gpus: gpus.map(g => g.name), regions: regionPicker.get(), gpuCount: 1 };
      const rows = await api.machines(c, account, true);
      if (generation !== driverQueryGeneration || account !== session().account) return;
      driverVersions = availableDrivers(rows.filter(r => c.gpus.includes(r.gpu_name) && c.regions.some(region => region.signs.includes(r.region_sign))));
      exactVersions.clear();
      driverPlaceholderKey = driverVersions.length ? 'optPickMinDriver' : 'optNoDrivers';
      driverValue.replaceChildren(el('option', { value: '' }, tr(driverPlaceholderKey)),
        ...driverVersions.map(v => el('option', { value: v }, v)));
      renderDriverOptions();
      if (driverVersions.length) setHint(driverHint, 'hintDriversLoaded', { count: driverVersions.length });
      else setHint(driverHint, 'hintDriversEmpty');
    } catch (error) {
      if (generation !== driverQueryGeneration || account !== session().account) return;
      setHint(driverHint, 'hintDriversFailed'); throw error;
    } finally { if (generation === driverQueryGeneration) refreshNewForm(); }
  }
  const imgTypeBase = el('option', { value: 'base' }), imgTypePriv = el('option', { value: 'private' });
  bindText(imgTypeBase, 'optImageBase'); bindText(imgTypePriv, 'optImagePrivate');
  const imageType = el('select', {}, imgTypeBase, imgTypePriv);
  let imagePlaceholderKey = 'optImageWaitGpu';
  const imageSelect = el('select', {}, el('option', { value: '' }));
  bindLang(() => { const opt = imageSelect.querySelector('option[value=""]'); if (opt) opt.textContent = tr(imagePlaceholderKey); });
  let images = [], imageQueryGeneration = 0, gpuQueryGeneration = 0;
  function resetImages(key) {
    cancelAuto('images');
    imageQueryGeneration++; images = [];
    imagePlaceholderKey = key;
    imageSelect.replaceChildren(el('option', { value: '' }, tr(imagePlaceholderKey)));
  }
  imageType.addEventListener('change', () => { resetImages('optImageLoading'); refreshNewForm(); if (gpuPicker.get().length) autoLoad('images', loadImages); });
  imageSelect.addEventListener('change', () => refreshNewForm());
  async function loadRegions() {
    const account = session().account;
    const data = await api.call('/api/v1/region/list', undefined, account);
    if (account !== session().account) return;
    if (!Array.isArray(data)) throw new Error(tr('errRegionSchema'));
    regionPicker.setOptions(groupRegions(data));
    regionsLoaded = true;
  }
  async function loadRegionGpus() {
    const regions = regionPicker.get(); if (!regions.length) throw new Error(tr('errPickRegionFirst'));
    const generation = ++gpuQueryGeneration, account = session().account;
    setHint(gpuHint, 'hintLoadingGpus');
    try {
      const [regional, catalog] = await Promise.all([
        api.call('/api/v1/machine/region/gpu_type', { region_sign_list: [...new Set(regions.flatMap(r => r.signs))] }, account),
        api.call('/api/v1/machine/gpu_type', undefined, account)
      ]);
      if (generation !== gpuQueryGeneration || account !== session().account) return;
      const options = regionalGpuOptions(regional, catalog);
      gpuPicker.setOptions(options);
      if (options.length) setHint(gpuHint, 'hintGpusLoaded', { count: options.length });
      else setHint(gpuHint, 'hintGpusEmpty');
    } catch (error) {
      if (generation !== gpuQueryGeneration || account !== session().account) return;
      setHint(gpuHint, 'hintGpusFailed'); throw error;
    } finally { if (generation === gpuQueryGeneration) refreshNewForm(); }
  }
  async function loadImages() {
    const gpus = gpuPicker.get(); if (!gpus.length) throw new Error(tr('errPickGpuFirst'));
    const architectures = new Set(gpus.map(g => `${g.chip_corp}/${g.cpu_arch}`));
    if (architectures.size !== 1) throw new Error(tr('errMixedArch'));
    const generation = ++imageQueryGeneration, type = imageType.value;
    const body = { chip_corp: [gpus[0].chip_corp], cpu_arch: [gpus[0].cpu_arch] };
    const data = await api.call(type === 'base' ? '/api/v1/image/all' : '/api/v1/image/private/get', body, session().account);
    if (generation !== imageQueryGeneration || type !== imageType.value) return;
    if (!Array.isArray(data)) throw new Error(tr('errImageSchema'));
    images = type === 'base' ? flattenImages(data) : data.map(i => ({ type: 'private', uuid: i.image_uuid,
      name: i.name || i.image_uuid, chip_corp: i.chip_corp, cpu_arch: i.cpu_arch, cuda: i.cuda_v }));
    images = images.map(i => ({ ...i, chip_corp: i.chip_corp || gpus[0].chip_corp, cpu_arch: i.cpu_arch || gpus[0].cpu_arch }));
    imagePlaceholderKey = images.length ? 'optImagePick' : 'optImageEmpty';
    imageSelect.replaceChildren(el('option', { value: '' }, tr(imagePlaceholderKey)),
      ...images.map(i => el('option', { value: i.uuid }, i.name)));
    refreshNewForm();
  }
  const minimumDriverField = label('lblMinDriver', driverValue);
  const memFormulaHint = el('p', { class: 'muted' }); bindText(memFormulaHint, 'hintMemFormula');
  const priceFormulaHint = el('p', { class: 'muted' }); bindText(priceFormulaHint, 'hintPriceFormula');
  const filtersFields = el('fieldset', {}, el('div', { class: 'grid' }, label('lblGpuCount', gpuCount), label('lblMinMem', minMemory)),
    memFormulaHint,
    el('div', { class: 'grid' }, label('lblMinCpu', minCpu), label('lblMinCpuPerGpu', minCpuPerGpu)),
    el('div', { class: 'grid' }, label('lblMinPrice', minGpuPrice), label('lblMaxPrice', maxGpuPrice)),
    priceFormulaHint,
    el('div', { class: 'driver-row' }, label('lblDriverFilter', driverMode), minimumDriverField), driverHint, driverExact,
    el('div', { class: 'grid' }, label('lblMinExpand', minExpand), label('lblExpand', expand)));
  const imageFields = el('fieldset', {}, el('div', { class: 'image-grid' }, label('lblImageSource', imageType), label('lblImageUse', imageSelect)));
  const startNewButton = button('btnCreateNew', safeAction(async () => {
      const image = images.find(i => i.uuid === imageSelect.value && i.type === imageType.value);
      const selectedGpus = gpuPicker.get();
      if (image && selectedGpus.some(g => g.chip_corp !== image.chip_corp || g.cpu_arch !== image.cpu_arch)) throw new Error(tr('errArchChanged'));
      const c = { gpus: selectedGpus.map(g => g.name), regions: regionPicker.get(), gpuCount: Number(gpuCount.value),
        driver: { mode: driverMode.value, value: driverMode.value === 'minimum' ? driverValue.value : driverMode.value === 'exact' ? [...exactVersions].join(',') : '' }, minExpandGb: Number(minExpand.value), expandGb: Number(expand.value), minMemoryGb: Number(minMemory.value),
        minCpuCores: Number(minCpu.value), minCpuPerGpu: Number(minCpuPerGpu.value), minGpuPriceYuan: Number(minGpuPrice.value), maxGpuPriceYuan: Number(maxGpuPrice.value), image };
      validateNew(c);
      const account = session().account; if (!account) throw new Error(tr('errLoginFirst'));
      const id = uid(), name = taskName.value.trim();
      await update(s => { s.tasks.push({ id, marker: `ADLH-${id}`, kind: 'new', name: name || tr('defaultNewTaskName', { n: s.tasks.length + 1 }),
        account, config: c, status: 'active', createdAt: Date.now(), nextAt: 0, message: tr('msgWaitFreeGpu') }); });
      pushBubble(tr('bubbleNewStarted', { suffix: name ? (currentLang === 'zh' ? `：${name}` : `: ${name}`) : '' }), 'ok');
      show('tasks'); loop();
    }), 'primary', true);
  function refreshNewForm() {
    const hasGpu = gpuPicker.get().length > 0;
    filtersFields.disabled = !hasGpu; imageFields.disabled = !hasGpu;
    minimumDriverField.hidden = driverMode.value !== 'minimum'; driverExact.hidden = driverMode.value !== 'exact';
    driverValue.disabled = driverMode.value !== 'minimum' || !driverVersions.length;
    startNewButton.disabled = !hasGpu || !imageSelect.value;
  }
  driverMode.addEventListener('change', refreshNewForm);
  const newLeft = el('div', { class: 'new-col' },
    section(1, 'secStep1', 'descStep1', regionPicker.node),
    section(2, 'secStep2', 'descStep2', gpuHint, gpuPicker.node),
    section(4, 'secStep4', 'descStep4', imageFields));
  const newRight = el('div', { class: 'new-col' },
    section(3, 'secStep3', 'descStep3', filtersFields));
  const step5Title = el('span'); bindText(step5Title, 'secStep5');
  const step5Desc = el('p', { class: 'muted' }); bindText(step5Desc, 'descStep5');
  const newSubmit = el('section', { class: 'section new-submit-card' },
    el('div', { class: 'new-submit-head' },
      el('h3', { class: 'section-title' }, el('span', { class: 'step' }, '5'), step5Title), step5Desc),
    el('div', { class: 'submit-row' }, label('lblTaskName', taskName), startNewButton));
  views.new.append(el('div', { class: 'new-layout' }, newLeft, newRight, newSubmit));
  refreshNewForm();

  // 克隆目标与新实例使用相同筛选结构；地区和镜像固定由源实例提供。
  clonePanel.className = 'clone-filter-editor';
  let cloneScopeKey = '', cloneScopeGeneration = 0, cloneDriverGeneration = 0, cloneRegions = [], cloneScopeReady = false;
  let cloneRegionNames = '', cloneCommonCount = 1;
  const cloneScopeHint = el('p', { class: 'muted' }); bindHint(cloneScopeHint, 'hintCloneSelectSource');
  const cloneDriverHint = el('p', { class: 'muted' }); bindHint(cloneDriverHint, 'hintCloneDriverWait');
  const cloneCount = input('number', 1, { min: 1, step: 1 });
  const cloneMemory = input('number', 0, { min: 0, step: 'any' });
  const cloneMinExpand = input('number', 0, { min: 0, step: 1 });
  const cloneExpand = input('number', 0, { min: 0, step: 1 });
  const cloneDriverMode = el('select', {}, driverModeOpt('any'), driverModeOpt('minimum'), driverModeOpt('exact'));
  let cloneDriverPlaceholderKey = 'optSelectGpuAutoLoad';
  const cloneDriverMinimum = el('select', {}, el('option', { value: '' }));
  bindLang(() => { const opt = cloneDriverMinimum.querySelector('option[value=""]'); if (opt) opt.textContent = tr(cloneDriverPlaceholderKey); });
  const cloneDriverExact = el('div', { class: 'driver-choices', hidden: true });
  const cloneExactVersions = new Set();
  const cloneMinimumField = label('lblCloneMinDriver', cloneDriverMinimum);
  function updateCloneDriverMode() {
    cloneMinimumField.hidden = cloneDriverMode.value !== 'minimum';
    cloneDriverExact.hidden = cloneDriverMode.value !== 'exact';
  }
  cloneDriverMode.addEventListener('change', updateCloneDriverMode);
  const cloneGpuPicker = orderedPicker('pickerCloneGpuTitle', () => {
    cloneDriverGeneration++; cancelAuto('clone-drivers'); cloneExactVersions.clear();
    cloneDriverPlaceholderKey = 'optSelectGpuAutoLoad';
    cloneDriverMinimum.replaceChildren(el('option', { value: '' }, tr(cloneDriverPlaceholderKey)));
    cloneDriverExact.replaceChildren();
    if (cloneGpuPicker.get().length) autoLoad('clone-drivers', loadCloneDrivers);
    setHint(cloneDriverHint, cloneGpuPicker.get().length ? 'hintCloneDriverLoading' : 'hintCloneDriverWait');
  });
  bindLang(() => {
    if (cloneScopeReady && cloneRegionNames) {
      setHint(cloneScopeHint, 'hintCloneGpusLoaded', { regions: cloneRegionNames, extra: tr(cloneCommonCount > 1 ? 'hintCloneGpusMulti' : 'hintCloneGpusSingle') });
    }
  });
  async function loadCloneDrivers() {
    const gpus = cloneGpuPicker.get().map(g => g.name); if (!gpus.length || !cloneScopeReady) return;
    const generation = ++cloneDriverGeneration, account = session().account;
    const rows = await api.machines({ gpus, regions: cloneRegions, gpuCount: 1 }, account, true);
    if (generation !== cloneDriverGeneration || account !== session().account) return;
    const versions = availableDrivers(rows.filter(r => gpus.includes(r.gpu_name) && cloneRegions.some(region => region.signs.includes(r.region_sign))));
    cloneDriverPlaceholderKey = 'optPickMinDriver';
    cloneDriverMinimum.replaceChildren(el('option', { value: '' }, tr(cloneDriverPlaceholderKey)), ...versions.map(v => el('option', { value: v }, v)));
    cloneDriverExact.replaceChildren(...versions.map(v => el('label', { class: 'check' },
      input('checkbox', '', { onchange: e => { if (e.target.checked) cloneExactVersions.add(v); else cloneExactVersions.delete(v); } }), v)));
    if (versions.length) setHint(cloneDriverHint, 'hintCloneDriverLoaded', { count: versions.length });
    else setHint(cloneDriverHint, 'hintCloneDriverEmpty');
  }
  function refreshCloneEditor() {
    clonePanel.hidden = existingMode.value !== 'clone';
    const rows = [...selectedInstances.values()];
    const key = clonePanel.hidden ? '' : `${session().account}|${rows.map(r => `${r.uuid}:${r.region_sign}`).sort().join('|')}`;
    if (key === cloneScopeKey) return;
    cloneScopeKey = key; cloneScopeGeneration++; cloneScopeReady = false; cloneRegionNames = '';
    cancelAuto('clone-gpus'); cloneGpuPicker.setOptions([]); cloneRegions = [];
    if (clonePanel.hidden || !rows.length) { setHint(cloneScopeHint, 'hintCloneSelectSource'); return; }
    setHint(cloneScopeHint, 'hintCloneLoadingGpus');
    autoLoad('clone-gpus', loadCloneGpus);
  }
  async function loadCloneGpus() {
    const generation = cloneScopeGeneration, account = session().account, sources = [...selectedInstances.values()];
    if (!sources.length || clonePanel.hidden) return;
    const regions = groupRegions(await api.regions(account));
    const selected = sources.map(source => regions.find(r => r.signs.includes(source.region_sign)));
    if (selected.some(r => !r)) throw new Error(tr('errCloneRegionUnknown'));
    const uniqueRegions = [...new Map(selected.map(r => [r.id, r])).values()];
    const [catalog, ...regional] = await Promise.all([api.call('/api/v1/machine/gpu_type', undefined, account),
      ...uniqueRegions.map(r => api.call('/api/v1/machine/region/gpu_type', { region_sign_list: r.signs }, account))]);
    if (generation !== cloneScopeGeneration || account !== session().account) return;
    const common = regional.map(rows => new Set(regionalGpuOptions(rows, catalog).map(g => g.id)));
    cloneRegions = uniqueRegions; cloneScopeReady = true;
    cloneCommonCount = common.length;
    cloneRegionNames = uniqueRegions.map(r => r.name).join(currentLang === 'zh' ? '、' : ', ');
    cloneGpuPicker.setOptions(catalog.filter(g => common.every(set => set.has(g.gpu_name))).map(g => ({ ...g, id: g.gpu_name, name: g.gpu_name })));
    setHint(cloneScopeHint, 'hintCloneGpusLoaded', { regions: cloneRegionNames, extra: tr(common.length > 1 ? 'hintCloneGpusMulti' : 'hintCloneGpusSingle') });
  }
  function readCloneFilters() {
    if (!cloneScopeReady) throw new Error(tr('errCloneNotReady'));
    const c = { gpus: cloneGpuPicker.get().map(g => g.name), gpuCount: Number(cloneCount.value),
      driver: { mode: cloneDriverMode.value, value: cloneDriverMode.value === 'minimum' ? cloneDriverMinimum.value : cloneDriverMode.value === 'exact' ? [...cloneExactVersions].join(',') : '' },
      minExpandGb: Number(cloneMinExpand.value), expandGb: Number(cloneExpand.value), minMemoryGb: Number(cloneMemory.value) };
    validateNew({ ...c, regions: cloneRegions, image: { uuid: 'source-instance' } }); return c;
  }
  const cloneMemHint = el('p', { class: 'muted' }); bindText(cloneMemHint, 'hintCloneMem');
  const cloneDiskHint = el('p', { class: 'muted' }); bindText(cloneDiskHint, 'hintCloneDisk');
  clonePanel.append(section(null, 'secCloneFilter', 'descCloneFilter',
    cloneScopeHint, cloneGpuPicker.node,
    el('div', { class: 'grid' }, label('lblCloneGpuCount', cloneCount), label('lblCloneMinMem', cloneMemory)),
    cloneMemHint, label('lblCloneDriverFilter', cloneDriverMode),
    cloneDriverHint, cloneMinimumField, cloneDriverExact,
    el('div', { class: 'grid' }, label('lblCloneMinExpand', cloneMinExpand), label('lblCloneExpand', cloneExpand)),
    cloneDiskHint));
  updateCloneDriverMode();

  const settings = normalizeSettings(read().settings);
  const interval = input('number', settings.intervalSeconds, { min: MIN_INTERVAL_SECONDS, step: 1 });
  const sound = input('checkbox', '', { checked: settings.sound });
  const desktop = input('checkbox', '', { checked: settings.desktop });
  const debugMode = input('checkbox', '', { checked: settings.debugMode });
  const debugMockStock = input('checkbox', '', { checked: settings.debugMockStock });
  const debugMockStockRow = switchRow('lblDebugMockStock', debugMockStock);
  function syncDebugMockUi() {
    debugMockStock.disabled = !debugMode.checked;
    debugMockStockRow.classList.toggle('is-disabled', !debugMode.checked);
  }
  syncDebugMockUi();
  const langValues = ['auto', 'zh', 'en'];
  let pendingLang = settings.language;
  const langThumb = el('span', { class: 'seg-thumb', 'aria-hidden': 'true' });
  const langButtons = langValues.map((val, idx) => {
    const key = val === 'auto' ? 'optLangAuto' : val === 'zh' ? 'optLangZh' : 'optLangEn';
    const b = el('button', { type: 'button', role: 'radio', 'data-lang': val, onclick: () => {
      if (val === pendingLang) return;
      setPendingLang(val);
      void saveSettingsNow();
    } });
    bindText(b, key);
    return [val, idx, b];
  });
  function setPendingLang(val) {
    pendingLang = langValues.includes(val) ? val : 'auto';
    const activeIdx = langValues.indexOf(pendingLang);
    langThumb.style.transform = `translateX(${activeIdx * 100}%)`;
    for (const [v, , b] of langButtons) {
      const selected = v === pendingLang;
      b.classList.toggle('selected', selected);
      b.setAttribute('aria-checked', String(selected));
    }
  }
  syncSettingsControls = () => {
    const cur = normalizeSettings(read().settings);
    if (root.activeElement !== interval) interval.value = String(cur.intervalSeconds);
    sound.checked = cur.sound;
    desktop.checked = cur.desktop;
    debugMode.checked = cur.debugMode;
    debugMockStock.checked = cur.debugMockStock;
    syncDebugMockUi();
    setPendingLang(cur.language);
  };
  const saveSettingsNow = safeAction(async () => {
    const n = Number(interval.value);
    if (!Number.isInteger(n) || n < MIN_INTERVAL_SECONDS) {
      interval.value = String(normalizeSettings(read().settings).intervalSeconds);
      throw new Error(tr('errInvalidInterval', { min: MIN_INTERVAL_SECONDS }));
    }
    const nextLang = langValues.includes(pendingLang) ? pendingLang : 'auto';
    const nextDebug = debugMode.checked;
    const nextMockStock = debugMockStock.checked;
    syncDebugMockUi();
    await update(s => { s.settings = { intervalSeconds: n, sound: sound.checked, desktop: desktop.checked, language: nextLang, debugMode: nextDebug, debugMockStock: nextMockStock }; });
    applyLanguage();
    notice(tr(nextDebug ? 'noticeSettingsSavedDebug' : 'noticeSettingsSaved'), nextDebug ? 'warn' : 'ok');
  });
  interval.addEventListener('change', saveSettingsNow);
  sound.addEventListener('change', saveSettingsNow);
  desktop.addEventListener('change', saveSettingsNow);
  debugMode.addEventListener('change', saveSettingsNow);
  debugMockStock.addEventListener('change', saveSettingsNow);
  const langGroup = el('div', { class: 'seg-control', role: 'radiogroup' }, langThumb, ...langButtons.map(([, , b]) => b));
  const langFieldLabel = el('span', { class: 'field-label' });
  bindLang(() => { const t = tr('lblLanguage'); langFieldLabel.textContent = t; langGroup.setAttribute('aria-label', t); });
  setPendingLang(pendingLang);
  const testNotifyBtn = button('btnTestAlert', safeAction(async () => {
    if (sound.checked) await beep();
    if (desktop.checked) GM_notification({ title: tr('appName'), text: tr('notifyTestBody'), timeout: 8000 });
    notice(tr('noticeTestSent'), 'ok');
  }), '', true);
  const importInput = input('file', '', { accept: '.json,application/json', hidden: true });
  importInput.addEventListener('change', safeAction(async () => {
    const file = importInput.files?.[0];
    importInput.value = '';
    if (!file) return;
    let parsed;
    try { parsed = JSON.parse(await file.text()); }
    catch { throw new Error(tr('errImportJson')); }
    const result = await update(s => applyImportedConfig(s, parsed));
    syncSettingsControls();
    applyLanguage();
    const kept = result.kept ? tr('noticeImportedKept', { count: result.kept }) : '';
    notice(tr('noticeImported', { added: result.added, updated: result.updated, kept }), 'ok');
  }));
  const exportBtn = button('btnExportConfig', safeAction(async () => {
    const data = buildExportData(read());
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: `autodl-helper-config-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notice(tr('noticeExported', { count: data.tasks.length }), 'ok');
  }), '', true);
  const importBtn = button('btnImportConfig', () => importInput.click(), '', true);
  const configIOTitle = el('span'); bindText(configIOTitle, 'secConfigIO');
  const configIODesc = el('p', { class: 'muted' }); bindText(configIODesc, 'descConfigIO');
  const configIOCard = el('section', { class: 'section config-io-card' },
    el('div', { class: 'config-io-head' }, el('h3', { class: 'section-title' }, configIOTitle), configIODesc),
    el('div', { class: 'config-io-actions' }, exportBtn, importBtn, importInput));
  views.settings.append(
    el('div', { class: 'settings-grid' },
      section(null, 'secFrequency', 'descFrequency', label('lblInterval', interval)),
      section(null, 'secNotifications', 'descNotifications',
        switchRow('lblSound', sound), switchRow('lblDesktop', desktop),
        el('div', { class: 'notify-actions' }, testNotifyBtn)),
      section(null, 'secLanguage', 'descLanguage', el('div', { class: 'seg-field' }, langFieldLabel, langGroup)),
      section(null, 'secDebug', 'descDebug', switchRow('lblDebugMode', debugMode), debugMockStockRow),
      configIOCard));
  applyLanguage();
  show('tasks'); loop();
  if (session().token) { autoLoad('regions', loadRegions, 0); autoLoad('instances', loadInstances, 0); }
})();
