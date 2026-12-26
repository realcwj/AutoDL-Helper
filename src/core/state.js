  const active = t => t?.status === 'active';
  const awaitingReconciliation = t => (t?.status === 'cancelled' || t?.status === 'idle') && !!t.intent;
  const monitored = t => active(t) || awaitingReconciliation(t);
  const uid = () => globalThis.crypto.randomUUID();
  const fresh = () => ({ version: 1, nextCycleAt: 0, settings: { ...DEFAULT_SETTINGS }, tasks: [], events: [], logs: [] });
  const clone = x => JSON.parse(JSON.stringify(x));
  // 只有确认未受理的前置校验错误，才允许清除创建意图并再次下单。
  const rejectedCodes = new Set(['AuthorizeFailed', 'AccountChanged', 'TORecharge', 'TORealName', 'MachineGpuNumUpdateFailed']);
  const canRemoveTask = t => !!t && !active(t) && !t.intent;
  const canEditTask = t => !!t && !active(t) && !t.intent;
  const canonicalJson = val => {
    const norm = v => {
      if (Array.isArray(v)) return v.map(norm);
      if (v && typeof v === 'object') {
        const out = {};
        for (const k of Object.keys(v).sort()) {
          if (v[k] !== undefined) out[k] = norm(v[k]);
        }
        return out;
      }
      return v;
    };
    return JSON.stringify(norm(val));
  };
  function autoTaskName(gpus = [], gpuCount = 1, regions = []) {
    const gpuNames = gpus.map(g => (typeof g === 'string' ? g : g?.name)).filter(Boolean);
    const regNames = regions.map(r => (typeof r === 'string' ? r : r?.name)).filter(Boolean);
    if (!gpuNames.length && !regNames.length) return '';
    const count = Number.isInteger(Number(gpuCount)) && Number(gpuCount) > 1 ? `×${Number(gpuCount)}` : '';
    const gpuPart = gpuNames.length ? `${gpuNames[0]}${count}${gpuNames.length > 1 ? `+${gpuNames.length - 1}` : ''}` : '';
    const regPart = regNames.length ? `${regNames[0]}${regNames.length > 1 ? `+${regNames.length - 1}` : ''}` : '';
    return [gpuPart, regPart].filter(Boolean).join(' · ');
  }
  function pauseTask(state, id, now = Date.now()) {
    const task = state.tasks.find(t => t.id === id);
    if (!task || !active(task)) return null;
    task.status = 'idle';
    task.pausedAt = now;
    task.message = tr(task.intent ? 'msgPausedWithIntent' : 'msgPausedByUser');
    return { hadIntent: !!task.intent, name: task.name };
  }
  function startTask(state, id, newMarkerFn = () => `ADLH-${uid()}`, now = Date.now(), times = null) {
    const task = state.tasks.find(t => t.id === id);
    if (!task || active(task)) return null;
    if (task.intent) throw new Error(tr('errCannotRestartIntent'));
    if (times !== null) {
      const n = Number(times);
      if (!Number.isInteger(n) || n < 1 || n > 99) throw new Error(tr('errInvalidRunCount'));
      task.targetRuns = n;
      task.completedRuns = 0;
    } else if (task.status === 'success' || !task.targetRuns || (task.completedRuns || 0) >= task.targetRuns) {
      task.targetRuns = 1;
      task.completedRuns = 0;
    }
    const restarting = task.status === 'success';
    if (restarting) {
      if (['new', 'clone'].includes(task.kind)) {
        task.marker = newMarkerFn();
        delete task.instanceUuid;
        delete task.quote;
        task.intent = null;
      }
      delete task.lastAction;
      delete task.completedAt;
      task.simulated = false;
      task.errors = 0;
      task.runCount = (task.runCount || 1) + 1;
    } else if (task.status === 'cancelled') {
      delete task.lastAction;
      task.errors = 0;
    }
    task.status = 'active';
    task.startedAt = now;
    task.nextAt = 0;
    task.message = tr(task.kind === 'clone' ? 'msgWaitClone' : task.kind === 'new' ? 'msgWaitFreeGpu' : 'msgWaitStart');
    return { restarting, name: task.name, targetRuns: task.targetRuns };
  }
  function removeTask(state, id) {
    const task = state.tasks.find(t => t.id === id);
    if (!task) return;
    if (!canRemoveTask(task)) throw new Error(tr('errCannotRemove'));
    state.tasks = state.tasks.filter(t => t.id !== id);
    state.events = state.events.filter(e => (e.taskId || e.id) !== id);
  }
  function updateTask(state, id, patch = {}, now = Date.now()) {
    const task = state.tasks.find(t => t.id === id);
    if (!task) throw new Error(tr('errTaskNotFound'));
    if (!canEditTask(task)) throw new Error(tr(active(task) ? 'errEditRunning' : 'errEditIntent'));
    const nextName = typeof patch.name === 'string' ? patch.name.trim() : task.name;
    if (!nextName) throw new Error(tr('errValidateTaskName'));
    const nameChanged = nextName !== task.name;
    let specChanged = false;
    if (task.kind === 'new') {
      if (!patch.config || typeof patch.config !== 'object') throw new Error(tr('errValidateRequired'));
      const nextConfig = clone(patch.config);
      validateNew(nextConfig);
      specChanged = canonicalJson(task.config) !== canonicalJson(nextConfig);
      if (specChanged) {
        task.config = nextConfig;
        delete task.quote;
      }
    } else if (task.kind === 'clone') {
      if (patch.targetFilters === null) {
        specChanged = task.targetFilters != null;
        if (specChanged) {
          task.targetFilters = null;
          delete task.quote;
        }
      } else if (patch.targetFilters !== undefined) {
        const f = patch.targetFilters;
        const clean = {
          gpus: [...(Array.isArray(f.gpus) ? f.gpus : [])],
          gpuCount: Number(f.gpuCount),
          driver: { mode: f.driver?.mode, value: String(f.driver?.value || '') },
          minExpandGb: Number(f.minExpandGb),
          expandGb: Number(f.expandGb),
          minMemoryGb: Number(f.minMemoryGb || 0)
        };
        validateNew({ ...clean, regions: [{ id: 'src', name: 'src', signs: ['src'] }], image: { uuid: 'source-instance' } });
        specChanged = canonicalJson(task.targetFilters || null) !== canonicalJson(clean);
        if (specChanged) {
          task.targetFilters = clean;
          delete task.quote;
        }
      }
    }
    task.name = nextName;
    task.updatedAt = now;
    if (specChanged) {
      task.message = tr(task.status === 'success' ? 'msgEditedAfterSuccess' : 'msgEditedReady');
    }
    return { id: task.id, name: task.name, kind: task.kind, specChanged, nameChanged };
  }
