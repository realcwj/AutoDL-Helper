'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const distCode = fs.readFileSync(path.join(__dirname, '../dist/autodl-helper.user.js'), 'utf8');
const distMod = { exports: {} };
new Function('module', 'exports', distCode)(distMod, distMod.exports);
const { Api, ApiError, Engine, fresh, compareVersion, sortMachines, createPayload, groupRegions,
  flattenImages, regionalGpuOptions, availableDrivers, formatInstanceStatus, instanceDisplay, cloneSourceConfig, clonePayload, cloneDataReady, applyCloneFilters,
  isGpuRunning, validateNew, canRemoveTask, canEditTask, removeTask, updateTask, priceRange, matchesPrice,
  I18N, DEFAULT_SETTINGS, detectBrowserLang, resolveLang, setLang, tr,
  autoTaskName, startTask, pauseTask,
  normalizeSettings, buildExportData, applyImportedConfig, resetConfigState,
  LOG_MAX_ENTRIES, sanitizeLogMeta, maskAccount, appendLog, buildLogExportData, diagnoseMachines, formatProfileData, extractWxQrContent, normalizeWxLoginData, formatStoredUser,
  formatInstanceCardData, parseInstanceUsage, validateCustomSshPwd, formatTimedShutdownInput, summarizeInstancesKpi, filterManagedInstances, buildDebugMockInstances, buildDebugMockSnapshot, imageCascadeLevels,
  hasTransitionInstances, buildInstanceServiceUrls, validatePrivateImageName, validateSshPublicKey, buildChangeImagePayload, buildFileTransferPaths,
  parseVersionManifest, CHANNEL, SCRIPT_VERSION,
  normalizeGpuLookupKey, defaultPriceModeFromProfile, normalizeRankingManifest, extractPaygPricing, bookableIdleCount, extractSpecOptions, aggregateMarketRanking, filterRankingEntries } = distMod.exports;
const copy = x => JSON.parse(JSON.stringify(x));
const GB = 1024 ** 3;
const config = () => ({ gpus: ['RTX 4090D', 'RTX 4090'], regions: [{ name: '北京', signs: ['bj'] }, { name: '西北', signs: ['west'] }],
  gpuCount: 2, minExpandGb: 500, expandGb: 100, driver: { mode: 'minimum', value: '550' },
  image: { type: 'base', uuid: 'base-1', chip_corp: 'nvidia', cpu_arch: 'x86', cuda: '12.1' } });
const machine = (overrides = {}) => ({ machine_id: 'm1', gpu_name: 'RTX 4090D', gpu_idle_num: 2,
  region_sign: 'west', driver_version: '550.54.15', max_data_disk_expand_size: 500 * GB,
  max_instance_num: 10, binding_instance_num: 2, on_line: 1, chip_corp: 'nvidia', cpu_arch: 'x86', highest_cuda_version: '12.4', ...overrides });
const existing = (id, uuid = id) => ({ id, name: id, kind: 'existing', instanceUuid: uuid, account: 'account', status: 'active' });
const newTask = id => ({ id, name: id, marker: `ADLH-${id}`, kind: 'new', config: config(), account: 'account', status: 'active' });
function fixture(tasks, api = {}) {
  let state = { ...fresh(), tasks: copy(tasks) }, time = 100000;
  const calls = [], defaults = {
    instances: async () => [], machines: async () => [machine()], quote: async () => ({ gpuHourlyMilli: 3960, diskDailyMilli: 2500 }),
    create: async () => 'created', clone: async () => 'cloned', snapshot: async () => sourceSnapshot(),
    regions: async () => [{ data_center: 'west', region_name: '西北', region_sign: 'west', visible: 'all', used_for: 'all' }],
    retryClone: async () => {}, powerOn: async () => {}, powerOff: async () => {}, init: async () => {}
  };
  const wrapped = Object.fromEntries(Object.entries({ ...defaults, ...api }).map(([name, fn]) => [name, async (...args) => {
    calls.push([name, ...copy(args)]); return fn(...args);
  }]));
  const read = () => copy(state), update = async fn => { const s = copy(state), value = fn(s); state = s; return value; };
  return { engine: new Engine({ api: wrapped, read, update, now: () => time }), read, update, calls,
    advance(n) { time += n; }, restart() { return new Engine({ api: wrapped, read, update, now: () => time }); } };
}
const sourceRow = () => ({ uuid: 'src', name: '源实例', machine_id: 'original', region_sign: 'west',
  status: 'shutdown', req_gpu_amount: 2, snapshot_gpu_alias_name: 'RTX 4090D', expand_data_disk_size: 100 * GB });
const sourceSnapshot = () => ({ expand_data_disk_size: 100 * GB,
  machine_info_snapshot: { gpu_name: 'RTX 4090D', max_instance_disk_size: 100 * GB },
  image: { image_type: 'public', image_name: 'base', chip_corp: 'nvidia', cpu_arch: 'x86', cuda_version: '12.1' } });
const cloneTask = () => ({ id: 'clone', marker: 'ADLH-clone', name: '克隆任务', kind: 'clone', sourceUuid: 'src', account: 'account', status: 'active' });
test('克隆请求强制复制数据盘，目标盘至少与源盘同大，源 UUID 不被替换', () => {
  const t = cloneTask();
  t.config = cloneSourceConfig(sourceRow(), sourceSnapshot(), [{ data_center: 'west', region_name: '西北', region_sign: 'west', visible: 'all', used_for: 'all' }]);
  const p = clonePayload(t, machine({ max_instance_disk_size: 50 * GB }));
  assert.equal(p.instance_uuid, 'src'); assert.equal(p.instance_info.copy_data_disk_after_clone, true);
  assert.equal(p.instance_info.expand_data_disk, 150 * GB); assert.equal(p.price_info.expand_data_disk, 150 * GB);
  assert.equal(p.instance_info.instance_name, 'ADLH-clone'); assert.equal(p.instance_info.keep_src_user_service_address_after_clone, false);
});
test('克隆先关机原实例，即使原实例 GPU 正在运行也不算成功', async () => {
  const f = fixture([cloneTask()], { instances: async () => [{ ...sourceRow(), status: 'running', start_mode: 'gpu' }] });
  await f.engine.tick();
  assert.equal(f.calls.filter(c => c[0] === 'powerOff').length, 1);
  assert.equal(f.calls.filter(c => c[0] === 'clone').length, 0); assert.equal(f.read().tasks[0].status, 'active');
});
test('克隆可更换 GPU/卡数及筛选条件，但不能覆盖源地区和镜像', () => {
  const base = cloneSourceConfig(sourceRow(), sourceSnapshot(), [{ data_center: 'west', region_name: '西北', region_sign: 'west', visible: 'all', used_for: 'all' }]);
  const c = applyCloneFilters(base, { gpus: ['RTX 4090'], gpuCount: 3, minExpandGb: 500, expandGb: 20,
    driver: { mode: 'minimum', value: '570.10' }, regions: [{ signs: ['bj'] }], image: { uuid: 'wrong' } });
  assert.deepEqual(c.gpus, ['RTX 4090']); assert.equal(c.gpuCount, 3); assert.equal(c.expandGb, 100);
  assert.deepEqual(c.regions, base.regions); assert.deepEqual(c.image, base.image);
  assert.equal(c.driver.value, '570.10'); assert.equal(c.minExpandGb, 500);
});
test('克隆目标按自选卡型优先级筛选，忽略跨地区及不符驱动主机', async () => {
  const task = cloneTask(); task.targetFilters = { gpus: ['RTX 4090', 'RTX 4090D'], gpuCount: 3,
    driver: { mode: 'exact', value: '570.10' }, minExpandGb: 500, expandGb: 100 };
  const candidate = overrides => machine({ max_instance_disk_size: 100 * GB, gpu_idle_num: 4, driver_version: '570.10', ...overrides });
  const f = fixture([task], { instances: async () => [sourceRow()], machines: async () => [
    candidate({ machine_id: 'wrong-region', gpu_name: 'RTX 4090', region_sign: 'bj' }),
    candidate({ machine_id: 'wrong-driver', gpu_name: 'RTX 4090', driver_version: '550.54.15' }),
    candidate({ machine_id: 'fallback' }), candidate({ machine_id: 'preferred', gpu_name: 'RTX 4090' })] });
  await f.engine.tick(); assert.equal(f.calls.find(c => c[0] === 'clone')[2].machine_id, 'preferred');
  assert.equal(f.read().tasks[0].config.gpuCount, 3);
});
test('克隆仅选择同型号同地区的其他主机，等待数据盘完成后通知', async () => {
  let rows = [sourceRow()];
  const f = fixture([cloneTask()], { instances: async () => rows,
    machines: async () => [machine({ machine_id: 'original', max_instance_disk_size: 100 * GB }),
      machine({ machine_id: 'too-small', max_instance_disk_size: 50 * GB, max_data_disk_expand_size: 149 * GB }),
      machine({ machine_id: 'target', max_instance_disk_size: 50 * GB })] });
  await f.engine.tick();
  assert.equal(f.calls.find(c => c[0] === 'clone')[2].machine_id, 'target');
  rows.push({ uuid: 'cloned', name: 'ADLH-clone', status: 'running', start_mode: 'gpu',
    additional_info: { copy_data_disk_after_clone_status: 'Running' } });
  await f.restart().tick(); assert.equal(f.read().tasks[0].status, 'active'); assert.equal(f.read().events.length, 0);
  rows[1].additional_info.copy_data_disk_after_clone_status = 'Succeed';
  await f.engine.tick();
  assert.equal(f.read().tasks.length, 0);
  assert.equal(f.read().events.length, 1);
  assert.equal(f.read().events[0].instanceUuid, 'cloned');
  assert.equal(f.calls.filter(c => c[0] === 'clone').length, 1);
});
test('克隆结果不确定时刷新不重复下单，通过名称认领原克隆实例', async () => {
  let rows = [sourceRow()];
  const f = fixture([cloneTask()], { instances: async () => rows,
    machines: async () => [machine({ max_instance_disk_size: 100 * GB })],
    clone: async () => { throw new ApiError('超时', 'NetworkError', true); } });
  await f.engine.tick(); f.advance(300000); await f.restart().tick();
  assert.equal(f.calls.filter(c => c[0] === 'clone').length, 1);
  rows.push({ uuid: 'recovered', name: 'ADLH-clone', status: 'running', start_mode: 'gpu',
    additional_info: { copy_data_disk_after_clone_status: 'Succeed' } });
  await f.restart().tick();
  assert.equal(f.read().tasks.length, 0);
  assert.equal(f.read().events[0].instanceUuid, 'recovered');
});
test('缺少容量或复制完成状态时不冒报克隆完成；克隆失败重试原目标', async () => {
  assert.throws(() => cloneSourceConfig(sourceRow(), { image: {} }, []));
  assert.equal(cloneDataReady({ additional_info: { copy_data_disk_after_clone_status: 'Failed' } }), false);
  assert.equal(cloneDataReady({}), false);
  const t = cloneTask(); t.instanceUuid = 'target';
  const f = fixture([t], { instances: async () => [{ uuid: 'target', status: 'created_clone_failed' }] });
  await f.engine.tick(); assert.equal(f.calls.filter(c => c[0] === 'retryClone').length, 1);
  assert.equal(f.calls.filter(c => c[0] === 'clone').length, 0);
});

