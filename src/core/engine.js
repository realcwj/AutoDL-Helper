  // 任务状态机
  class Engine {
    constructor({ api, read, update, now = Date.now }) { Object.assign(this, { api, read, update, now }); }
    async patch(id, fn) {
      return this.update(s => { const task = s.tasks.find(t => t.id === id); if (task && active(task)) return fn(task, s); });
    }
    async message(id, text) { await this.patch(id, t => { t.message = text; }); }
    finishRound(t, s, { instanceUuid, simulated, message, logText, kind, quote = null }) {
      const targetRuns = Math.max(1, Number(t.targetRuns) || 1);
      const doneRuns = (Number(t.completedRuns) || 0) + 1;
      t.completedRuns = doneRuns;
      if (quote) t.quote = quote;
      t.intent = null;
      t.simulated = simulated;
      const eventId = uid();
      s.events.push({ eventId, id: t.id, taskId: t.id, taskName: t.name, instanceUuid, ...(simulated ? { simulated: true } : {}), createdAt: this.now(),
        desktop: false, sound: false });
      const deliveredCount = s.events.filter(e => e.desktop && e.sound).length;
      if (deliveredCount > 50) {
        let drop = deliveredCount - 50;
        s.events = s.events.filter(e => {
          if (drop > 0 && e.desktop && e.sound) { drop--; return false; }
          return true;
        });
      }
      appendLog(s, this.now(), logText, kind, 'engine', { taskId: t.id, kind: t.kind, instanceUuid, simulated, doneRuns, targetRuns, ...(quote ? { quote } : {}) });
      if (doneRuns < targetRuns) {
        if (['new', 'clone'].includes(t.kind)) {
          t.marker = `ADLH-${uid()}`;
          delete t.instanceUuid;
          delete t.quote;
        }
        delete t.lastAction;
        t.errors = 0;
        t.runCount = (t.runCount || 1) + 1;
        t.nextAt = this.now() + Math.max(MIN_INTERVAL_SECONDS, Number(s.settings?.intervalSeconds) || DEFAULT_SETTINGS.intervalSeconds) * 1000;
        t.message = tr('msgNextRun', { done: doneRuns, total: targetRuns });
      } else if (['existing', 'clone'].includes(t.kind)) {
        // 开机与克隆并开机任务在确认完成后自动移出任务列表（保留已入队的通知事件与诊断日志）。
        s.tasks = s.tasks.filter(x => x.id !== t.id);
      } else {
        t.status = 'success';
        t.instanceUuid = instanceUuid;
        t.message = targetRuns > 1 ? tr('msgBatchDone', { done: doneRuns, total: targetRuns, detail: message }) : message;
        t.completedAt = this.now();
      }
    }
    async success(id, instance) {
      await this.patch(id, (t, s) => {
        this.finishRound(t, s, {
          instanceUuid: instance.uuid,
          simulated: false,
          message: tr('msgGpuSuccess'),
          logText: tr('logGpuSuccess', { name: t.name, uuid: instance.uuid }),
          kind: 'ok'
        });
      });
    }
    async simulatedSuccess(id, instanceUuid, message, logText, quote = null) {
      await this.patch(id, (t, s) => {
        this.finishRound(t, s, { instanceUuid, simulated: true, message, logText, kind: 'warn', quote });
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
        if (t.message !== text) appendLog(s, this.now(), `${t.name}：${text}`, 'error', 'engine', { taskId: t.id, code: error?.code, uncertain: error?.uncertain, errors: t.errors });
        t.message = text;
      });
    }
    async step(id) {
      let t = this.read().tasks.find(t => t.id === id);
      if (!monitored(t) || (t.nextAt || 0) > this.now()) return;
      const debug = Boolean(this.read().settings?.debugMode);
      const mockStock = debug && Boolean(this.read().settings?.debugMockStock);
      const mockInstances = debug && Boolean(this.read().settings?.debugMockInstances);
      try {
        const realRows = await this.api.instances(t.account);
        const rows = [...(Array.isArray(realRows) ? realRows : [])];
        if (mockInstances) {
          for (const m of buildDebugMockInstances()) {
            if (!rows.some(r => r.uuid === m.uuid)) rows.push(m);
          }
        }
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
                  try { await this.api.powerOff(source.uuid, t.account); }
                  catch (error) {
                    if (error instanceof ApiError && error.uncertain === false) await this.patch(id, t => { t.lastAction = null; });
                    throw error;
                  }
                }
                await this.message(id, tr('msgWaitSourceOff')); return;
              }
              const isMockSrc = debug && mockInstances && String(source.uuid || '').startsWith('DEBUG-INST-');
              const regions = await this.api.regions(t.account);
              const snap = isMockSrc ? buildDebugMockSnapshot(source) : await this.api.snapshot(source.uuid, t.account);
              const srcRow = isMockSrc && !regions.some(r => r.region_sign === source.region_sign) && regions[0]?.region_sign
                ? { ...source, region_sign: regions[0].region_sign, region_name: regions[0].region_name }
                : source;
              const config = applyCloneFilters(cloneSourceConfig(srcRow, snap, regions), t.targetFilters);
              if (!await this.patch(id, task => { task.config = config; return true; })) return;
              t = this.read().tasks.find(t => t.id === id);
              if (!active(t)) return;
            }
            const inventory = await this.api.machines(t.config, t.account);
            const diag = diagnoseMachines(inventory, t.config);
            const memText = diag.memStats.minGb != null
              ? `${diag.memStats.minGb === diag.memStats.maxGb ? diag.memStats.minGb : `${diag.memStats.minGb}–${diag.memStats.maxGb}`} GB${diag.memStats.requiredGb ? ` / ≥${diag.memStats.requiredGb} GB` : ''}`
              : tr('logMachinesEmptyMem');
            const sourceMachineId = t.kind === 'clone' ? rows.find(r => r.uuid === t.sourceUuid)?.machine_id : null;
            const machines = t.kind === 'clone' ? sortMachines(inventory.filter(m => {
              const c = cloneTargetConfig(t.config, m);
              return c && m.machine_id !== sourceMachineId && matchesMachine(m, c);
            }), t.config) : sortMachines(inventory, t.config);
            if (this.api.onTrace) {
              this.api.onTrace({
                kind: machines.length ? 'neutral' : 'warn',
                scope: 'engine',
                text: tr('logMachinesSummary', { name: t.name, total: diag.total, matched: machines.length, mem: memText }),
                meta: { taskId: t.id, gpus: t.config.gpus, gpuCount: t.config.gpuCount, regions: t.config.regions.map(r => r.name), ...diag, jsHeap: readMemoryInfo() }
              });
            }
            if (!machines.length) { await this.message(id, tr('msgWaitFreeGpu')); return; }
            let machine, quote;
            for (const candidate of machines) {
              if (!active(this.read().tasks.find(t => t.id === id))) return;
              const candidateQuote = await this.api.quote(t, candidate);
              const pass = matchesPrice(candidateQuote, t.config);
              if (this.api.onTrace) {
                this.api.onTrace({
                  kind: pass ? 'ok' : 'neutral',
                  scope: 'engine',
                  text: tr('logQuoteCheck', { name: t.name, per: yuan(candidateQuote.gpuHourlyMilli / t.config.gpuCount), disk: yuan(candidateQuote.diskDailyMilli), result: tr(pass ? 'logQuotePass' : 'logQuoteSkip') }),
                  meta: { taskId: t.id, machineId: candidate.machine_id, gpu: candidate.gpu_name, region: candidate.region_name || candidate.region_sign, quote: candidateQuote, priceRange: priceRange(t.config), pass }
                });
              }
              if (pass) { machine = candidate; quote = candidateQuote; break; }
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
          try { await this.api.retryClone(row.uuid, t.account); }
          catch (error) {
            if (error instanceof ApiError && error.uncertain === false) await this.patch(id, t => { t.lastAction = null; });
            throw error;
          }
          await this.patch(id, t => { t.errors = 0; t.message = tr('msgRetryClone'); }); return;
        }
        if (t.kind === 'existing' && t.waitShutdownFirst) {
          if (shutdownStates.has(row.status)) {
            await this.patch(id, task => { task.waitShutdownFirst = false; task.lastAction = null; });
            t = this.read().tasks.find(x => x.id === id);
            if (!t || !active(t)) return;
          } else if (debug && isGpuRunning(row)) {
            const msg = tr('msgDebugPowerOnSuccess');
            await this.simulatedSuccess(id, row.uuid, msg, tr('logDebugActionSuccess', { name: t.name, detail: msg })); return;
          } else {
            if (row.status === 'running' && (!t.lastAction || this.now() - t.lastAction.at >= 60_000)) {
              if (!debug) {
                if (!await this.patch(id, task => { task.lastAction = { type: 'off', at: this.now() }; return true; })) return;
                try { await this.api.powerOff(row.uuid, t.account); }
                catch (error) {
                  if (error instanceof ApiError && error.uncertain === false) await this.patch(id, task => { task.lastAction = null; });
                  throw error;
                }
              }
            }
            await this.message(id, tr('msgWaitRestartOff')); return;
          }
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
          try { await this.api.powerOff(row.uuid, t.account); }
          catch (error) {
            if (error instanceof ApiError && error.uncertain === false) await this.patch(id, t => { t.lastAction = null; });
            throw error;
          }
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
          try { await this.api.init(row.uuid, t.account); }
          catch (error) {
            if (error instanceof ApiError && error.uncertain === false) await this.patch(id, t => { t.lastAction = null; });
            throw error;
          }
          await this.message(id, tr('msgRetryInit'));
        } else await this.message(id, tr('msgWaitStatusChange', { status: formatInstanceStatus(row.status), mode: row.start_mode || tr('modeUnknown') }));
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