test('驱动版本按数字比较，未知版本不能通过受限筛选', () => {
  assert.equal(compareVersion('550.9', '550.10'), -1);
  assert.equal(compareVersion('550', '550.0'), 0);
  assert.equal(compareVersion('', '550'), null);
  assert.equal(sortMachines([machine({ driver_version: 'unknown' })], config()).length, 0);
});
test('最低内存按每卡内存乘目标卡数计算，缺省和零门槛不受影响', () => {
  const c = { ...config(), minMemoryGb: 128 };
  assert.equal(sortMachines([machine({ mem_per_gpu: 64 * GB })], c).length, 1);
  assert.equal(sortMachines([machine({ mem_per_gpu: 63 * GB })], c).length, 0);
  assert.equal(sortMachines([machine({})], c).length, 0);
  assert.equal(sortMachines([machine({ mem_per_gpu: 64 * GB })], { ...c, gpuCount: 1 }).length, 0);
  assert.equal(sortMachines([machine({})], { ...c, minMemoryGb: 0 }).length, 1);
  assert.throws(() => validateNew({ ...config(), minMemoryGb: -1 }));
  assert.throws(() => validateNew({ ...config(), minMemoryGb: NaN }));
});
test('克隆目标保留最低内存条件并用更改后的卡数计算', async () => {
  const task = cloneTask(); task.targetFilters = { gpus: ['RTX 4090D'], gpuCount: 3, minMemoryGb: 192,
    driver: { mode: 'any', value: '' }, minExpandGb: 0, expandGb: 100 };
  const candidate = overrides => machine({ gpu_idle_num: 3, max_instance_disk_size: 100 * GB, ...overrides });
  const f = fixture([task], { instances: async () => [sourceRow()], machines: async () => [
    candidate({ machine_id: 'small', mem_per_gpu: 32 * GB }), candidate({ machine_id: 'enough', mem_per_gpu: 64 * GB })] });
  await f.engine.tick(); assert.equal(f.calls.find(c => c[0] === 'clone')[2].machine_id, 'enough');
  assert.equal(f.read().tasks[0].config.minMemoryGb, 192);
});
test('GPU 优先于地区，多卡数量和 GB/字节转换参与筛选', () => {
  const c = config();
  const rows = [machine({ machine_id: 'lowerGpu', gpu_name: 'RTX 4090', region_sign: 'bj' }),
    machine({ machine_id: 'preferred' }), machine({ machine_id: 'best', region_sign: 'bj' }),
    machine({ machine_id: 'noCards', gpu_idle_num: 1 }), machine({ machine_id: 'diskSmall', max_data_disk_expand_size: 499 * GB })];
  assert.deepEqual(sortMachines(rows, c).map(m => m.machine_id), ['best', 'preferred', 'lowerGpu']);
});
test('指定驱动可多选，实际扩容也必须满足容量限制', () => {
  const c = config(); c.driver = { mode: 'exact', value: '550.54.15, 570.10' };
  assert.equal(sortMachines([machine()], c).length, 1);
  assert.equal(sortMachines([machine({ driver_version: '550.54.16' })], c).length, 0);
  c.expandGb = 501;
  assert.equal(sortMachines([machine()], c).length, 0);
});
test('维护、实例槽位耗尽、镜像架构或驱动不兼容的主机不会创建', () => {
  const rows = [machine({ on_line: 3 }), machine({ binding_instance_num: 10 }), machine({ cpu_arch: 'arm64' }),
    machine({ highest_cuda_version: '11.8' })];
  assert.equal(sortMachines(rows, config()).length, 0);
});
test('创建请求使用当前网页 base_image_uuid、按量计费、扩容字节和唯一名称', () => {
  const t = newTask('one'), p = createPayload(t, machine());
  assert.equal(p.instance_info.base_image_uuid, 'base-1');
  assert.equal(p.instance_info.instance_name, 'ADLH-one');
  assert.equal(p.instance_info.req_gpu_amount, 2);
  assert.equal(p.price_info.expand_data_disk, 100 * GB);
  assert.equal(p.instance_info.charge_type, 'payg');
  t.config.image = { type: 'private', uuid: 'mine' };
  assert.equal(createPayload(t, machine()).instance_info.private_image_uuid, 'mine');
  assert.equal(createPayload(t, machine()).instance_info.base_image_uuid, '');
});
test('实时地区分组和基础镜像树展开', () => {
  assert.deepEqual(groupRegions([{ region_sign: 'w1', data_center: 'west', region_name: '西北', visible: 'all', used_for: 'all' },
    { region_sign: 'w2', data_center: 'west', region_name: '西北', visible: 'all', used_for: 'all' },
    { region_sign: 'vip', data_center: 'private', visible: 'enterprise', used_for: 'all' }])[0].signs, ['w1', 'w2']);
  assert.equal(flattenImages([{ label_name: 'PyTorch', children: [{ label_name: '2.5', children: [
    { label_name: { uuid: 'image', v: '12.4', cpu_arch: 'x86', chip_corp: 'nvidia' } } ] }] }])[0].name, 'PyTorch / 2.5 / 12.4');
});
test('地区 GPU 仅展示当地型号，保留零空闲型号并合并架构信息', () => {
  const catalog = ['RTX 4090', 'RTX 4090D', 'RTX 5090', 'CPU'].map(gpu_name => ({
    gpu_name, chip_corp: gpu_name === 'CPU' ? 'cpu' : 'nvidia', cpu_arch: 'x86'
  }));
  const result = regionalGpuOptions([{ 'RTX 4090': { idle: 0 } }, { 'RTX 4090D': { idle: 2 } },
    { 'RTX 4090': { idle: 1 }, CPU: {} }], catalog);
  assert.deepEqual(result.map(g => g.id), ['RTX 4090', 'RTX 4090D']);
  assert.equal(result[0].cpu_arch, 'x86');
  assert.equal(result[0].chip_corp, 'nvidia');
  assert.deepEqual(regionalGpuOptions([], catalog), []);
  assert.throws(() => regionalGpuOptions({}, catalog));
});
test('驱动选项去重、忽略无效字段，按数值而非字符串排序', () => {
  assert.deepEqual(availableDrivers(['550.9', '550.10', '570.10', '550.9', '', 'unknown'].map(driver_version => ({ driver_version }))), ['570.10', '550.10', '550.9']);
});
test('实例展示显卡快照型号，运行/关机颜色区分，无卡模式保留型号', () => {
  const d = instanceDisplay({ snapshot_gpu_alias_name: 'RTX 4090D', start_mode: 'non_gpu', status: 'running', req_gpu_amount: 2 });
  assert.equal(d.gpu, 'RTX 4090D'); assert.equal(d.tone, 'running'); assert.equal(d.mode, '无卡模式');
  assert.equal(instanceDisplay({ status: 'shutdown' }).tone, 'shutdown');
  assert.equal(instanceDisplay({ status: 'shutdown_by_starting_error' }).tone, 'shutdown');
  assert.equal(instanceDisplay({ status: 'starting' }).tone, 'pending');
});
test('已选择多个实例全部完成，单个成功不终止其他任务', async () => {
  const f = fixture([existing('a'), existing('b')], { instances: async () => [
    { uuid: 'a', status: 'running', start_mode: 'gpu' }, { uuid: 'b', status: 'shutdown', start_mode: 'gpu' }] });
  await f.engine.tick();
  assert.deepEqual(f.read().tasks.map(t => t.id), ['b']);
  assert.equal(f.read().tasks[0].status, 'active');
  assert.equal(f.read().events.length, 1);
  assert.equal(f.calls.filter(c => c[0] === 'powerOn').length, 1);
  await f.engine.tick(); assert.equal(f.read().events.length, 1);
});
test('无卡模式先关机，等待关机完成才 GPU 开机，最终才算成功', async () => {
  let row = { uuid: 'a', status: 'running', start_mode: 'non_gpu' };
  const f = fixture([existing('a')], { instances: async () => [row] });
  await f.engine.tick(); assert.equal(f.calls.filter(c => c[0] === 'powerOff').length, 1);
  await f.engine.tick(); assert.equal(f.calls.filter(c => c[0] === 'powerOff').length, 1);
  assert.equal(f.calls.filter(c => c[0] === 'powerOn').length, 0);
  row.status = 'shutting_down'; await f.engine.tick();
  row.status = 'shutdown'; await f.engine.tick();
  assert.equal(f.calls.filter(c => c[0] === 'powerOn').length, 1);
  assert.equal(f.read().tasks[0].status, 'active');
  row = { ...row, status: 'running', start_mode: 'gpu' }; await f.engine.tick();
  assert.equal(f.read().tasks.length, 0);
  assert.equal(f.read().events[0].instanceUuid, 'a');
});
test('未知开机模式和 starting 状态都不能冒报成功', () => {
  assert.equal(isGpuRunning({ status: 'running' }), false);
  assert.equal(isGpuRunning({ status: 'starting', start_mode: 'gpu' }), false);
  assert.equal(isGpuRunning({ status: 'running', start_mode: 'non_gpu' }), false);
});
test('两个新实例任务各创建一个，与已有实例任务独立', async () => {
  const f = fixture([existing('a'), newTask('b'), newTask('c')], {
    instances: async () => [{ uuid: 'a', status: 'running', start_mode: 'gpu' }], create: async t => `result-${t.id}` });
  await f.engine.tick();
  assert.equal(f.read().tasks.some(t => t.id === 'a'), false);
  assert.equal(f.read().events[0].instanceUuid, 'a');
  assert.equal(f.calls.filter(c => c[0] === 'create').length, 2);
  await f.engine.tick(); assert.equal(f.calls.filter(c => c[0] === 'create').length, 2);
});
test('创建超时保留 intent，刷新后通过唯一名称找到原实例，不重复创建', async () => {
  let rows = [];
  const f = fixture([newTask('b')], { instances: async () => rows, create: async () => { throw new ApiError('超时', 'NetworkError', true); } });
  await f.engine.tick(); assert.ok(f.read().tasks[0].intent);
  f.advance(300000); const restarted = f.restart();
  await restarted.tick(); assert.equal(f.calls.filter(c => c[0] === 'create').length, 1);
  rows = [{ uuid: 'new-id', name: 'ADLH-b', status: 'running', start_mode: 'gpu' }];
  await restarted.tick();
  assert.equal(f.read().tasks[0].status, 'success');
  assert.equal(f.read().tasks[0].instanceUuid, 'new-id');
});
test('明确库存不足时继续重试，不终止任务', async () => {
  const f = fixture([newTask('b')], { create: async () => { throw new ApiError('库存不足', 'MachineGpuNumUpdateFailed'); } });
  await f.engine.tick(); assert.equal(f.read().tasks[0].intent, null);
  assert.equal(f.read().tasks[0].status, 'active');
  f.advance(10000); await f.engine.tick(); assert.equal(f.calls.filter(c => c[0] === 'create').length, 2);
});
test('服务器已接受但返回未知结构，保留创建意图而非重复下单', async () => {
  const f = fixture([newTask('b')], { create: async () => ({ unknown: true }) });
  await f.engine.tick(); await f.restart().tick();
  assert.ok(f.read().tasks[0].intent);
  assert.equal(f.calls.filter(c => c[0] === 'create').length, 1);
});
test('读取库存期间取消任务，禁止发出创建请求', async () => {
  const f = fixture([newTask('b')], { machines: async () => {
    await f.update(s => { s.tasks[0].status = 'cancelled'; }); return [machine()];
  } });
  await f.engine.tick(); assert.equal(f.calls.filter(c => c[0] === 'create').length, 0);
});
test('已发出创建请求后取消，仍保存返回 UUID，取消不隐瞒已创建结果', async () => {
  const f = fixture([newTask('b')], { create: async () => {
    await f.update(s => { s.tasks[0].status = 'cancelled'; }); return 'already-created';
  } });
  await f.engine.tick();
  assert.equal(f.read().tasks[0].instanceUuid, 'already-created');
  assert.equal(f.read().tasks[0].status, 'cancelled');
});
test('登录失效不终止任务，退避后自动恢复', async () => {
  let loggedIn = false;
  const f = fixture([existing('a')], { instances: async () => {
    if (!loggedIn) throw new ApiError('请登录', 'AuthorizeFailed');
    return [{ uuid: 'a', status: 'running', start_mode: 'gpu' }];
  } });
  await f.engine.tick(); assert.equal(f.read().tasks[0].status, 'active');
  loggedIn = true; f.advance(10000); await f.restart().tick();
  assert.equal(f.read().tasks.length, 0);
  assert.equal(f.read().events[0].instanceUuid, 'a');
});
test('已创建但初始化失败，仅重试原实例，不再创建第二个', async () => {
  const t = newTask('b'); t.instanceUuid = 'created';
  const f = fixture([t], { instances: async () => [{ uuid: 'created', status: 'create_failed' }] });
  await f.engine.tick();
  assert.equal(f.calls.filter(c => c[0] === 'init').length, 1);
  assert.equal(f.calls.filter(c => c[0] === 'create').length, 0);
});
test('接口每次读取最新会话，不发送其他账号的任务，不持久化 token', async () => {
  let calls = 0;
  const api = new Api(() => ({ token: 'secret', account: 'other', appVersion: '1' }), async () => { calls++; });
  await assert.rejects(api.powerOn('a', 'account'), { code: 'AccountChanged' });
  assert.equal(calls, 0);
  assert.equal(JSON.stringify(fresh()).includes('token'), false);
});
test('实例列表和库存列表按返回分页大小完整翻页', async () => {
  const bodies = [];
  const api = new Api(() => ({ token: 'secret', account: 'account', appVersion: '1' }), async (path, req) => {
    const body = JSON.parse(req.body); bodies.push(body);
    return { ok: true, json: async () => ({ code: 'Success', data: { list: [{ uuid: `p${body.page_index}` }], page_size: 1, result_total: 2 } }) };
  });
  assert.deepEqual((await api.instances('account')).map(r => r.uuid), ['p1', 'p2']);
  assert.deepEqual(bodies.map(b => b.page_index), [1, 2]);
});
test('HTTP 500、解析失败和网络失败标记结果不确定', async () => {
  for (const fetcher of [async () => ({ ok: false, status: 500 }), async () => ({ ok: true, json: async () => { throw Error(); } }),
    async () => { throw Error('network'); }]) {
    const api = new Api(() => ({ token: 'secret', account: 'account', appVersion: '1' }), fetcher);
    await assert.rejects(api.powerOn('a', 'account'), error => error.uncertain === true);
  }
});
test('任务配置拒绝空镜像、非法数量和驱动版本', () => {
  assert.doesNotThrow(() => validateNew(config()));
  for (const change of [{ gpuCount: 0 }, { expandGb: -1 }, { image: null }, { driver: { mode: 'minimum', value: 'oops' } }]) {
    assert.throws(() => validateNew({ ...config(), ...change }));
  }
});

test('未知业务错误和 HTTP 408 保留意图，不重复提交订单', async () => {
  for (const response of [
    { ok: true, json: async () => ({ code: 'InternalError', msg: 'internal error' }) },
    { ok: false, status: 408 }, { ok: false, status: 429 }
  ]) {
    let orders = 0;
    const api = new Api(() => ({ account: 'account', token: 'mock', appVersion: '1' }), async () => { orders++; return response; });
    const f = fixture([newTask('b')], { create: (t, m) => api.create(t, m) });
    await f.engine.tick(); assert.ok(f.read().tasks[0].intent);
    f.advance(300000); await f.restart().tick(); assert.equal(orders, 1);
  }
});

test('普通异常没有明确未创建证据，仍保留意图', async () => {
  const f = fixture([newTask('b')], { create: async () => { throw new Error('unexpected'); } });
  await f.engine.tick(); assert.ok(f.read().tasks[0].intent);
  f.advance(300000); await f.engine.tick(); assert.equal(f.calls.filter(c => c[0] === 'create').length, 1);
});

test('在途创建取消后不能移除，返回 UUID 仍保留且之后可以移除', async () => {
  const f = fixture([newTask('b')], { create: async () => {
    await f.update(s => { s.tasks[0].status = 'cancelled'; });
    assert.equal(canRemoveTask(f.read().tasks[0]), false);
    await assert.rejects(f.update(s => removeTask(s, 'b')), /暂不可删除/);
    return 'paid-instance';
  } });
  await f.engine.tick(); const saved = f.read().tasks[0];
  assert.equal(saved.instanceUuid, 'paid-instance'); assert.equal(saved.status, 'cancelled');
  assert.equal(canRemoveTask(saved), true);
  await f.update(s => removeTask(s, 'b')); assert.equal(f.read().tasks.length, 0);
});

test('取消后创建超时，刷新继续只读核对，不能开关机或重下单', async () => {
  let rows = [];
  const f = fixture([newTask('b')], { instances: async () => rows, create: async () => {
    await f.update(s => { s.tasks[0].status = 'cancelled'; });
    throw new ApiError('timeout', 'NetworkError', true);
  } });
  await f.engine.tick(); await f.restart().tick();
  assert.ok(f.read().tasks[0].intent);
  rows = [{ uuid: 'paid-instance', name: 'ADLH-b', status: 'shutdown' }];
  await f.restart().tick(); const saved = f.read().tasks[0];
  assert.equal(saved.status, 'cancelled'); assert.equal(saved.instanceUuid, 'paid-instance'); assert.equal(saved.intent, null);
  assert.equal(f.calls.filter(c => ['create', 'powerOn', 'powerOff'].includes(c[0])).length, 1);
});

test('取消后的明确未创建错误解除核对，可移除记录', async () => {
  const f = fixture([newTask('b')], { create: async () => {
    await f.update(s => { s.tasks[0].status = 'cancelled'; });
    throw new ApiError('no stock', 'MachineGpuNumUpdateFailed');
  } });
  await f.engine.tick(); assert.equal(canRemoveTask(f.read().tasks[0]), true);
});

test('明确无库存的开机失败不占用受理等待时间，超时仍等待', async () => {
  for (const uncertain of [false, true]) {
    const f = fixture([existing('a')], {
      instances: async () => [{ uuid: 'a', status: 'shutdown' }],
      powerOn: async () => { throw new ApiError('error', uncertain ? 'NetworkError' : 'MachineGpuNumUpdateFailed', uncertain); }
    });
    await f.engine.tick(); f.advance(10000); await f.engine.tick();
    assert.equal(f.calls.filter(c => c[0] === 'powerOn').length, uncertain ? 1 : 2);
  }
});

test('GPU 空闲数量缺失或非法时跳过主机', () => {
  for (const value of [undefined, 'oops', NaN]) assert.equal(sortMachines([machine({ gpu_idle_num: value })], config()).length, 0);
});

test('双卡 4090 按实例 CPU 和 250GB 扩容筛选，原价不参与过滤', () => {
  const c = { ...config(), gpus: ['RTX 4090'], gpuCount: 2, minCpuCores: 25, minGpuPriceYuan: 1.98, maxGpuPriceYuan: 1.98,
    minExpandGb: 250, expandGb: 250 };
  const good = machine({ gpu_name: 'RTX 4090', cpu_per_gpu: 12.5, max_data_disk_expand_size: 250 * GB,
    machine_sku_info: [{ type: 'payg', current_price: 1980 }, { type: 'daily', current_price: 40000 }] });
  assert.equal(sortMachines([good], c).length, 1);
  for (const change of [
    { cpu_per_gpu: 12 }, { cpu_per_gpu: undefined }, { max_data_disk_expand_size: 249 * GB }
  ]) assert.equal(sortMachines([{ ...good, ...change }], c).length, 0);
  assert.equal(sortMachines([{ ...good, machine_sku_info: [{ type: 'payg', current_price: 2200 }] }], c).length, 1);
  const payload = createPayload({ config: c, marker: 'test' }, good);
  assert.equal(payload.instance_info.req_gpu_amount, 2); assert.equal(payload.instance_info.expand_data_disk, 250 * GB);
  assert.equal(sortMachines([good], { ...c, minCpuPerGpu: 25 }).length, 0);
  assert.equal(sortMachines([{ ...good, cpu_per_gpu: 25 }], { ...c, minCpuPerGpu: 25 }).length, 1);
});

test('CPU 和价格筛选拒绝非法值', () => {
  for (const change of [{ minCpuCores: -1 }, { minCpuPerGpu: Infinity }, { minGpuPriceYuan: NaN }, { maxGpuPriceYuan: 1.9801 },
    { minGpuPriceYuan: 2, maxGpuPriceYuan: 1.98 }])
    assert.throws(() => validateNew({ ...config(), ...change }));
});

test('平台预览报价取最终 GPU 折后金额，数据盘日费单列，请求参数与下单一致', async () => {
  let request;
  const api = new Api(() => ({ account: 'account', token: 'mock', appVersion: '1' }), async (url, req) => {
    request = [url, JSON.parse(req.body)];
    return { ok: true, json: async () => ({ code: 'Success', data: {
      origin_price: 4400,
      discount_list: [
        { product_type: 'instance', type: 'member_discount', origin_price: 4400, total_reduction: 220 },
        { product_type: 'instance', type: 'coupon_discount', origin_price: 4180, total_reduction: 220 },
        { product_type: 'data_disk', origin_price: 3000, total_reduction: 500 }
      ], data_disk_info: { data_disk_deal_daily_price: 2500 }
    } }) };
  });
  const t = newTask('priced'); t.config.expandGb = 250;
  assert.deepEqual(await api.quote(t, machine()), { gpuHourlyMilli: 3960, diskDailyMilli: 2500 });
  assert.equal(request[0], '/api/v1/order/price/preview');
  assert.deepEqual(request[1], createPayload(t, machine()).price_info);
  assert.deepEqual(request[1].coupon_id_list, []);
  assert.equal(request[1].num, 2); assert.equal(request[1].expand_data_disk, 250 * GB);
});

test('无折扣时使用平台原金额，克隆报价包含实际所需扩容', async () => {
  let body;
  const api = new Api(() => ({ account: 'account', token: 'mock', appVersion: '1' }), async (url, req) => {
    body = JSON.parse(req.body);
    return { ok: true, json: async () => ({ code: 'Success', data: { origin_price: 4400, discount_list: [] } }) };
  });
  const t = cloneTask();
  t.config = cloneSourceConfig(sourceRow(), sourceSnapshot(), [{ data_center: 'west', region_name: '西北', region_sign: 'west', visible: 'all', used_for: 'all' }]);
  const m = machine({ max_instance_disk_size: 50 * GB });
  assert.deepEqual(await api.quote(t, m), { gpuHourlyMilli: 4400, diskDailyMilli: 0 });
  assert.deepEqual(body, clonePayload(t, m).price_info);
  assert.equal(body.expand_data_disk, 150 * GB);
});

test('折后单卡区间包含两端，支持单侧限制和等值匹配', () => {
  const c = { gpuCount: 2, minGpuPriceYuan: 1.8, maxGpuPriceYuan: 1.98 };
  for (const total of [3600, 3800, 3960]) assert.equal(matchesPrice({ gpuHourlyMilli: total }, c), true);
  for (const total of [3599, 3961]) assert.equal(matchesPrice({ gpuHourlyMilli: total }, c), false);
  assert.equal(matchesPrice({ gpuHourlyMilli: 3960 }, { ...c, minGpuPriceYuan: 1.98 }), true);
  assert.equal(matchesPrice({ gpuHourlyMilli: 3959 }, { ...c, minGpuPriceYuan: 1.98 }), false);
  assert.equal(matchesPrice({ gpuHourlyMilli: 0 }, { ...c, minGpuPriceYuan: 0 }), true);
  assert.equal(matchesPrice({ gpuHourlyMilli: 9000 }, { ...c, maxGpuPriceYuan: 0 }), true);
  assert.deepEqual(priceRange({ exactGpuPriceYuan: 1.98 }), { min: 1.98, max: 1.98 });
});

test('原价不同的候选按实际报价筛选，超出区间继续检查下一台', async () => {
  const t = newTask('priced'); Object.assign(t.config, { minGpuPriceYuan: 1.8, maxGpuPriceYuan: 1.98 });
  const f = fixture([t], {
    machines: async () => [machine({ machine_id: 'a' }), machine({ machine_id: 'b', machine_sku_info: [{ type: 'payg', current_price: 2200 }] })],
    quote: async (t, m) => ({ gpuHourlyMilli: m.machine_id === 'a' ? 4200 : 3960, diskDailyMilli: 2500 })
  });
  await f.engine.tick();
  assert.equal(f.calls.find(c => c[0] === 'create')[2].machine_id, 'b');
  assert.equal(f.calls.filter(c => c[0] === 'quote').length, 2);
  assert.deepEqual(f.read().tasks[0].quote, { gpuHourlyMilli: 3960, diskDailyMilli: 2500 });
});

test('报价超出区间或预览失败时不创建，报价期间取消也不下单', async () => {
  for (const mode of ['expensive', 'error', 'cancel']) {
    const t = newTask('priced'); t.config.maxGpuPriceYuan = 1.98;
    const f = fixture([t], { quote: async () => {
      if (mode === 'error') throw new ApiError('报价失败', 'NetworkError', true);
      if (mode === 'cancel') await f.update(s => { s.tasks[0].status = 'cancelled'; });
      return { gpuHourlyMilli: mode === 'expensive' ? 4200 : 3960, diskDailyMilli: 2500 };
    } });
    await f.engine.tick();
    assert.equal(f.calls.filter(c => c[0] === 'create').length, 0);
    assert.equal(f.read().tasks[0].intent, undefined);
  }
});

test('所有文案同时具备非空中英文版本且占位符一致', () => {
  const placeholders = s => [...String(s).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();
  const keys = Object.keys(I18N);
  assert.ok(keys.length > 50);
  for (const key of keys) {
    const entry = I18N[key];
    assert.equal(typeof entry.zh, 'string', `${key}.zh 缺失`);
    assert.equal(typeof entry.en, 'string', `${key}.en 缺失`);
    assert.ok(entry.zh.trim().length > 0, `${key}.zh 为空`);
    assert.ok(entry.en.trim().length > 0, `${key}.en 为空`);
    assert.deepEqual(placeholders(entry.en), placeholders(entry.zh), `${key} 占位符不一致`);
  }
});

test('语言检测与手动覆盖遵循浏览器语言和设置优先级', () => {
  assert.equal(detectBrowserLang({ languages: ['zh-CN', 'en-US'], language: 'en-US' }), 'zh');
  assert.equal(detectBrowserLang({ languages: ['zh-TW'] }), 'zh');
  assert.equal(detectBrowserLang({ languages: ['en-US'] }), 'en');
  assert.equal(detectBrowserLang({ language: 'ja-JP' }), 'en');
  assert.equal(detectBrowserLang({}), 'zh');
  assert.equal(resolveLang('auto', { language: 'en-US' }), 'en');
  assert.equal(resolveLang('auto', { language: 'zh-CN' }), 'zh');
  assert.equal(resolveLang('zh', { language: 'en-US' }), 'zh');
  assert.equal(resolveLang('en', { language: 'zh-CN' }), 'en');
  assert.equal(resolveLang(undefined, { language: 'en-GB' }), 'en');
  try {
    setLang('en');
    assert.equal(instanceDisplay({ status: 'running', start_mode: 'non_gpu' }).mode, 'No-GPU mode');
    assert.equal(tr('appName'), 'AutoDL Helper');
    assert.throws(() => validateNew({ ...config(), gpuCount: 0 }), /positive integer/);
  } finally {
    setLang('zh');
  }
  assert.equal(instanceDisplay({ status: 'running', start_mode: 'non_gpu' }).mode, '无卡模式');
});

test('调试模式下抢新实例只读查库存与报价，跳过真实下单并模拟成功', async () => {
  const f = fixture([newTask('dry')]);
  await f.update(s => { s.settings.debugMode = true; });
  await f.engine.tick();
  const names = f.calls.map(c => c[0]);
  assert.ok(names.includes('instances') && names.includes('machines') && names.includes('quote'));
  assert.equal(names.includes('create'), false);
  const saved = f.read().tasks[0];
  assert.equal(saved.status, 'success');
  assert.equal(saved.simulated, true);
  assert.equal(saved.intent, null);
  assert.equal(saved.instanceUuid, 'DEBUG-DRY-RUN');
  assert.deepEqual(saved.quote, { gpuHourlyMilli: 3960, diskDailyMilli: 2500 });
  assert.equal(f.read().events[0].simulated, true);
  assert.match(f.read().logs[0].text, /调试模拟/);
});

test('调试模式下无符合条件库存或超价时保持监控，不误报模拟成功', async () => {
  const f = fixture([newTask('wait')], { machines: async () => [] });
  await f.update(s => { s.settings.debugMode = true; });
  await f.engine.tick();
  assert.equal(f.read().tasks[0].status, 'active');
  assert.equal(f.read().events.length, 0);

  const t = newTask('expensive'); t.config.maxGpuPriceYuan = 1.5;
  const f2 = fixture([t], { quote: async () => ({ gpuHourlyMilli: 4000, diskDailyMilli: 0 }) });
  await f2.update(s => { s.settings.debugMode = true; });
  await f2.engine.tick();
  assert.equal(f2.calls.some(c => c[0] === 'create'), false);
  assert.equal(f2.read().tasks[0].status, 'active');
});

test('调试模式下克隆、开机、无卡转 GPU、重试均跳过变更请求并模拟成功', async () => {
  const fClone = fixture([cloneTask()], { instances: async () => [{ ...sourceRow(), status: 'running', start_mode: 'gpu' }],
    machines: async () => [machine({ machine_id: 'target', max_instance_disk_size: 100 * GB })] });
  await fClone.update(s => { s.settings.debugMode = true; });
  await fClone.engine.tick();
  assert.equal(fClone.calls.some(c => ['powerOff', 'clone'].includes(c[0])), false);
  assert.equal(fClone.calls.some(c => c[0] === 'snapshot'), true);
  assert.equal(fClone.calls.some(c => c[0] === 'quote'), true);
  assert.equal(fClone.read().tasks.length, 0);
  assert.equal(fClone.read().events[0].simulated, true);

  for (const row of [
    { uuid: 'a', status: 'shutdown' },
    { uuid: 'a', status: 'running', start_mode: 'non_gpu' }
  ]) {
    const f = fixture([existing('a')], { instances: async () => [row] });
    await f.update(s => { s.settings.debugMode = true; });
    await f.engine.tick();
    assert.equal(f.calls.some(c => ['powerOn', 'powerOff'].includes(c[0])), false);
    assert.equal(f.read().tasks.length, 0);
    assert.equal(f.read().events[0].simulated, true);
  }

  const tc = cloneTask(); tc.instanceUuid = 'c1';
  const fRetry = fixture([tc], { instances: async () => [{ uuid: 'c1', status: 'created_clone_failed' }] });
  await fRetry.update(s => { s.settings.debugMode = true; });
  await fRetry.engine.tick();
  assert.equal(fRetry.calls.some(c => c[0] === 'retryClone'), false);
  assert.equal(fRetry.read().tasks.length, 0);
  assert.equal(fRetry.read().events[0].simulated, true);

  const ti = newTask('n1'); ti.instanceUuid = 'n1';
  const fInit = fixture([ti], { instances: async () => [{ uuid: 'n1', status: 'create_failed' }] });
  await fInit.update(s => { s.settings.debugMode = true; });
  await fInit.engine.tick();
  assert.equal(fInit.calls.some(c => c[0] === 'init'), false);
  assert.equal(fInit.read().tasks[0].simulated, true);
});

test('调试模式下开启模拟库存可跳过无货与报价等待直接模拟成功，非调试模式下无效', async () => {
  const fNew = fixture([newTask('mock-new')], { machines: async () => [], quote: async () => { throw new Error('不应报价'); } });
  await fNew.update(s => { s.settings.debugMode = true; s.settings.debugMockStock = true; });
  await fNew.engine.tick();
  assert.equal(fNew.calls.some(c => ['machines', 'quote', 'create'].includes(c[0])), false);
  assert.equal(fNew.read().tasks[0].status, 'success');
  assert.equal(fNew.read().tasks[0].simulated, true);
  assert.equal(fNew.read().tasks[0].instanceUuid, 'DEBUG-DRY-RUN');
  assert.match(fNew.read().logs[0].text, /模拟有库存/);

  const fClone = fixture([cloneTask()], { instances: async () => [{ ...sourceRow(), status: 'running', start_mode: 'gpu' }], machines: async () => [] });
  await fClone.update(s => { s.settings.debugMode = true; s.settings.debugMockStock = true; });
  await fClone.engine.tick();
  assert.equal(fClone.calls.some(c => ['powerOff', 'machines', 'quote', 'clone'].includes(c[0])), false);
  assert.equal(fClone.read().tasks.length, 0);
  assert.equal(fClone.read().events[0].simulated, true);

  const fSafe = fixture([newTask('no-bypass')], { machines: async () => [] });
  await fSafe.update(s => { s.settings.debugMode = false; s.settings.debugMockStock = true; });
  await fSafe.engine.tick();
  assert.equal(fSafe.calls.some(c => c[0] === 'machines'), true);
  assert.equal(fSafe.read().tasks[0].status, 'active');
  assert.equal(fSafe.read().events.length, 0);
});

test('配置导出与导入支持 JSON 往返、校验非法值并保护待核对任务', () => {
  const src = { ...fresh(), settings: { intervalSeconds: 15, sound: true, desktop: false, language: 'en', theme: 'dark', debugMode: true, debugMockStock: true },
    tasks: [existing('e1'), newTask('n1')] };
  assert.equal(normalizeSettings({ theme: 'light' }).theme, 'light');
  assert.equal(normalizeSettings({ theme: 'dark' }).theme, 'dark');
  assert.equal(normalizeSettings({ theme: 'invalid' }).theme, 'auto');
  const exported = buildExportData(src, '2026-12-25T00:00:00.000Z');
  assert.equal(exported.format, 'autodl-helper-config');
  assert.equal(exported.version, 1);
  assert.equal(exported.tasks.length, 2);
  assert.equal(JSON.stringify(exported).includes('token'), false);

  const dst = fresh();
  dst.tasks.push({ ...newTask('n1'), intent: { at: 123, machineId: 'm-keep' } });
  const res = applyImportedConfig(dst, exported, 999);
  assert.deepEqual(res, { added: 1, updated: 0, kept: 1 });
  assert.deepEqual(dst.settings, exported.settings);
  assert.equal(dst.tasks.find(t => t.id === 'n1').intent.machineId, 'm-keep');
  assert.equal(dst.tasks.some(t => t.id === 'e1'), true);
  assert.equal(dst.logs.length, 1);

  assert.throws(() => applyImportedConfig(fresh(), null));
  assert.throws(() => applyImportedConfig(fresh(), { format: 'wrong', settings: {} }));
  assert.throws(() => applyImportedConfig(fresh(), { settings: { intervalSeconds: 2 } }));
  assert.throws(() => applyImportedConfig(fresh(), { tasks: [{ id: 'bad', kind: 'new', name: 'x', account: 'a', status: 'active', config: {} }] }));
});

test('重置配置恢复默认设置并清空数据，同时保留待核对任务避免重复下单', () => {
  const s = {
    version: 1,
    nextCycleAt: 123456,
    settings: { intervalSeconds: 30, sound: true, desktop: false, language: 'en', debugMode: true, debugMockStock: true },
    tasks: [existing('e1'), { ...newTask('n-pending'), intent: { at: 100, machineId: 'm1' } }],
    events: [{ id: 'ev1', text: 'x' }],
    logs: [{ at: 1, text: 'log' }]
  };
  const res = resetConfigState(s);
  assert.deepEqual(res, { kept: 1 });
  assert.deepEqual(s.settings, DEFAULT_SETTINGS);
  assert.equal(s.nextCycleAt, 0);
  assert.deepEqual(s.events, []);
  assert.deepEqual(s.logs, []);
  assert.equal(s.tasks.length, 1);
  assert.equal(s.tasks[0].id, 'n-pending');

  const clean = {
    version: 1,
    nextCycleAt: 99,
    settings: { ...DEFAULT_SETTINGS, sound: true, language: 'zh', debugMode: true },
    tasks: [existing('e2')],
    events: [{ id: 'ev2' }],
    logs: [{ at: 2, text: 'log' }]
  };
  assert.deepEqual(resetConfigState(clean), { kept: 0 });
  assert.deepEqual(clean.settings, DEFAULT_SETTINGS);
  assert.deepEqual(clean.tasks, []);
});

test('任务默认待启动，支持暂停、重新启动、自动命名、备份还原及待核对保护', async () => {
  assert.equal(autoTaskName(['vGPU-32GB'], 1, [{ name: '西北B区' }]), 'vGPU-32GB · 西北B区');
  assert.equal(autoTaskName(['RTX 4090', 'RTX 4090D'], 2, [{ name: '北京B区' }, { name: '西北B区' }]), 'RTX 4090×2+1 · 北京B区+1');
  assert.equal(autoTaskName([], 1, []), '');

  const s = fresh();
  s.tasks.push({ ...newTask('n1'), marker: 'ADLH-1', status: 'idle', message: 'ready' });
  const rStart = startTask(s, 'n1', () => 'ADLH-2', 100);
  assert.deepEqual(rStart, { restarting: false, name: 'n1', targetRuns: 1 });
  assert.equal(s.tasks[0].status, 'active');

  const rPause = pauseTask(s, 'n1', 200);
  assert.deepEqual(rPause, { hadIntent: false, name: 'n1' });
  assert.equal(s.tasks[0].status, 'idle');
  assert.equal(s.tasks[0].pausedAt, 200);

  // 备份与导入保留 idle / pausedAt / runCount 状态
  s.tasks[0].runCount = 2;
  const exported = buildExportData(s, '2026-12-25T00:00:00.000Z');
  const dst = fresh();
  applyImportedConfig(dst, exported, 300);
  assert.equal(dst.tasks[0].status, 'idle');
  assert.equal(dst.tasks[0].pausedAt, 200);
  assert.equal(dst.tasks[0].runCount, 2);

  // 已完成的新实例任务再次启动会生成新 marker 并清理上次实例信息
  dst.tasks[0].status = 'success';
  dst.tasks[0].instanceUuid = 'inst-old';
  dst.tasks[0].simulated = true;
  dst.tasks[0].quote = { gpuHourlyMilli: 1000, diskDailyMilli: 100 };
  const rRestart = startTask(dst, 'n1', () => 'ADLH-NEW', 400);
  assert.equal(rRestart.restarting, true);
  assert.equal(dst.tasks[0].status, 'active');
  assert.equal(dst.tasks[0].marker, 'ADLH-NEW');
  assert.equal(dst.tasks[0].instanceUuid, undefined);
  assert.equal(dst.tasks[0].quote, undefined);
  assert.equal(dst.tasks[0].simulated, false);
  assert.equal(dst.tasks[0].runCount, 3);

  // 暂停中的在途创建任务仍受只读核对保护，禁止删除或重新启动
  const f = fixture([{ ...newTask('n-intent'), status: 'active', marker: 'ADLH-X', intent: { at: 10, machineId: 'm1' } }], {
    instances: async () => [],
    create: async () => { throw new Error('must not create'); }
  });
  await f.update(st => pauseTask(st, 'n-intent', 50));
  assert.equal(f.read().tasks[0].status, 'idle');
  assert.equal(canRemoveTask(f.read().tasks[0]), false);
  await assert.rejects(() => f.update(st => startTask(st, 'n-intent')));
  await f.engine.tick();
  assert.equal(f.calls.some(c => c[0] === 'create'), false);
  assert.equal(f.read().tasks[0].status, 'idle');
});

test('支持指定运行次数连续执行并在完成后停止，暂停恢复保留剩余次数', async () => {
  const f = fixture([{ ...newTask('batch'), status: 'idle', marker: 'ADLH-B0' }], {
    instances: async () => [],
    machines: async () => []
  });
  await f.update(s => { s.settings.debugMode = true; s.settings.debugMockStock = true; });
  assert.equal(startTask(fresh(), 'none', undefined, 0, 0), null);
  await assert.rejects(() => f.update(s => startTask(s, 'batch', undefined, 100, 0)));
  await f.update(s => startTask(s, 'batch', undefined, 100, 2));
  assert.equal(f.read().tasks[0].targetRuns, 2);
  assert.equal(f.read().tasks[0].completedRuns, 0);

  await f.engine.tick();
  const after1 = f.read().tasks[0];
  assert.equal(after1.status, 'active');
  assert.equal(after1.completedRuns, 1);
  assert.equal(after1.targetRuns, 2);
  assert.notEqual(after1.marker, 'ADLH-B0');

  // 中途暂停再默认运行，应保留 1/2 进度并继续第 2 次
  await f.update(s => pauseTask(s, 'batch', 200));
  await f.update(s => startTask(s, 'batch', undefined, 250));
  assert.equal(f.read().tasks[0].targetRuns, 2);
  assert.equal(f.read().tasks[0].completedRuns, 1);

  await f.engine.tick();
  const after2 = f.read().tasks[0];
  assert.equal(after2.status, 'success');
  assert.equal(after2.completedRuns, 2);
  assert.equal(after2.targetRuns, 2);
});

test('诊断日志支持脱敏、容量上限、主机内存与筛选诊断及导出诊断包', async () => {
  const dirty = {
    token: 'abc',
    Authorization: 'Bearer xyz',
    nested: { cookie: 'sid=1', jwt: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signature123', ok: 'keep' },
    long: 'x'.repeat(500)
  };
  const clean = sanitizeLogMeta(dirty);
  assert.equal(clean.token, '[redacted]');
  assert.equal(clean.Authorization, '[redacted]');
  assert.equal(clean.nested.cookie, '[redacted]');
  assert.equal(clean.nested.jwt, '[redacted]');
  assert.equal(clean.nested.ok, 'keep');
  assert.ok(clean.long.length <= 401);
  assert.equal(maskAccount('1234567890abcdef:sub1'), '1234…cdef:sub1');

  const s = fresh();
  for (let i = 0; i < LOG_MAX_ENTRIES + 25; i++) {
    appendLog(s, 1000 + i, `entry-${i}`, 'neutral', 'engine', { i, secret: 'nope' });
  }
  assert.equal(s.logs.length, LOG_MAX_ENTRIES);
  assert.equal(s.logs[0].text, `entry-${LOG_MAX_ENTRIES + 24}`);
  assert.equal(s.logs[0].scope, 'engine');
  assert.equal(s.logs[0].meta.secret, '[redacted]');

  const c = { ...config(), minMemoryGb: 64 };
  const diag = diagnoseMachines([
    machine({ machine_id: 'ok1', mem_per_gpu: 48 * GB }),
    machine({ machine_id: 'low-ram', mem_per_gpu: 16 * GB }),
    machine({ machine_id: 'old-drv', mem_per_gpu: 48 * GB, driver_version: '535.10' })
  ], c);
  assert.equal(diag.total, 3);
  assert.equal(diag.matched, 1);
  assert.deepEqual(diag.memStats, { minGb: 32, maxGb: 96, requiredGb: 64 });
  assert.equal(diag.skipped.memory, 1);
  assert.equal(diag.skipped.driver, 1);
  assert.equal(diag.sampleRejected.length, 2);

  const traces = [];
  const api = new Api(() => ({ token: 'my-secret-token', account: '1234567890abcdef:', appVersion: '1.0' }), async () => ({
    ok: true, status: 200,
    json: async () => ({ code: 'Success', data: { list: [{ uuid: 'u1' }], page_size: 90, result_total: 1 } })
  }), entry => traces.push(entry));
  await api.instances('1234567890abcdef:');
  assert.equal(traces.length, 1);
  assert.equal(traces[0].scope, 'api');
  assert.equal(traces[0].meta.count, 1);
  assert.equal(JSON.stringify(traces).includes('my-secret-token'), false);

  s.tasks.push({ ...newTask('exp1'), account: '1234567890abcdef:' });
  const exported = buildLogExportData(s, { urlPath: '/market/list', jsHeap: { usedMB: 12.3, totalMB: 20, limitMB: 1024, ratio: 1.2 } }, '2026-12-25T15:00:00.000Z');
  assert.equal(exported.format, 'autodl-helper-logs');
  assert.equal(exported.env.jsHeap.usedMB, 12.3);
  assert.equal(exported.tasks[0].account, '1234…cdef');
  assert.equal(exported.logs.length, LOG_MAX_ENTRIES);
  assert.equal(exported.logs[0].time, new Date(1000 + LOG_MAX_ENTRIES + 24).toISOString());
});

test('个人信息格式化保留全部固定字段，空项留空且调用 GET 接口读取三类数据', async () => {
  const empty = formatProfileData(null, null, null);
  assert.equal(empty.walletCards.length, 4);
  assert.equal(empty.basicFields.length, 10);
  assert.equal(empty.memberFields.length, 11);
  assert.equal(empty.walletFields.length, 7);
  assert.ok(empty.walletCards.every(c => c.value === ''));
  assert.ok(empty.basicFields.every(f => f.value === ''));
  assert.ok(empty.memberFields.every(f => f.value === ''));
  assert.ok(empty.walletFields.every(f => f.value === ''));

  const full = formatProfileData(
    { id: 123456, username: 'alice', nickname: '', uuid: 'u-1', status: 'normal', phone_area: '+86', phone: '138****0000', email: '', open_id_bind_at: '2025-01-01T00:00:00+08:00', max_instance_num: 30, sub_user_num: 10, private_image_num: 20 },
    { member_level: 'member_user', growth_value: 61, level_acq_mode: 'vip_student', member_deadline: null, real_name: 1, student: 1, enterprise: 0, student_deadline: '2027-12-23T03:13:14+08:00', education_email: 'a@edu.cn' },
    { assets: 30330, blocked_asset: 1200, voucher_balance: 5000, available_coupon_num: 2, accumulate: 80670, total_recharge_asset: 111000, remittance_code: 'ADL001' }
  );
  assert.equal(full.walletCards[0].value, '¥30.33');
  assert.equal(full.walletCards[1].value, '¥1.20');
  assert.equal(full.walletCards[2].value, '¥5.00');
  assert.equal(full.basicFields.find(f => f.key === 'nickname').value, '');
  assert.equal(full.basicFields.find(f => f.key === 'email').value, '');
  assert.equal(full.memberFields.find(f => f.key === 'memberLevel').value, '炼丹会员');
  assert.equal(full.memberFields.find(f => f.key === 'memberDeadline').value, '');
  assert.equal(full.memberFields.find(f => f.key === 'student').value, '已认证');
  assert.equal(full.memberFields.find(f => f.key === 'enterprise').value, '未认证');
  assert.equal(full.walletFields.find(f => f.key === 'remittance').value, 'ADL001');

  const seen = [];
  const api = new Api(() => ({ token: 'tok', account: 'acc', appVersion: '1.0' }), async (path, req) => {
    seen.push([req.method, path]);
    return { ok: true, status: 200, json: async () => ({ code: 'Success', data: {} }) };
  });
  await api.userDetail('acc');
  await api.memberDetail('acc');
  await api.wallet('acc');
  assert.deepEqual(seen, [
    ['GET', '/api/v1/user/detail'],
    ['GET', '/api/v1/user/member/detail'],
    ['GET', '/api/v1/wallet']
  ]);
});

test('官方基础镜像级联树逐级筛选并生成叶子镜像信息', () => {
  const tree = [
    {
      label_name: 'PyTorch',
      children: [
        {
          label_name: '2.8.0',
          children: [
            {
              label_name: '3.12(ubuntu22.04)',
              children: [
                { label_name: { uuid: 'img-128', v: '12.8', chip_corp: 'nvidia', cpu_arch: 'x86' } },
                { label_name: { uuid: 'img-124', v: '12.4', chip_corp: 'nvidia', cpu_arch: 'x86' } }
              ]
            }
          ]
        },
        { label_name: '2.5.1', children: [] }
      ]
    },
    { label_name: 'TensorFlow', children: [] }
  ];
  const s0 = imageCascadeLevels(tree, []);
  assert.equal(s0.levels.length, 1);
  assert.equal(s0.leaf, null);
  assert.deepEqual(s0.levels[0].options.map(o => o.label), ['PyTorch', 'TensorFlow']);

  const s2 = imageCascadeLevels(tree, ['PyTorch', '2.8.0']);
  assert.equal(s2.levels.length, 3);
  assert.equal(s2.leaf, null);

  const s4 = imageCascadeLevels(tree, ['PyTorch', '2.8.0', '3.12(ubuntu22.04)', '12.8']);
  assert.equal(s4.levels.length, 4);
  assert.equal(s4.leaf.uuid, 'img-128');
  assert.equal(s4.leaf.name, 'PyTorch / 2.8.0 / 3.12(ubuntu22.04) / 12.8');
  assert.equal(s4.leaf.cuda, '12.8');
});

test('构建产物保留通道标识与版本元数据', () => {
  assert.ok(['stable', 'alpha'].includes(CHANNEL));
  assert.ok(String(SCRIPT_VERSION).length > 0);
});

test('version.json 清单检测区分正式/测试通道并返回待更新记录', () => {
  const stableManifest = {
    schemaVersion: 1,
    channel: 'stable',
    latest: {
      version: '1.2.0',
      date: '2026-12-26',
      sha: 'def5678',
      downloadUrl: 'https://github.com/realcwj/AutoDL-Helper/releases/download/latest/autodl-helper.user.js',
      releaseUrl: 'https://github.com/realcwj/AutoDL-Helper/releases/tag/1.2.0',
      changes: [{ sha: 'def5678', message: 'Add feature B', url: 'https://github.com/realcwj/AutoDL-Helper/commit/def5678' }]
    },
    versions: [
      { version: '1.2.0', date: '2026-12-26', sha: 'def5678', changes: [{ sha: 'def5678', message: 'Add feature B' }] },
      { version: '1.1.0', date: '2026-12-25', sha: 'aaa1111', changes: [{ sha: 'aaa1111', message: 'Fix issue A' }] },
      { version: '1.0.0', date: '2026-12-24', sha: 'f79fbb0', changes: [{ sha: 'f79fbb0', message: 'Initial release' }] }
    ]
  };
  const sUp = parseVersionManifest(stableManifest, { channel: 'stable', version: '1.2.0' });
  assert.equal(sUp.status, 'up-to-date');
  assert.equal(sUp.hasUpdate, false);
  assert.equal(sUp.pendingVersions.length, 0);
  assert.deepEqual(sUp.currentVersions.map(v => v.version), ['1.2.0']);
  assert.equal(sUp.versions.length, 3);

  const sNew = parseVersionManifest(stableManifest, { channel: 'stable', version: '1.0.0' });
  assert.equal(sNew.status, 'available');
  assert.equal(sNew.hasUpdate, true);
  assert.equal(sNew.remoteVersion, '1.2.0');
  assert.deepEqual(sNew.pendingVersions.map(v => v.version), ['1.2.0', '1.1.0']);
  assert.equal(sNew.pendingVersions[0].changes[0].message, 'Add feature B');

  const alphaManifest = {
    schemaVersion: 1,
    channel: 'alpha',
    latest: {
      version: '1.2.1-alpha.4',
      date: '2026-12-26',
      sha: 'abc1234',
      downloadUrl: 'https://github.com/realcwj/AutoDL-Helper/releases/download/alpha/autodl-helper.user.js',
      releaseUrl: 'https://github.com/realcwj/AutoDL-Helper/releases/tag/alpha',
      changes: [{ sha: 'abc1234', message: 'Polish UI' }]
    },
    versions: [
      { version: '1.2.1-alpha.4', date: '2026-12-26', sha: 'abc1234', changes: [{ sha: 'abc1234', message: 'Polish UI' }] },
      { version: '1.2.1-alpha.3', date: '2026-12-25', sha: 'bbb2222', changes: [{ sha: 'bbb2222', message: 'Refactor' }] },
      { version: '1.2.1-alpha.2', date: '2026-12-25', sha: 'ccc3333', baseline: true, changes: [{ sha: 'ccc3333', message: 'No unreleased changes' }] },
      { version: '1.1.1-alpha.9', date: '2026-12-24', sha: 'ddd4444', changes: [{ sha: 'ddd4444', message: 'Old cycle' }] }
    ]
  };
  const aSame = parseVersionManifest(alphaManifest, { channel: 'alpha', version: '1.2.0', scriptVersion: '1.2.1-alpha.4', buildSha: 'abc1234' });
  assert.equal(aSame.status, 'up-to-date');
  assert.equal(aSame.hasUpdate, false);
  assert.equal(aSame.remoteVersion, '1.2.1-alpha.4');
  assert.deepEqual(aSame.currentVersions.map(v => v.version), ['1.2.1-alpha.4', '1.2.1-alpha.3']);

  const aNew = parseVersionManifest(alphaManifest, { channel: 'alpha', version: '1.2.0', scriptVersion: '1.2.1-alpha.2', buildSha: '1112223' });
  assert.equal(aNew.status, 'available');
  assert.equal(aNew.hasUpdate, true);
  assert.equal(aNew.remoteVersion, '1.2.1-alpha.4');
  assert.deepEqual(aNew.pendingVersions.map(v => v.version), ['1.2.1-alpha.4', '1.2.1-alpha.3']);

  const aLocalAhead = parseVersionManifest(alphaManifest, { channel: 'alpha', version: '1.2.0', scriptVersion: '1.2.1-alpha.6', buildSha: '9998887' });
  assert.equal(aLocalAhead.status, 'up-to-date');
  assert.equal(aLocalAhead.hasUpdate, false);
  assert.equal(aLocalAhead.remoteVersion, '1.2.1-alpha.6');

  assert.equal(parseVersionManifest(alphaManifest, { channel: 'stable', version: '1.2.0' }).status, 'error');
  assert.equal(parseVersionManifest(null, { channel: 'stable', version: '1.0.0' }).status, 'error');
});

test('data/gpu-ranking.json 精简为 5 类核心字段且不含静态报价或库存', () => {
  const raw = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/gpu-ranking.json'), 'utf8'));
  const manifest = normalizeRankingManifest(raw);
  assert.ok(manifest);
  assert.equal(manifest.items.length, 32);
  assert.deepEqual(Object.keys(raw).sort(), ['items', 'updatedAt']);
  const ranks = manifest.items.map(i => i.rank);
  assert.deepEqual(ranks, Array.from({ length: 32 }, (_, idx) => idx + 1));
  const allowedKeys = new Set(['rank', 'tier', 'name', 'aliases', 'realIdentity', 'realIdentityEn', 'info', 'infoEn', 'metrics']);
  const allowedMetricKeys = new Set(['arch', 'archEn', 'vramGb', 'fp16', 'fp16Label', 'fp16LabelEn', 'fp32', 'fp32Label', 'fp32LabelEn']);
  const cjkRe = /[\u4e00-\u9fff]/;
  for (const item of raw.items) {
    for (const k of Object.keys(item)) assert.equal(allowedKeys.has(k), true, `unexpected field: ${k}`);
    for (const mk of Object.keys(item.metrics || {})) assert.equal(allowedMetricKeys.has(mk), true, `unexpected metric: ${mk}`);
    assert.ok(item.realIdentity && item.realIdentityEn && item.tier && item.info && item.infoEn && item.metrics);
    assert.equal(cjkRe.test(item.realIdentityEn), false, `CJK in realIdentityEn: ${item.name}`);
    assert.equal(cjkRe.test(item.infoEn), false, `CJK in infoEn: ${item.name}`);
    const m = item.metrics;
    assert.equal(cjkRe.test(m.archEn || m.arch || ''), false, `CJK in English arch: ${item.name}`);
    assert.equal(cjkRe.test(m.fp16LabelEn || m.fp16Label || ''), false, `CJK in English fp16Label: ${item.name}`);
    assert.equal(cjkRe.test(m.fp32LabelEn || m.fp32Label || ''), false, `CJK in English fp32Label: ${item.name}`);
  }
  assert.equal(manifest.resolve('RTX 5090D').name, 'RTX 5090 D');
  assert.equal(manifest.resolve('RTX 2080Ti x2').name, 'RTX 2080 Ti x2');
  assert.equal(manifest.resolve('RTX 4090').name, 'RTX 4090');
  assert.equal(manifest.resolve('RTX 4090D').name, 'RTX 4090D');
  assert.equal(manifest.resolve('RTX 3080').name, 'RTX 3080');
  assert.equal(manifest.resolve('RTX 3080x2').name, 'RTX 3080x2');
  assert.equal(normalizeGpuLookupKey('RTX 5090 D'), normalizeGpuLookupKey('RTX 5090D'));
  assert.equal(defaultPriceModeFromProfile(false, { member_level: 'member_user' }), 'normal');
  assert.equal(defaultPriceModeFromProfile(true, null), 'normal');
  assert.equal(defaultPriceModeFromProfile(true, { member_level: 'normal_user' }), 'normal');
  assert.equal(defaultPriceModeFromProfile(true, { member_level: 'member_user' }), 'member');
  assert.equal(defaultPriceModeFromProfile(true, { member_level: 'vip_user' }), 'member');
});

test('性能排行聚合仅计算按量小时价、严格过滤可租空闲卡并保留未收录机型', () => {
  const manifest = normalizeRankingManifest(JSON.parse(fs.readFileSync(path.join(__dirname, '../data/gpu-ranking.json'), 'utf8')));
  const regions = [
    { region_sign: 'west-B', region_name: '西北B区', visible: 'all', used_for: 'all' },
    { region_sign: 'bj-B1', region_name: '北京B区', visible: 'all', used_for: 'all' }
  ];
  const makeHost = overrides => ({
    gpu_name: 'RTX 4090',
    region_name: '西北B区',
    region_sign: 'west-B',
    gpu_number: 8,
    gpu_idle_num: 2,
    gpu_memory: 24 * GB,
    cpu_per_gpu: 16,
    mem_per_gpu: 120 * GB,
    disk_type: 'SSD',
    highest_cuda_version: '13.2',
    driver_version: '595.71.05',
    chip_corp: 'nvidia',
    cpu_arch: 'x86',
    on_line: 2,
    health_status: 0,
    heart_status: 0,
    max_instance_num: 100,
    binding_instance_num: 80,
    payg: true,
    payg_price: 1980,
    floating_point_hash_rate: '单精 82.58 TFLOPS / 半精 165.2 Tensor TFLOPS',
    machine_tag_info: ['极致性价比'],
    machine_sku_info: [
      { type: 'daily', current_price: 45000, level_config: [{ level_name: 'member_user', discounted_price: 42750 }] },
      { type: 'monthly', current_price: 1052000 },
      { type: 'payg', current_price: 1980, level_config: [
        { level_name: 'normal_user', discounted_price: 1980 },
        { level_name: 'member_user', discounted_price: 1881 }
      ] }
    ],
    ...overrides
  });
  // 包日/包月不参与解析
  const p = extractPaygPricing(makeHost());
  assert.deepEqual(p, { normalMilli: 1980, memberMilli: 1881 });
  assert.equal(extractPaygPricing(makeHost({ payg: false })), null);
  // 严格可租空闲卡判定
  assert.equal(bookableIdleCount(makeHost({ on_line: 2, gpu_idle_num: 3 })), 3);
  assert.equal(bookableIdleCount(makeHost({ on_line: 3, gpu_idle_num: 3 })), 0);
  assert.equal(bookableIdleCount(makeHost({ binding_instance_num: 100, max_instance_num: 100, gpu_idle_num: 2 })), 0);
  assert.equal(bookableIdleCount(makeHost({ health_status: 1, gpu_idle_num: 2 })), 0);
  assert.equal(bookableIdleCount(makeHost({ heart_status: 1, gpu_idle_num: 2 })), 0);

  const machines = [
    makeHost({ gpu_idle_num: 0 }),
    makeHost({ gpu_idle_num: 4, payg_price: 2080, machine_tag_info: [], machine_sku_info: [{ type: 'payg', current_price: 2080, level_config: [{ level_name: 'normal_user', discounted_price: 2080 }, { level_name: 'member_user', discounted_price: 1976 }] }] }),
    makeHost({ on_line: 3, gpu_idle_num: 5 }),
    makeHost({ region_name: '北京B区', region_sign: 'bj-B1', gpu_idle_num: 1, payg_price: 2290, machine_tag_info: [], machine_sku_info: [{ type: 'payg', current_price: 2290, level_config: [{ level_name: 'normal_user', discounted_price: 2290 }, { level_name: 'member_user', discounted_price: 2175 }] }] }),
    makeHost({ gpu_name: 'RTX 6090 Future', gpu_idle_num: 2, gpu_memory: 48 * GB, payg_price: 4990, machine_sku_info: [{ type: 'payg', current_price: 4990 }] })
  ];
  const agg = aggregateMarketRanking({ manifest, regions, machines, machineTags: [{ tag_name: '通用型' }] });
  const r4090 = agg.items.find(it => it.name === 'RTX 4090');
  assert.ok(r4090);
  assert.equal(r4090.listed, true);
  assert.equal(r4090.idleGpus, 5);
  assert.equal(r4090.totalGpus, 32);
  assert.equal(r4090.regions[0].regionName, '西北B区');
  assert.equal(r4090.regions[0].tiers.length, 2);
  assert.deepEqual(r4090.regions[0].tiers.map(t => t.hourlyYuan), [1.98, 2.08]);
  assert.deepEqual(r4090.regions[0].tiers.map(t => t.memberHourlyYuan), [1.881, 1.976]);
  assert.equal(r4090.regions[0].tiers[0].idleGpus, 0);
  assert.equal(r4090.regions[0].tiers[1].idleGpus, 4);
  const future = agg.items[0];
  assert.equal(future.name, 'RTX 6090 Future');
  assert.equal(future.unranked, true);
  assert.equal(agg.items.find(it => it.name === 'RTX 4090').unranked, false);
  assert.equal(agg.items.find(it => it.name === 'H800'), undefined);
  assert.ok(agg.availableTags.includes('通用型') && agg.availableTags.includes('极致性价比'));

  // 未加载市场库存时保留完整天梯数据
  const ladderOnly = aggregateMarketRanking({ manifest, hasMarket: false });
  assert.equal(ladderOnly.items.length, 32);
  assert.equal(ladderOnly.items[0].name, 'H800');

  assert.equal(filterRankingEntries(agg.items, { onlyInStock: true }).length, 2);
  assert.equal(filterRankingEntries(agg.items, { category: 'vram48' }).every(r => r.item.vramGb >= 48), true);
  assert.equal(filterRankingEntries(agg.items, { region: '北京B区', priceMode: 'member' })[0].minHourlyYuan, 2.175);
  assert.equal(filterRankingEntries(agg.items, { tag: '极致性价比' }).map(r => r.item.name).join(','), 'RTX 6090 Future,RTX 4090');
});

test('Api.marketMachines 按 page_size 500 并发翻页并保持页序', async () => {
  const seen = [];
  const api = new Api(() => ({ token: 'tok', account: 'acc', appVersion: '1.0' }), async (url, req) => {
    const body = JSON.parse(req.body);
    seen.push([url, body.page_index, body.page_size, body.gpu_idle_num, body.charge_type]);
    const page = body.page_index;
    const total = 1200;
    const count = page < 3 ? 500 : 200;
    const list = Array.from({ length: count }, (_, i) => ({ machine_id: `p${page}-${i}` }));
    return { ok: true, status: 200, json: async () => ({ code: 'Success', data: { list, page_size: 500, result_total: total } }) };
  });
  const rows = await api.marketMachines(['west-B'], 'acc', 500, 2);
  assert.equal(rows.length, 1200);
  assert.equal(rows[0].machine_id, 'p1-0');
  assert.equal(rows[500].machine_id, 'p2-0');
  assert.equal(rows[1000].machine_id, 'p3-0');
  assert.equal(seen[0][0], '/api/v1/user/machine/list');
  assert.equal(seen[0][2], 500);
  assert.equal(seen[0][3], 0);
  assert.equal(seen[0][4], 'payg');
});

test('extractSpecOptions 根据实时主机列表生成动态规格与价格可选项', () => {
  const rows = [
    { gpu_number: 8, cpu_per_gpu: 16, mem_per_gpu: 62 * GB, max_data_disk_expand_size: 500 * GB, driver_version: '550.54.15', payg: true, payg_price: 1980,
      machine_sku_info: [{ type: 'payg', current_price: 1980, level_config: [{ level_name: 'normal_user', discounted_price: 1980 }, { level_name: 'member_user', discounted_price: 1881 }] }] },
    { gpu_number: 4, cpu_per_gpu: 12, mem_per_gpu: 90 * GB, max_data_disk_expand_size: 1200 * GB, driver_version: '570.10', payg: true, payg_price: 2080,
      machine_sku_info: [{ type: 'payg', current_price: 2080, level_config: [{ level_name: 'normal_user', discounted_price: 2080 }, { level_name: 'member_user', discounted_price: 1976 }] }] }
  ];
  const s1 = extractSpecOptions(rows, { gpuCount: 1, priceMode: 'normal' });
  assert.deepEqual(s1.gpuCounts, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(s1.cpuPerGpu, [12, 16]);
  assert.deepEqual(s1.cpuTotals, [12, 16]);
  assert.deepEqual(s1.memTotalsGb, [62, 90]);
  assert.deepEqual(s1.priceMillis, [1980, 2080]);
  assert.equal(s1.maxExpandGb, 1200);
  assert.deepEqual(s1.drivers, ['570.10', '550.54.15']);

  const s2 = extractSpecOptions(rows, { gpuCount: 2, priceMode: 'member' });
  assert.deepEqual(s2.cpuTotals, [24, 32]);
  assert.deepEqual(s2.memTotalsGb, [124, 180]);
  assert.deepEqual(s2.priceMillis, [1881, 1976]);
});

test('审计回归：事件唯一 ID、明确拒绝清冷却、健康状态一致、标签下档位过滤、导入保护运行任务与日志版本', async () => {
  // 1. 多轮任务生成唯一 eventId，且已送达事件上限裁剪、删除任务按 taskId/id 清理
  let roundIdx = 0;
  const created = [];
  const f = fixture([newTask('multi')], {
    create: async task => {
      const uuid = `u-round-${++roundIdx}`;
      created.push({ uuid, name: task.marker, status: 'running', start_mode: 'gpu' });
      return uuid;
    },
    instances: async () => created
  });
  await f.update(s => { s.tasks[0].targetRuns = 2; s.tasks[0].completedRuns = 0; });
  await f.engine.tick(); // round 1 create
  await f.engine.tick(); // round 1 success
  f.advance(11000);
  await f.engine.tick(); // round 2 create
  await f.engine.tick(); // round 2 success
  const evs = f.read().events;
  assert.equal(evs.length, 2);
  assert.ok(evs[0].eventId && evs[1].eventId && evs[0].eventId !== evs[1].eventId);
  assert.equal(evs[0].taskId, 'multi');
  await f.update(s => {
    for (let i = 0; i < 60; i++) s.events.push({ eventId: `old-${i}`, id: 'other', taskId: 'other', desktop: true, sound: true });
    s.events.push({ eventId: 'undelivered-keep', id: 'other2', taskId: 'other2', desktop: false, sound: false });
  });
  await f.update(s => {
    const t = newTask('prune');
    f.engine.finishRound(t, s, { instanceUuid: 'u-p', simulated: false, message: 'ok', logText: 'ok', kind: 'ok' });
  });
  assert.equal(f.read().events.filter(e => e.desktop && e.sound).length, 50);
  assert.ok(f.read().events.some(e => e.eventId === 'undelivered-keep'));
  await f.update(s => { removeTask(s, 'multi'); });
  assert.equal(f.read().events.some(e => e.taskId === 'multi'), false);

  // 2. 明确拒绝的 ApiError（uncertain: false）清除 powerOff / retryClone / init 的 lastAction 冷却
  const rejectErr = new ApiError('denied', 'AuthorizeFailed', false);
  const fOff = fixture([existing('non-gpu')], {
    instances: async () => [{ uuid: 'non-gpu', status: 'running', start_mode: 'non_gpu' }],
    powerOff: async () => { throw rejectErr; }
  });
  await fOff.engine.tick();
  assert.equal(fOff.read().tasks[0].lastAction, null);

  const fCloneOff = fixture([cloneTask()], {
    instances: async () => [{ ...sourceRow(), status: 'running', start_mode: 'gpu' }],
    powerOff: async () => { throw rejectErr; }
  });
  await fCloneOff.engine.tick();
  assert.equal(fCloneOff.read().tasks[0].lastAction, null);

  const fRetry = fixture([{ ...cloneTask(), instanceUuid: 'c1' }], {
    instances: async () => [{ uuid: 'c1', status: 'created_clone_failed' }],
    retryClone: async () => { throw rejectErr; }
  });
  await fRetry.engine.tick();
  assert.equal(fRetry.read().tasks[0].lastAction, null);

  const fInit = fixture([{ ...newTask('init-fail'), instanceUuid: 'n1' }], {
    instances: async () => [{ uuid: 'n1', status: 'create_failed' }],
    init: async () => { throw rejectErr; }
  });
  await fInit.engine.tick();
  assert.equal(fInit.read().tasks[0].lastAction, null);

  // 3. matchesMachine 与 diagnoseMachines 一致排除 health_status/heart_status 异常主机，且缺省 minExpandGb 不跳过 expandGb
  const c = { ...config(), minExpandGb: undefined, expandGb: 200 };
  const badHealth = machine({ machine_id: 'bh', health_status: 1 });
  const badHeart = machine({ machine_id: 'bt', heart_status: 2 });
  const smallDisk = machine({ machine_id: 'sd', max_data_disk_expand_size: 100 * GB });
  const okHost = machine({ machine_id: 'ok', max_data_disk_expand_size: 300 * GB });
  assert.deepEqual(sortMachines([badHealth, badHeart, smallDisk, okHost], c).map(m => m.machine_id), ['ok']);
  const diag = diagnoseMachines([badHealth, badHeart, smallDisk, okHost], { ...config(), driver: undefined, image: undefined });
  assert.equal(diag.skipped.unhealthy, 2);

  // 4. Api.pages 与 Api.quote 对空 list / discount_list 安全降级
  const safeApi = new Api(() => ({ token: 'tok', account: 'acc', appVersion: '1.0' }), async url => ({
    ok: true, status: 200,
    json: async () => url.includes('price/preview')
      ? { code: 'Success', data: { discount_list: null, origin_price: 2000 } }
      : { code: 'Success', data: { list: null, page_size: 90, result_total: 0 } }
  }));
  assert.deepEqual(await safeApi.instances('acc'), []);
  assert.equal((await safeApi.quote({ ...newTask('q'), account: 'acc' }, machine())).gpuHourlyMilli, 2000);

  // 5. aggregateMarketRanking 忽略 payg:false；filterRankingEntries 按 tag 同步裁剪地区档位与库存价格
  const agg = aggregateMarketRanking({
    regions: [{ region_sign: 'west-B', region_name: '西北B区', visible: 'all', used_for: 'all' }],
    machines: [
      { gpu_name: 'RTX 4090', region_name: '西北B区', region_sign: 'west-B', gpu_number: 8, gpu_idle_num: 3, on_line: 2, payg: false, machine_tag_info: ['高速NVMe'] },
      { gpu_name: 'RTX 4090', region_name: '西北B区', region_sign: 'west-B', gpu_number: 8, gpu_idle_num: 0, on_line: 2, payg: true, payg_price: 2500, machine_tag_info: ['高速NVMe'], machine_sku_info: [{ type: 'payg', current_price: 2500 }] },
      { gpu_name: 'RTX 4090', region_name: '西北B区', region_sign: 'west-B', gpu_number: 8, gpu_idle_num: 5, on_line: 2, payg: true, payg_price: 1500, machine_tag_info: [], machine_sku_info: [{ type: 'payg', current_price: 1500 }] }
    ]
  });
  assert.equal(agg.items[0].idleGpus, 5);
  const tagFiltered = filterRankingEntries(agg.items, { tag: '高速NVMe' });
  assert.equal(tagFiltered.length, 1);
  assert.equal(tagFiltered[0].idleGpus, 0);
  assert.equal(tagFiltered[0].minHourlyYuan, 2.5);
  assert.equal(tagFiltered[0].regions[0].tiers.length, 1);
  assert.equal(extractPaygPricing({ payg: true, payg_price: 1800, machine_sku_info: [{ type: 'payg', current_price: 0 }] }).normalMilli, 1800);

  // 6. applyImportedConfig 保护运行中任务，并拒绝缺少 uuid/sourceUuid 的任务
  const impState = fresh();
  impState.tasks.push({ ...existing('run1'), status: 'active', name: 'keep-me' });
  const impRes = applyImportedConfig(impState, { tasks: [{ ...existing('run1'), status: 'idle', name: 'overwrite-attempt' }] });
  assert.deepEqual(impRes, { added: 0, updated: 0, kept: 1 });
  assert.equal(impState.tasks[0].name, 'keep-me');
  assert.throws(() => applyImportedConfig(fresh(), { tasks: [{ id: 'x1', name: 'bad-ex', account: 'a', kind: 'existing', status: 'idle' }] }));
  assert.throws(() => applyImportedConfig(fresh(), { tasks: [{ id: 'x2', name: 'bad-cl', account: 'a', kind: 'clone', status: 'idle' }] }));

  // 7. cancelled 任务重新运行清空 errors 与 lastAction；日志导出包含 scriptVersion/channel/buildSha
  const stCancel = fresh();
  stCancel.tasks.push({ ...existing('c-task'), status: 'cancelled', errors: 4, lastAction: { type: 'on', at: 1 } });
  startTask(stCancel, 'c-task');
  assert.equal(stCancel.tasks[0].errors, 0);
  assert.equal(stCancel.tasks[0].lastAction, undefined);
  const logPkg = buildLogExportData(stCancel, {});
  assert.equal(logPkg.scriptVersion, SCRIPT_VERSION);
  assert.equal(logPkg.channel, CHANNEL);
  assert.ok('buildSha' in logPkg);
});

test('canEditTask and updateTask protect invariants and update new, clone, and existing tasks', () => {
  setLang('zh');
  const s = fresh();
  const baseCfg = config();
  s.tasks.push(
    { ...newTask('n1'), status: 'idle', createdAt: 10, quote: { gpuHourlyMilli: 2000, diskDailyMilli: 500 } },
    { ...newTask('n-active'), status: 'active' },
    { ...newTask('n-intent'), status: 'idle', intent: { at: 99 } },
    { ...newTask('n-done'), status: 'success', instanceUuid: 'inst-old', simulated: false, quote: { gpuHourlyMilli: 1800, diskDailyMilli: 300 } },
    { id: 'cl1', name: 'clone-1', kind: 'clone', sourceUuid: 'src-1', marker: 'ADLH-cl1', account: 'account', status: 'idle',
      targetFilters: { gpus: ['RTX 4090'], gpuCount: 1, driver: { mode: 'any', value: '' }, minExpandGb: 0, expandGb: 0, minMemoryGb: 0 },
      quote: { gpuHourlyMilli: 1900, diskDailyMilli: 400 } },
    { ...existing('ex1', 'uuid-ex'), status: 'idle' }
  );

  // Guard checks
  assert.equal(canEditTask(null), false);
  assert.equal(canEditTask(s.tasks.find(t => t.id === 'n1')), true);
  assert.equal(canEditTask(s.tasks.find(t => t.id === 'n-active')), false);
  assert.equal(canEditTask(s.tasks.find(t => t.id === 'n-intent')), false);
  assert.equal(canEditTask(s.tasks.find(t => t.id === 'n-done')), true);
  assert.throws(() => updateTask(s, 'missing', { name: 'x' }), /不存在/);
  assert.throws(() => updateTask(s, 'n-active', { name: 'x', config: baseCfg }), /暂停/);
  assert.throws(() => updateTask(s, 'n-intent', { name: 'x', config: baseCfg }), /核对/);
  assert.throws(() => updateTask(s, 'n1', { name: '   ', config: baseCfg }), /不能为空/);

  // Name-only edit on new task (with reordered keys) keeps quote and reports specChanged=false
  const reorderedCfg = { image: baseCfg.image, driver: { value: '550', mode: 'minimum' }, expandGb: 100, minExpandGb: 500, gpuCount: 2, regions: baseCfg.regions, gpus: baseCfg.gpus };
  const rNameOnly = updateTask(s, 'n1', { name: 'renamed-new', config: reorderedCfg }, 200);
  assert.deepEqual(rNameOnly, { id: 'n1', name: 'renamed-new', kind: 'new', specChanged: false, nameChanged: true });
  assert.equal(s.tasks[0].marker, 'ADLH-n1');
  assert.equal(s.tasks[0].createdAt, 10);
  assert.equal(s.tasks[0].updatedAt, 200);
  assert.ok(s.tasks[0].quote);

  // Config edit clears stale quote and validates
  assert.throws(() => updateTask(s, 'n1', { name: 'bad', config: { ...baseCfg, gpuCount: 0 } }), /正整数/);
  const rCfg = updateTask(s, 'n1', { name: 'updated-new', config: { ...baseCfg, gpuCount: 4 } }, 300);
  assert.equal(rCfg.specChanged, true);
  assert.equal(s.tasks[0].config.gpuCount, 4);
  assert.equal(s.tasks[0].quote, undefined);
  assert.equal(s.tasks[0].message, tr('msgEditedReady'));

  // Completed new task preserves status and instanceUuid so startTask still warns before creating another instance
  const doneTask = s.tasks.find(t => t.id === 'n-done');
  updateTask(s, 'n-done', { name: 'done-edited', config: { ...baseCfg, expandGb: 200 } }, 400);
  assert.equal(doneTask.status, 'success');
  assert.equal(doneTask.instanceUuid, 'inst-old');
  assert.equal(doneTask.quote, undefined);
  assert.equal(doneTask.message, tr('msgEditedAfterSuccess'));

  // Clone task edit: update custom filters then switch back to keep-source (null)
  const cloneTask = s.tasks.find(t => t.id === 'cl1');
  const rClone = updateTask(s, 'cl1', {
    name: 'clone-updated',
    targetFilters: { gpus: ['RTX 4090D'], gpuCount: 2, driver: { mode: 'minimum', value: '550' }, minExpandGb: 50, expandGb: 20, minMemoryGb: 48 }
  }, 500);
  assert.equal(rClone.specChanged, true);
  assert.equal(cloneTask.quote, undefined);
  assert.deepEqual(cloneTask.targetFilters.gpus, ['RTX 4090D']);
  assert.equal(cloneTask.targetFilters.minMemoryGb, 48);
  assert.throws(() => updateTask(s, 'cl1', { name: 'clone-bad', targetFilters: { gpus: [], gpuCount: 1, driver: { mode: 'any', value: '' }, minExpandGb: 0, expandGb: 0, minMemoryGb: 0 } }));
  const rCloneKeep = updateTask(s, 'cl1', { name: 'clone-keep', targetFilters: null }, 600);
  assert.equal(rCloneKeep.specChanged, true);
  assert.equal(cloneTask.targetFilters, null);

  // Existing task rename preserves instanceUuid
  const exTask = s.tasks.find(t => t.id === 'ex1');
  const rEx = updateTask(s, 'ex1', { name: 'ex-renamed' }, 700);
  assert.deepEqual(rEx, { id: 'ex1', name: 'ex-renamed', kind: 'existing', specChanged: false, nameChanged: true });
  assert.equal(exTask.instanceUuid, 'uuid-ex');
});

test('WeChat QR login helpers validate QR URL, strip sensitive user fields, and call public auth endpoints without Authorization', async () => {
  setLang('zh');
  const realTicket = 'gQH-7zwAAAAAAAAAAS5odHRwOi8vd2VpeGluLnFxLmNvbS9xLzAySFZHVXdaTWFkS0YxdkZmbU5IY0oAAgTpQi9rAwQAjScA';
  const qr = normalizeWxLoginData({
    uuid: 'wx-uuid-1',
    qrcode_url: `https://mp.weixin.qq.com/cgi-bin/showqrcode?ticket=${realTicket}`,
    expire_seconds: 180
  });
  assert.deepEqual(qr, {
    uuid: 'wx-uuid-1',
    qrcodeUrl: `https://mp.weixin.qq.com/cgi-bin/showqrcode?ticket=${realTicket}`,
    qrContent: 'http://weixin.qq.com/q/02HVGUwZMadKF1vFfmNHcJ',
    expireSeconds: 180
  });
  assert.equal(extractWxQrContent('https://mp.weixin.qq.com/cgi-bin/showqrcode?ticket=abc123'), '');
  assert.equal(extractWxQrContent('https://evil.example/cgi-bin/showqrcode?ticket=' + realTicket), '');
  assert.throws(() => normalizeWxLoginData({ uuid: 'x', qrcode_url: 'http://mp.weixin.qq.com/q' }));
  assert.throws(() => normalizeWxLoginData({ uuid: 'x', qrcode_url: 'https://evil.example/q' }));
  assert.throws(() => normalizeWxLoginData({ uuid: '', qrcode_url: 'https://mp.weixin.qq.com/q' }));
  assert.throws(() => normalizeWxLoginData({ uuid: 'x', qrcode_url: 'javascript:alert(1)' }));

  const stored = formatStoredUser({
    username: 'demo', id: 42, max_instance_num: 10, max_file_transfer_per_day: 20,
    uuid: 'u-uuid', backstage_role: '', limit_recharge: false,
    phone: '13800138000', email: 'a@b.com', open_id: 'secret-openid'
  });
  assert.deepEqual(stored, {
    username: 'demo', id: 42, instance_limit: 10, max_file_transfer_per_day: 20,
    uuid: 'u-uuid', backstage_role: '', limit_recharge: false, permission_codes: []
  });
  assert.equal('phone' in stored, false);
  assert.equal('open_id' in stored, false);

  const seen = [];
  const pubApi = new Api(() => ({ token: '', account: '', appVersion: '6.62.0' }), async (url, init) => {
    seen.push({ url, method: init.method, headers: init.headers, body: init.body ? JSON.parse(init.body) : undefined });
    if (url === '/api/v1/wx/login') {
      return { ok: true, status: 200, json: async () => ({ code: 'Success', data: { uuid: 'u1', qrcode_url: 'https://mp.weixin.qq.com/cgi-bin/showqrcode?ticket=t1', expire_seconds: 2592000 } }) };
    }
    if (url === '/api/v1/wx/polling/query') {
      return { ok: true, status: 200, json: async () => ({ code: 'Success', data: seen.length === 2 ? null : { openId: 'o1', ticket: 'tk1', user: { username: 'demo', id: 1, uuid: 'uu' } } }) };
    }
    if (url === '/api/v1/passport') {
      return { ok: true, status: 200, json: async () => ({ code: 'Success', data: { token: 'tok-xyz' } }) };
    }
    throw new Error(`unexpected url ${url}`);
  });
  const start = await pubApi.wxLoginStart();
  assert.equal(start.uuid, 'u1');
  assert.equal(await pubApi.wxLoginPoll('u1', ''), null);
  const scanned = await pubApi.wxLoginPoll('u1', '');
  assert.equal(scanned.ticket, 'tk1');
  const auth = await pubApi.wxPassport(scanned.ticket, {});
  assert.equal(auth.token, 'tok-xyz');
  assert.equal(seen.every(r => !('Authorization' in r.headers)), true);
  assert.deepEqual(seen[3].body, { ticket: 'tk1', device: {} });
});

test('Instance management helpers and APIs format usage, validate passwords/times, and send exact HTTP methods', async () => {
  setLang('zh');
  const card = formatInstanceCardData({
    uuid: 'inst-123', name: 'train-a', region_name: '西北B区', machine_alias: '734机',
    status: 'running', start_mode: 'gpu', charge_type: 'payg', payg_price: 880,
    snapshot_gpu_alias_name: 'RTX 4090', req_gpu_amount: 1, cpu_limit: 16, mem_limit_in_byte: 64 * GB,
    expand_data_disk_size: 50 * GB, disk_health_status: 'normal', oom_killed: true,
    timed_shutdown_at: { Valid: true, Time: '2026-12-27 00:00:00' },
    ssh_command: 'ssh -p 12345 root@example.autodl.com', proxy_host: 'example.autodl.com', ssh_port: 12345, root_password: 'secret-value',
    jupyter_domain: 'jup.example.com', jupyter_token: 'jt', service_6006_domain: 'javascript:alert(1)', service_6008_domain: 'https://s6008.example.com',
    usage_info: { cpu_usage_percent: 35.6, mem_usage_percent: 62.2, root_fs_used_size: 5 * GB, root_fs_total_size: 20 * GB, data_disk_used_size: 10 * GB, data_disk_total_size: 50 * GB }
  });
  assert.equal(card.isRunning, true);
  assert.equal(card.hourlyMilli, 880);
  assert.equal(card.memLimitGb, 64);
  assert.equal(card.dataExpandGb, 50);
  assert.equal(card.usage.cpuPct, 35.6);
  assert.equal(card.usage.sysDiskPct, 25);
  assert.equal(card.usage.dataDiskPct, 20);
  assert.equal(card.services.jupyterUrl, 'https://jup.example.com/jupyter?token=jt&title=train-a');
  assert.equal(card.services.service6006Url, '');
  assert.equal(card.services.service6008Url, 'https://s6008.example.com/');

  assert.equal(validateCustomSshPwd(''), true);
  assert.equal(validateCustomSshPwd('weakpass123'), false);
  assert.equal(validateCustomSshPwd('StrongPass1!'), true);
  assert.equal(formatTimedShutdownInput(''), '');
  assert.equal(formatTimedShutdownInput('2026-12-27T08:30'), '2026-12-27 08:30');
  assert.equal(formatTimedShutdownInput('bad-time'), null);
  assert.equal(formatInstanceStatus('shutting_down'), '关机中');
  assert.equal(formatInstanceStatus('starting'), '开机中');
  assert.equal(formatInstanceStatus('shutdown_by_starting_error'), '开机异常关机');
  assert.equal(formatInstanceStatus('future_custom_state'), 'future_custom_state');
  setLang('en');
  assert.equal(formatInstanceStatus('shutting_down'), 'Stopping');
  setLang('zh');

  const stopped = formatInstanceCardData({ uuid: 'inst-456', status: 'shutdown', charge_type: 'payg', payg_price: 2000, snapshot_gpu_alias_name: 'CPU', region_name: '北京B区' });
  const kpi = summarizeInstancesKpi([card, stopped]);
  assert.deepEqual(kpi, { total: 2, running: 1, shutdown: 1, runningPaygMilli: 880 });
  assert.deepEqual(filterManagedInstances([card, stopped], { status: 'shutdown' }).map(x => x.uuid), ['inst-456']);
  assert.deepEqual(filterManagedInstances([card, stopped], { query: 'train-a' }).map(x => x.uuid), ['inst-123']);

  const calls = [];
  const instApi = new Api(() => ({ token: 'tok', account: 'acc', appVersion: '6.62.0' }), async (url, init) => {
    calls.push({ url, method: init.method, body: init.body ? JSON.parse(init.body) : undefined });
    return { ok: true, status: 200, json: async () => ({ code: 'Success', data: { ok: true } }) };
  });
  await instApi.instanceMonitor('inst-123', 'acc');
  await instApi.renameInstance('inst-123', 'my-box', 'acc');
  await instApi.setInstanceSshPwd('inst-123', '', 'acc');
  await instApi.setTimedShutdown('inst-123', '2026-12-27 00:00', 'acc');
  await instApi.releaseInstance('inst-123', 'acc');
  assert.deepEqual(calls.map(c => [c.method, c.url]), [
    ['GET', '/api/v1/instance/monitor?instance_uuid=inst-123'],
    ['PUT', '/api/v1/instance/name'],
    ['PUT', '/api/v1/instance/ssh_pwd'],
    ['POST', '/api/v1/instance/timed/shutdown'],
    ['POST', '/api/v1/instance/release']
  ]);
  assert.deepEqual(calls[1].body, { instance_uuid: 'inst-123', instance_name: 'my-box' });
  assert.deepEqual(calls[2].body, { instance_uuid: 'inst-123', new_pwd: '' });
  assert.deepEqual(calls[3].body, { instance_uuid: 'inst-123', shutdown_at: '2026-12-27 00:00' });
  assert.deepEqual(calls[4].body, { instance_uuid: 'inst-123' });
});

test('debugMockInstances injects isolated mock instances for start and clone testing only when debugMode is enabled', async () => {
  setLang('zh');
  const mocks = buildDebugMockInstances([{ region_sign: 'bj-B', region_name: '北京B区', visible: 'all', used_for: 'all' }]);
  assert.equal(mocks.length, 3);
  assert.equal(mocks[0].uuid, 'DEBUG-INST-SHUTDOWN');
  assert.equal(mocks[0].region_sign, 'bj-B');
  assert.equal(formatInstanceCardData(mocks[0]).isMock, true);
  assert.equal(mocks[1].start_mode, 'non_gpu');
  assert.equal(mocks[2].status, 'running');

  // Inactive when debugMode is false
  const fOff = fixture([existing('DEBUG-INST-SHUTDOWN')], { instances: async () => [] });
  await fOff.update(s => { s.settings.debugMode = false; s.settings.debugMockInstances = true; });
  await fOff.engine.tick();
  assert.equal(fOff.read().tasks[0].status, 'active');
  assert.equal(fOff.read().events.length, 0);

  // Start task on mock shutdown instance succeeds in debugMode without real writes and auto-removes
  const fStart = fixture([existing('DEBUG-INST-SHUTDOWN')], { instances: async () => [] });
  await fStart.update(s => { s.settings.debugMode = true; s.settings.debugMockInstances = true; });
  await fStart.engine.tick();
  assert.equal(fStart.calls.some(c => ['powerOn', 'powerOff'].includes(c[0])), false);
  assert.equal(fStart.read().tasks.length, 0);
  assert.equal(fStart.read().events[0].simulated, true);

  // Clone task on mock shutdown instance completes dry-run using mock snapshot (no snapshot API call!)
  const tClone = { ...cloneTask(), sourceUuid: 'DEBUG-INST-SHUTDOWN' };
  const fClone = fixture([tClone], {
    instances: async () => [],
    regions: async () => [{ data_center: 'dc-bj', region_name: '北京B区', region_sign: 'bj-B', visible: 'all', used_for: 'all' }],
    machines: async () => [machine({ region_sign: 'bj-B', gpu_name: 'RTX 4090', max_instance_disk_size: 50 * GB })],
    snapshot: async () => { throw new Error('Should use mock snapshot'); }
  });
  await fClone.update(s => { s.settings.debugMode = true; s.settings.debugMockInstances = true; });
  await fClone.engine.tick();
  assert.equal(fClone.calls.some(c => ['snapshot', 'powerOff', 'clone'].includes(c[0])), false);
  assert.equal(fClone.calls.some(c => c[0] === 'quote'), true);
  assert.equal(fClone.read().tasks.length, 0);
  assert.equal(fClone.read().events[0].simulated, true);
});

test('AutoPanel URLs, transition detection, image/key validators, community/app payloads, and extended instance APIs work verbatim', async () => {
  const httpsUrls = buildInstanceServiceUrls({
    name: 'demo box', jupyter_port: 0, jupyter_domain: 'jup.example.com', jupyter_token: 't1', has_auto_panel: true,
    service_6006_domain: 's6006.example.com', service_6008_domain: 'javascript:evil()'
  });
  assert.equal(httpsUrls.jupyterUrl, 'https://jup.example.com/jupyter?token=t1&title=demo%20box');
  assert.equal(httpsUrls.autoPanelUrl, 'https://jup.example.com/?token=t1');
  assert.equal(httpsUrls.service6006Url, 'https://s6006.example.com/');
  assert.equal(httpsUrls.service6008Url, '');

  const portUrls = buildInstanceServiceUrls({
    name: 'demo', jupyter_port: 18888, proxy_host: 'region.autodl.com', jupyter_token: 't2', has_auto_panel: true
  });
  assert.equal(portUrls.jupyterUrl, 'http://region.autodl.com:18888/jupyter?token=t2&title=demo');
  assert.equal(portUrls.autoPanelUrl, 'http://region.autodl.com:18888/?token=t2');

  const badHost = buildInstanceServiceUrls({ jupyter_port: 18888, proxy_host: 'evil.com/foo', jupyter_token: 't', has_auto_panel: true });
  assert.equal(badHost.jupyterUrl, '');
  assert.equal(badHost.autoPanelUrl, '');

  assert.equal(hasTransitionInstances([{ status: 'running' }, { status: 'shutdown' }]), false);
  assert.equal(hasTransitionInstances([{ status: 'shutting_down' }]), true);
  assert.equal(hasTransitionInstances([{ status: 'restarting' }]), true);

  assert.equal(validatePrivateImageName(''), false);
  assert.equal(validatePrivateImageName('my-img-v1'), true);
  assert.equal(validatePrivateImageName('a'.repeat(33)), false);

  assert.equal(validateSshPublicKey('not-a-key'), false);
  assert.equal(validateSshPublicKey('ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIGaZ8e++0a/b2foVTz0Pdzb7n8ABFHtBZeTGIwUKM+Wk user@host'), true);
  assert.equal(validateSshPublicKey('ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIGaZ8e++0a\nsecond'), false);

  assert.deepEqual(buildFileTransferPaths('/root/autodl-tmp/data/'), { srcPath: '/root/autodl-tmp/data/*', dstPath: '/root/autodl-tmp/data' });
  assert.deepEqual(buildFileTransferPaths('/root/autodl-tmp/checkpoints'), { srcPath: '/root/autodl-tmp/checkpoints', dstPath: '/root/autodl-tmp' });
  assert.equal(buildFileTransferPaths('/root/autodl-tmp/model.pt'), null);
  assert.equal(buildFileTransferPaths('/root/bad;rm -rf /'), null);

  assert.deepEqual(buildChangeImagePayload('u1', { type: 'base', uuid: 'b1' }), { instance_uuid: 'u1', base_image_uuid: 'b1' });
  assert.deepEqual(buildChangeImagePayload('u1', { type: 'private', uuid: 'p1' }), { instance_uuid: 'u1', private_image_uuid: 'p1' });
  assert.deepEqual(buildChangeImagePayload('u1', { type: 'community', uuid: 'org/repo', image_id: 332 }), {
    instance_uuid: 'u1', reproduction_uuid: 'org/repo', reproduction_id: 332,
    cg_application_uuid: '', cg_application_info: { image_id: 0, app_name: '', current_version: '', current_version_id: 0 }
  });
  assert.deepEqual(buildChangeImagePayload('u1', { type: 'app', uuid: 'app-1', image_id: 5, app_name: 'LLaMA', version: '6', version_id: 625 }), {
    instance_uuid: 'u1', reproduction_uuid: '', reproduction_id: 0,
    cg_application_uuid: 'app-1', cg_application_info: { image_id: 5, app_name: 'LLaMA', current_version: '6', current_version_id: 625 }
  });

  const cTask = { marker: 'ADLH-1', config: { ...config(), image: { type: 'community', uuid: 'org/repo', image_id: 77 } } };
  const cPayload = createPayload(cTask, machine());
  assert.equal(cPayload.instance_info.reproduction_uuid, 'org/repo');
  assert.equal(cPayload.instance_info.reproduction_id, 77);
  assert.equal(cPayload.instance_info.base_image_uuid, '');

  const aTask = { marker: 'ADLH-2', config: { ...config(), image: { type: 'app', uuid: 'app-x', image_id: 5, app_name: 'DemoApp', version: '2', version_id: 99 } } };
  const aPayload = createPayload(aTask, machine());
  assert.equal(aPayload.instance_info.cg_application_uuid, 'app-x');
  assert.deepEqual(aPayload.instance_info.cg_application_info, { image_name: 'DemoApp', current_version_id: 99, current_version: '2', image_id: 5 });

  const calls = [];
  const api = new Api(() => ({ token: 'tok', account: 'acc', appVersion: '6.62.0' }), async (url, init) => {
    calls.push({ url, method: init.method, body: init.body ? JSON.parse(init.body) : undefined });
    return { ok: true, status: 200, json: async () => ({ code: 'Success', data: {} }) };
  });
  await api.powerOnNonGpu('u1', 'acc');
  await api.setTimedShutdown('u1', null, 'acc');
  await api.checkPrivateImageName('img-1', 'acc', 0);
  await api.saveInstanceImage('u1', 'img-1', 'acc');
  await api.changeInstanceImage({ instance_uuid: 'u1', base_image_uuid: 'b1' }, 'acc');
  await api.previewDataDiskChange({ instance_uuid: 'u1' }, 'acc');
  await api.changeDataDisk({ instance_uuid: 'u1' }, 'acc');
  await api.changeInstanceConfig({ operate_type: 'improve_configuration', gpu_num: 2, instance_uuid: 'u1', coupon_id_list: [] }, 'acc');
  await api.changeInstanceToPrepay('u1', 'monthly', 1, 'acc');
  await api.checkChangeToPayg('u1', 'acc');
  await api.previewChangeToPayg('u1', 'acc');
  await api.changeInstanceToPayg('u1', 'acc');
  await api.listFileTransferTargets(['west-C'], false, 'acc');
  await api.startFileTransfer({ src_instance_uuid: 'u1', dst_instance_uuid: 'u2' }, 'acc');
  await api.cancelFileTransfer('u1', 'u2', 'acc');
  await api.listSshKeys(42, 'acc');
  await api.addSshKey('ssh-ed25519 AAAA', 'note', 'acc');
  await api.deleteSshKey(99, 'acc');
  await api.popularCgImages('acc');
  await api.searchCgImages('llama', 'acc');
  await api.popularCgApps('acc');
  await api.searchCgApps('comfy', 'acc');
  await api.logout('acc');
  assert.deepEqual(calls.map(c => [c.method, c.url]), [
    ['POST', '/api/v1/instance/power_on'],
    ['POST', '/api/v1/instance/timed/shutdown'],
    ['POST', '/api/v1/image/private/check_name'],
    ['POST', '/api/v1/instance/image/save'],
    ['POST', '/api/v1/instance/change_image'],
    ['POST', '/api/v1/order/data_disk/change/preview'],
    ['POST', '/api/v1/order/data_disk/change'],
    ['POST', '/api/v1/order/instance/change'],
    ['POST', '/api/v1/order/instance/charge_type/prepay'],
    ['GET', '/api/v1/order/instance/charge_type/check?instance_uuid=u1'],
    ['GET', '/api/v1/order/instance/charge_type/payg/preview?instance_uuid=u1'],
    ['POST', '/api/v1/order/instance/charge_type/payg'],
    ['POST', '/api/v1/instance/file_transfer/list'],
    ['POST', '/api/v1/instance/file_transfer'],
    ['POST', '/api/v1/instance/file_transfer/cancel'],
    ['GET', '/api/v1/user/pub_key?uid=42'],
    ['POST', '/api/v1/user/pub_key'],
    ['DELETE', '/api/v1/user/pub_key'],
    ['POST', '/api/v1/image/codewithgpu/popular'],
    ['POST', '/api/v1/image/codewithgpu/list'],
    ['POST', '/api/v1/application/codewithgpu/popular'],
    ['POST', '/api/v1/application/codewithgpu/list'],
    ['POST', '/api/v1/user/logout']
  ]);
  assert.deepEqual(calls[0].body, { instance_uuid: 'u1', payload: 'non_gpu' });
  assert.deepEqual(calls[1].body, { instance_uuid: 'u1', shutdown_at: null });
  assert.deepEqual(calls[17].body, { key_id: 99 });

  // Ranking aggregation keeps regionSigns for prefillCreateFromRanking and clamps totalGpus >= idleGpus
  const agg = aggregateMarketRanking({
    manifest: normalizeRankingManifest({ items: [{ name: 'RTX 4090', rank: 1, tier: 'S' }, { name: 'RTX 3090', rank: 2, tier: 'A' }] }),
    regions: [{ region_sign: 'west-B', region_name: '西北B区', visible: 'all', used_for: 'all' }],
    gpuSummaries: [],
    machines: [
      {
        gpu_name: 'RTX 4090', region_sign: 'west-B', region_name: '西北B区',
        gpu_idle_num: 2, gpu_number: 4, payg: true, on_line: 1, health_status: 0, heart_status: 0,
        payg_price: 2180, member_payg_price: 1980, mem_per_gpu: 64 * GB, cpu_per_gpu: 16
      },
      {
        gpu_name: 'RTX 3090', region_sign: 'west-B', region_name: '西北B区',
        gpu_idle_num: 3, gpu_number: 0, payg: true, on_line: 1, health_status: 0, heart_status: 0,
        payg_price: 1200, member_payg_price: 1080, mem_per_gpu: 40 * GB, cpu_per_gpu: 12
      }
    ],
    machineTags: [],
    hasMarket: true
  });
  const r4090 = agg.items.find(x => x.name === 'RTX 4090');
  const r3090 = agg.items.find(x => x.name === 'RTX 3090');
  assert.deepEqual(r4090.regions[0].regionSigns, ['west-B']);
  assert.equal(r4090.idleGpus, 2);
  assert.equal(r4090.totalGpus, 4);
  assert.equal(r3090.idleGpus, 3);
  assert.equal(r3090.totalGpus, 3);
  assert.equal(r3090.regions[0].totalGpus, 3);
  assert.equal(r3090.regions[0].tiers[0].totalGpus, 3);
});

test('Restart task with waitShutdownFirst waits for shutdown before powering back on and avoids false success', async () => {
  setLang('zh');
  let curStatus = 'running';
  let curMode = 'gpu';
  const task = {
    ...existing('r1', 'inst-r1'),
    waitShutdownFirst: true,
    lastAction: { type: 'off', at: 100000 }
  };
  const f = fixture([task], {
    instances: async () => [{ uuid: 'inst-r1', status: curStatus, start_mode: curMode, name: 'box' }]
  });
  // Still running right after powerOff was sent: must wait and NOT complete/remove!
  await f.engine.tick();
  assert.equal(f.read().tasks.length, 1);
  assert.equal(f.read().tasks[0].waitShutdownFirst, true);
  assert.equal(f.calls.some(c => c[0] === 'powerOn'), false);

  // Now shutting_down: still waits
  curStatus = 'shutting_down';
  await f.engine.tick();
  assert.equal(f.read().tasks.length, 1);
  assert.equal(f.calls.some(c => c[0] === 'powerOn'), false);

  // Now shutdown: clears waitShutdownFirst and sends powerOn
  curStatus = 'shutdown';
  await f.engine.tick();
  assert.equal(f.read().tasks[0].waitShutdownFirst, false);
  assert.equal(f.calls.some(c => c[0] === 'powerOn'), true);

  // Finally running gpu: finishes and auto-removes
  curStatus = 'running';
  curMode = 'gpu';
  await f.engine.tick();
  assert.equal(f.read().tasks.length, 0);
  assert.equal(f.read().events.length, 1);
});
