  let instGeneration = 0, instPollTimer = null, instAutoPolling = false, sshKeyGen = 0;
  const sshKeyState = { account: '', loading: false, loaded: false, error: '', list: [], addOpen: false, keyDraft: '', noteDraft: '' };
  const instState = {
    subTab: 'list',
    account: '',
    loading: false,
    loaded: false,
    fetchedAt: 0,
    error: '',
    rows: [],
    mockRegions: [],
    query: '',
    statusFilter: 'all',
    expanded: new Set(),
    revealedCmd: new Set(),
    revealedPwd: new Set(),
    renamingUuid: '',
    renameDraft: '',
    pwdEditingUuid: '',
    pwdCustomMode: false,
    pwdDraft: '',
    timedDrafts: new Map(),
    releaseOpenUuid: '',
    releaseConfirmDraft: '',
    cloneOpenUuid: '',
    cloneUseCustom: false,
    drawerTabByUuid: new Map(),
    opsTabByUuid: new Map(),
    opDrafts: new Map()
  };
  function getOpDraft(uuid) {
    if (!instState.opDrafts.has(uuid)) {
      instState.opDrafts.set(uuid, {
        saveImgName: '',
        resetConfirm: false,
        changeImgType: 'base',
        changeImgConfirm: false,
        changeImgSearch: '',
        changeImgLoaded: false,
        changeImgLoading: false,
        changeImgBaseList: [],
        changeImgPrivList: [],
        changeImgCgList: [],
        changeImgSelected: '',
        changeImgVersion: '',
        diskMode: 'expand',
        diskSizeGb: '10',
        diskPreview: null,
        configGpuNum: '',
        billType: 'monthly',
        billDuration: '1',
        billPaygPreview: null,
        copyTargetsLoaded: false,
        copyTargets: [],
        copyTargetUuid: '',
        copySrcPath: '/root/autodl-tmp/',
        copySparse: false
      });
    }
    return instState.opDrafts.get(uuid);
  }
  stopInstancesPolling = () => {
    clearTimeout(instPollTimer);
    instPollTimer = null;
    instAutoPolling = false;
  };
  function syncInstancesPolling(items = []) {
    clearTimeout(instPollTimer);
    instPollTimer = null;
    const canPoll = panelOpen && activeTab === 'instances' && instState.subTab === 'list' && !document.hidden && Boolean(session().token) && hasTransitionInstances(items);
    instAutoPolling = canPoll;
    if (!canPoll) return;
    const intervalMs = Math.max(MIN_INTERVAL_SECONDS, normalizeSettings(read().settings).intervalSeconds) * 1000;
    instPollTimer = setTimeout(() => {
      if (!panelOpen || activeTab !== 'instances' || document.hidden) {
        stopInstancesPolling();
        return;
      }
      const activeEl = root.activeElement;
      const editingField = activeEl && views.instances.contains(activeEl)
        && ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeEl.tagName)
        && activeEl.dataset?.instSearch !== '1';
      if (editingField) {
        syncInstancesPolling(items);
        return;
      }
      void loadInstancesTab(true);
    }, intervalMs);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopInstancesPolling();
    else if (panelOpen && activeTab === 'instances') renderInstancesTab();
  });
  let instCloneEditor = null, instCloneEditorUuid = '';
  function getOrCreateInstCloneEditor(rawRow) {
    if (!instCloneEditor || instCloneEditorUuid !== rawRow.uuid) {
      instCloneEditor = createCloneFilterEditor(`inst-clone-${rawRow.uuid}`, () => [rawRow], () => instState.cloneOpenUuid === rawRow.uuid && instState.cloneUseCustom);
      instCloneEditorUuid = rawRow.uuid;
    }
    return instCloneEditor;
  }
  async function loadSshKeys(force = false) {
    const s = session();
    if (!s.token || !s.account) {
      sshKeyGen++;
      Object.assign(sshKeyState, { account: '', loading: false, loaded: false, error: '', list: [], addOpen: false, keyDraft: '', noteDraft: '' });
      return;
    }
    if (!force && sshKeyState.loading && sshKeyState.account === s.account) return;
    let uidVal = 0;
    try { uidVal = JSON.parse(localStorage.getItem('user') || '{}').id || 0; } catch {}
    if (!uidVal && profileState.user?.id) uidVal = profileState.user.id;
    const gen = ++sshKeyGen;
    sshKeyState.account = s.account;
    sshKeyState.loading = true;
    sshKeyState.error = '';
    renderInstancesTab();
    try {
      const data = await api.listSshKeys(uidVal, s.account);
      if (gen !== sshKeyGen || session().account !== s.account) return;
      sshKeyState.list = Array.isArray(data?.list) ? data.list : (Array.isArray(data) ? data : []);
      sshKeyState.loaded = true;
    } catch (error) {
      if (gen !== sshKeyGen || session().account !== s.account) return;
      sshKeyState.error = error?.message || String(error);
    } finally {
      if (gen === sshKeyGen) {
        sshKeyState.loading = false;
        renderInstancesTab();
      }
    }
  }
  function buildSshKeysSection() {
    const isDebug = Boolean(read().settings?.debugMode);
    const addBtn = iconButton(tr('profileSshKeyAdd'), 'plusLg', () => {
      if (sshKeyState.list.length >= 10) {
        pushBubble(tr('profileSshKeyLimit'), 'warn', { skipLog: true });
        return;
      }
      sshKeyState.addOpen = !sshKeyState.addOpen;
      renderInstancesTab();
    }, '', false, 11);
    const head = el('div', { class: 'profile-ssh-head' },
      el('h3', { class: 'section-title', style: 'margin:0' }, biIcon('key', 14), el('span', {}, tr('profileSecSshKeys')), el('span', { class: 'profile-badge' }, tr('instSshKeyCountShort', { count: sshKeyState.list.length }))),
      el('div', { style: 'display:flex;align-items:center;gap:6px' },
        iconButton(tr('profileRefresh'), 'reset', () => { void loadSshKeys(true); }, '', false, 11),
        addBtn));
    const nodes = [head, el('div', { class: 'muted', style: 'margin:0;font-size:11.5px' }, tr('profileSshKeyHint'))];
    if (sshKeyState.error) nodes.push(el('div', { class: 'profile-warn' }, tr('profileSshKeyLoadErr', { error: sshKeyState.error })));
    if (sshKeyState.addOpen) {
      const keyInp = el('textarea', { class: 'profile-ssh-textarea', rows: 2, placeholder: tr('profileSshKeyPh') });
      keyInp.value = sshKeyState.keyDraft;
      keyInp.addEventListener('input', () => { sshKeyState.keyDraft = keyInp.value; });
      const noteInp = input('text', sshKeyState.noteDraft, { placeholder: tr('profileSshNotePh') });
      noteInp.addEventListener('input', () => { sshKeyState.noteDraft = noteInp.value; });
      const submitBtn = button(tr('instBtnSave'), safeAction(async () => {
        const pub = keyInp.value.trim();
        const note = noteInp.value.trim();
        if (!validateSshPublicKey(pub)) throw new Error(tr('profileSshKeyInvalid'));
        if (isDebug) {
          const msg = tr('instDebugSkipped', { action: tr('profileSshKeyAdd'), uuid: note || 'ssh-key' });
          await update(st => appendLog(st, Date.now(), msg, 'warn', 'task', { action: 'addSshKey', debugMode: true }));
          pushBubble(msg, 'warn', { skipLog: true });
          sshKeyState.addOpen = false; sshKeyState.keyDraft = ''; sshKeyState.noteDraft = '';
          renderInstancesTab();
          return;
        }
        await api.addSshKey(pub, note, session().account);
        sshKeyState.addOpen = false; sshKeyState.keyDraft = ''; sshKeyState.noteDraft = '';
        pushBubble(tr('profileSshKeyAdded'), 'ok');
        await loadSshKeys(true);
      }), 'primary');
      nodes.push(el('div', { class: 'profile-ssh-form' },
        keyInp,
        el('div', { class: 'profile-ssh-form-row' }, noteInp, submitBtn, button(tr('instBtnCancel'), () => {
          sshKeyState.addOpen = false; renderInstancesTab();
        }))));
    }
    if (!sshKeyState.list.length) {
      nodes.push(el('div', { class: 'muted', style: 'margin:0;font-size:12px' }, sshKeyState.loading ? tr('profileLoading') : tr('profileSshKeyEmpty')));
    } else {
      const rows = sshKeyState.list.map(k => {
        const rawKey = String(k.public_key || '').trim();
        const parts = rawKey.split(/\s+/);
        const preview = parts.length >= 2
          ? `${parts[0]} ${parts[1].slice(0, 14)}…${parts[1].slice(-8)}`
          : `${rawKey.slice(0, 26)}…`;
        return el('div', { class: 'profile-ssh-row' },
          el('div', { class: 'profile-ssh-info' },
            el('strong', {}, k.note || `#${k.id}`),
            el('code', {}, preview)),
          el('div', { class: 'profile-ssh-row-actions' },
            iconButton(tr('instBtnCopy'), 'clipboard', () => { void copySensitiveText(rawKey); }, '', false, 11),
            iconButton(tr('btnRemoveTask'), 'trash3', safeAction(async () => {
              const ok = await openConfirmDialog({
                title: tr('instConfirmTitleDeleteKey'),
                desc: tr('profileSshKeyDeleteConfirm', { note: k.note || `#${k.id}` }),
                confirmText: tr('btnRemoveTask'),
                danger: true
              });
              if (!ok) return;
              if (isDebug) {
                const msg = tr('instDebugSkipped', { action: tr('btnRemoveTask'), uuid: String(k.id) });
                await update(st => appendLog(st, Date.now(), msg, 'warn', 'task', { action: 'deleteSshKey', keyId: k.id, debugMode: true }));
                pushBubble(msg, 'warn', { skipLog: true });
                return;
              }
              await api.deleteSshKey(k.id, session().account);
              pushBubble(tr('profileSshKeyDeleted'), 'ok');
              await loadSshKeys(true);
            }), 'danger', false, 11)));
      });
      nodes.push(el('div', { class: 'profile-ssh-list' }, ...rows));
    }
    return el('section', { class: 'section profile-ssh-section' }, ...nodes);
  }
  async function queueRestartTask(item) {
    const account = session().account;
    if (!account) throw new Error(tr('errLoginFirst'));
    const displayName = item.name || item.uuid;
    const ok = await openConfirmDialog({
      title: tr('instConfirmTitleRestart'),
      desc: tr('instConfirmRestart', { name: displayName, uuid: item.uuid }),
      note: tr('instRestartNote'),
      confirmText: tr('instBtnRestart'),
      danger: true
    });
    if (!ok) return;
    const settings = normalizeSettings(read().settings);
    let sentPowerOff = false;
    if (settings.debugMode) {
      const msg = tr('instDebugSkipped', { action: tr('instBtnRestart'), uuid: item.uuid });
      await update(st => appendLog(st, Date.now(), msg, 'warn', 'task', { uuid: item.uuid, action: 'restart', debugMode: true }));
      pushBubble(msg, 'warn', { skipLog: true });
    } else {
      await api.powerOff(item.uuid, account);
      sentPowerOff = true;
    }
    const existingTask = read().tasks.find(t => t.account === account && t.kind === 'existing' && t.instanceUuid === item.uuid);
    if (existingTask) {
      await update(st => {
        const target = st.tasks.find(t => t.id === existingTask.id);
        if (!target) return;
        target.status = 'active';
        target.startedAt = Date.now();
        target.nextAt = 0;
        target.waitShutdownFirst = true;
        if (sentPowerOff) target.lastAction = { type: 'off', at: Date.now() };
        target.message = tr('msgWaitRestartOff');
      });
    } else {
      const id = uid();
      await update(st => {
        if (st.tasks.some(t => t.account === account && t.kind === 'existing' && t.instanceUuid === item.uuid)) return;
        const taskObj = {
          id, kind: 'existing', name: displayName, account, instanceUuid: item.uuid,
          status: 'active', createdAt: Date.now(), startedAt: Date.now(), nextAt: 0,
          targetRuns: 1, completedRuns: 0, waitShutdownFirst: true,
          ...(sentPowerOff ? { lastAction: { type: 'off', at: Date.now() } } : {}),
          message: tr('msgWaitRestartOff')
        };
        st.tasks.push(taskObj);
        appendLog(st, Date.now(), tr('instActionOkRestart', { uuid: item.uuid }), sentPowerOff ? 'ok' : 'warn', 'task', { taskId: id, kind: 'existing', instanceUuid: item.uuid, restart: true });
      });
    }
    pushBubble(tr('instActionOkRestart', { uuid: item.uuid }), sentPowerOff ? 'ok' : 'warn', { skipLog: true });
    show('tasks');
    loop();
  }
  async function queueExistingStartTask(item) {
    const account = session().account;
    if (!account) throw new Error(tr('errLoginFirst'));
    const existingTask = read().tasks.find(t => t.account === account && t.kind === 'existing' && t.instanceUuid === item.uuid);
    if (existingTask) {
      pushBubble(tr('instTaskAlreadyQueued'), 'neutral', { skipLog: true });
      show('tasks');
      return;
    }
    const displayName = item.name || item.uuid;
    const settings = normalizeSettings(read().settings);
    if (!settings.debugMode) {
      const ok = await openConfirmDialog({
        title: tr('instConfirmTitlePowerOn'),
        desc: tr('instConfirmQueueStart', { name: displayName, uuid: item.uuid }),
        confirmText: tr('instBtnPowerOn')
      });
      if (!ok) return;
    }
    const id = uid();
    await update(s => {
      if (s.tasks.some(t => t.account === account && t.kind === 'existing' && t.instanceUuid === item.uuid)) return;
      const taskObj = {
        id, kind: 'existing', name: displayName, account, instanceUuid: item.uuid,
        status: 'active', createdAt: Date.now(), startedAt: Date.now(), nextAt: 0,
        targetRuns: 1, completedRuns: 0, message: tr('msgWaitStart')
      };
      s.tasks.push(taskObj);
      appendLog(s, Date.now(), tr('logTaskCreated', { name: taskObj.name, kind: tr('kindExisting') }), 'ok', 'task', { taskId: id, kind: 'existing', instanceUuid: item.uuid });
      appendLog(s, Date.now(), tr('logTaskStarted', { name: taskObj.name, runs: 1 }), 'ok', 'task', { taskId: id, targetRuns: 1 });
    });
    pushBubble(tr('instTaskStartedExisting', { name: displayName }), 'ok', { skipLog: true });
    show('tasks');
    loop();
  }
  async function queueCloneTask(rawRow, item, targetFilters) {
    const account = session().account;
    if (!account) throw new Error(tr('errLoginFirst'));
    const existingTask = read().tasks.find(t => t.account === account && t.kind === 'clone' && t.sourceUuid === item.uuid);
    if (existingTask) {
      pushBubble(tr('instTaskAlreadyQueued'), 'neutral', { skipLog: true });
      show('tasks');
      return;
    }
    const id = uid();
    const taskName = tr('taskClonePrefix', { name: item.name || item.uuid });
    await update(s => {
      if (s.tasks.some(t => t.account === account && t.kind === 'clone' && t.sourceUuid === item.uuid)) return;
      const taskObj = {
        id, kind: 'clone', name: taskName, account, sourceUuid: rawRow.uuid, marker: `ADLH-${id}`, targetFilters,
        status: 'active', createdAt: Date.now(), startedAt: Date.now(), nextAt: 0,
        targetRuns: 1, completedRuns: 0, message: tr('msgWaitClone')
      };
      s.tasks.push(taskObj);
      appendLog(s, Date.now(), tr('logTaskCreated', { name: taskObj.name, kind: tr('kindClone') }), 'ok', 'task', { taskId: id, kind: 'clone', sourceUuid: rawRow.uuid, targetFilters });
      appendLog(s, Date.now(), tr('logTaskStarted', { name: taskObj.name, runs: 1 }), 'ok', 'task', { taskId: id, targetRuns: 1 });
    });
    instState.cloneOpenUuid = '';
    instCloneEditor = null;
    instCloneEditorUuid = '';
    pushBubble(tr('instTaskStartedClone', { name: taskName }), 'ok', { skipLog: true });
    show('tasks');
    loop();
  }
  async function copySensitiveText(text) {
    if (!text) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      pushBubble(tr('instCopied'), 'ok', { skipLog: true });
    } catch {
      pushBubble(tr('instCopyFail'), 'error', { skipLog: true });
    }
  }
  async function loadInstancesTab(force = false) {
    const s = session();
    if (!s.token || !s.account) {
      instGeneration++;
      Object.assign(instState, { account: '', loading: false, loaded: false, fetchedAt: 0, error: '', rows: [] });
      renderInstancesTab();
      return;
    }
    if (instState.account !== s.account) {
      instState.expanded.clear();
      instState.revealedCmd.clear();
      instState.revealedPwd.clear();
      instState.renamingUuid = '';
      instState.pwdEditingUuid = '';
      instState.releaseOpenUuid = '';
      instState.cloneOpenUuid = '';
      instState.drawerTabByUuid.clear();
      instState.opsTabByUuid.clear();
      instState.opDrafts.clear();
      instCloneEditor = null;
      instCloneEditorUuid = '';
      instState.rows = [];
      instState.loaded = false;
    }
    if (!force && instState.loading && instState.account === s.account) return;
    if (!force && instState.loaded && instState.account === s.account && Date.now() - instState.fetchedAt < 10_000) {
      renderInstancesTab();
      return;
    }
    const gen = ++instGeneration;
    instState.account = s.account;
    instState.loading = true;
    instState.error = '';
    renderInstancesTab();
    const settingsNow = normalizeSettings(read().settings);
    const shouldFetchRegions = settingsNow.debugMode && settingsNow.debugMockInstances && !instState.mockRegions.length;
    try {
      const [list, regions] = await Promise.all([
        api.instances(s.account),
        shouldFetchRegions ? api.regions(s.account).catch(() => []) : Promise.resolve(instState.mockRegions)
      ]);
      if (gen !== instGeneration || session().account !== s.account) return;
      instState.rows = Array.isArray(list) ? list : [];
      if (Array.isArray(regions) && regions.length) instState.mockRegions = regions;
      instState.loaded = true;
      instState.fetchedAt = Date.now();
    } catch (error) {
      if (gen !== instGeneration || session().account !== s.account) return;
      instState.error = error?.message || String(error);
    } finally {
      if (gen === instGeneration) {
        instState.loading = false;
        renderInstancesTab();
      }
    }
  }
  onInstancesTabEnter = () => {
    if (instState.subTab === 'ssh') {
      stopInstancesPolling();
      if (sshKeyState.account !== session().account || !sshKeyState.loaded) void loadSshKeys(false);
      else renderInstancesTab();
    } else {
      void loadInstancesTab(false);
    }
  };
  async function runInstMutation(actionLabel, uuid, fn, okKey) {
    const settings = normalizeSettings(read().settings);
    if (settings.debugMode) {
      const msg = tr('instDebugSkipped', { action: actionLabel, uuid });
      await update(st => appendLog(st, Date.now(), msg, 'warn', 'task', { uuid, action: actionLabel, debugMode: true }));
      pushBubble(msg, 'warn', { skipLog: true });
      return true;
    }
    await fn();
    const okMsg = tr(okKey, { uuid });
    await update(st => appendLog(st, Date.now(), okMsg, 'ok', 'task', { uuid, action: actionLabel }));
    pushBubble(okMsg, 'ok', { skipLog: true });
    await loadInstancesTab(true);
    return true;
  }
  function usageBarNode(labelText, pct) {
    const hasVal = typeof pct === 'number' && Number.isFinite(pct);
    const width = hasVal ? pct.toFixed(1) : '0';
    const cls = hasVal && pct >= 90 ? ' tone-err' : hasVal && pct >= 75 ? ' tone-warn' : '';
    return el('div', { class: 'inst-usage-item' },
      el('div', { class: 'inst-usage-lbl' }, el('span', {}, labelText), el('strong', {}, hasVal ? `${Math.round(pct)}%` : '—')),
      el('div', { class: 'inst-usage-track' }, el('div', { class: `inst-usage-fill${cls}`, style: `width:${width}%` })));
  }
  function buildInstanceCard(item, rawRow) {
    const displayName = item.name || tr('instNoName');
    const isExpanded = instState.expanded.has(item.uuid);
    const isCloneOpen = instState.cloneOpenUuid === item.uuid;
    const taskList = read().tasks || [];
    const curAcc = session().account;
    const hasStartTask = taskList.some(t => t.account === curAcc && t.kind === 'existing' && t.instanceUuid === item.uuid);
    const hasCloneTask = taskList.some(t => t.account === curAcc && t.kind === 'clone' && t.sourceUuid === item.uuid);
    const statusText = item.isRunning && item.startMode === 'non_gpu'
      ? `${formatInstanceStatus(item.status)} · ${tr('nonGpuMode')}`
      : formatInstanceStatus(item.status);
    const chargeText = item.chargeType === 'payg' ? tr('instChargePayg') : tr('instChargeOther', { type: item.chargeType || '—' });
    const specParts = [`${item.gpuLabel} ×${item.gpuCount}`];
    if (item.cpuLimit != null || item.memLimitGb != null) {
      specParts.push(tr('instSpecMeta', { cpu: item.cpuLimit ?? '—', mem: item.memLimitGb ?? '—', disk: item.dataExpandGb }));
    }
    const card = el('article', { class: `inst-card is-${item.tone}` });
    const titleRow = el('div', { class: 'inst-title-row' },
      el('strong', {}, displayName),
      el('span', { class: `state-badge state-${item.tone}` }, statusText),
      el('span', { class: 'kind-tag' }, chargeText),
      ...(item.isMock ? [el('span', { class: 'profile-badge' }, tr('debugMockInstBadge'))] : []),
      ...(item.hourlyMilli != null ? [el('span', { class: 'inst-price-pill' }, `¥${yuan(item.hourlyMilli)}/h`)] : []),
      ...(hasStartTask ? [el('span', { class: 'profile-badge tone-blue' }, tr('instBadgeStartQueued'))] : []),
      ...(hasCloneTask ? [el('span', { class: 'profile-badge tone-blue' }, tr('instBadgeCloneQueued'))] : []),
      el('span', { class: 'task-id-chip', title: item.uuid }, item.uuid));
    const metaRow = el('div', { class: 'inst-meta-row' },
      ...(item.regionLabel ? [el('span', {}, item.regionLabel)] : []),
      el('span', {}, specParts.join(' · ')),
      ...(item.timedShutdownAt ? [el('span', { class: 'kind-tag' }, tr('instTimedCurrent', { time: item.timedShutdownAt.slice(0, 16) }))] : []),
      ...(item.oomKilled ? [el('span', { class: 'profile-badge' }, tr('instOomWarn'))] : []));
    const actions = el('div', { class: 'inst-actions' });
    if (item.isRunning && item.startMode === 'gpu') {
      actions.append(
        iconButton(tr('instBtnPowerOff'), 'power', safeAction(async () => {
          const ok = await openConfirmDialog({
            title: tr('instConfirmTitlePowerOff'),
            desc: tr('instConfirmPowerOff', { name: displayName, uuid: item.uuid }),
            confirmText: tr('instBtnPowerOff'),
            danger: true
          });
          if (!ok) return;
          await runInstMutation(tr('instBtnPowerOff'), item.uuid, () => api.powerOff(item.uuid, instState.account), 'instActionOkPowerOff');
        }), 'danger', false, 12),
        iconButton(tr('instBtnRestart'), 'repeat', safeAction(() => queueRestartTask(item)), 'inst-btn-ghost', false, 12));
    } else if (hasStartTask) {
      actions.append(iconButton(tr('instBtnViewTask'), 'listTask', () => show('tasks'), 'primary', false, 12));
    } else if (item.isShutdown || (item.isRunning && item.startMode === 'non_gpu')) {
      const startLabel = item.isRunning && item.startMode === 'non_gpu' ? tr('instBtnGpuStart') : tr('instBtnPowerOn');
      actions.append(iconButton(startLabel, 'playFill', safeAction(() => queueExistingStartTask(item)), 'primary', false, 12));
      if (item.isShutdown && item.chargeType === 'payg') {
        actions.append(iconButton(tr('instBtnNonGpuStart'), 'power', safeAction(async () => {
          const ok = await openConfirmDialog({
            title: tr('instConfirmTitleNonGpu'),
            desc: tr('instConfirmNonGpuStart', { name: displayName, uuid: item.uuid }),
            confirmText: tr('instBtnNonGpuStart')
          });
          if (!ok) return;
          await runInstMutation(tr('instBtnNonGpuStart'), item.uuid, () => api.powerOnNonGpu(item.uuid, instState.account), 'instActionOkNonGpuStart');
        }), 'inst-btn-ghost', false, 12));
      }
    } else if (item.isRunning) {
      actions.append(iconButton(tr('instBtnRestart'), 'repeat', safeAction(() => queueRestartTask(item)), 'inst-btn-ghost', false, 12));
    }
    actions.append(
      iconButton(tr('instBtnClone'), 'repeat', () => {
        if (hasCloneTask) { show('tasks'); return; }
        if (isCloneOpen) {
          instState.cloneOpenUuid = '';
        } else {
          instState.cloneOpenUuid = item.uuid;
          instState.cloneUseCustom = false;
          getOrCreateInstCloneEditor(rawRow);
        }
        renderInstancesTab();
      }, isCloneOpen ? 'selected' : 'inst-btn-ghost', false, 12),
      iconButton(tr('instBtnRename'), 'pencilSquare', () => {
        if (instState.renamingUuid === item.uuid) instState.renamingUuid = '';
        else { instState.renamingUuid = item.uuid; instState.renameDraft = item.name; }
        renderInstancesTab();
      }, 'inst-btn-ghost', false, 12),
      iconButton(tr(isExpanded ? 'instBtnCollapse' : 'instBtnDetail'), isExpanded ? 'chevronDown' : 'terminal', () => {
        if (isExpanded) instState.expanded.delete(item.uuid);
        else instState.expanded.add(item.uuid);
        renderInstancesTab();
      }, '', false, 12));
    card.append(el('div', { class: 'inst-head' }, el('div', { class: 'inst-title-col' }, titleRow, metaRow), actions));

    if (isCloneOpen) {
      const editor = getOrCreateInstCloneEditor(rawRow);
      editor.node.hidden = !instState.cloneUseCustom;
      const modePicks = el('div', { class: 'picks', role: 'radiogroup' },
        el('button', { type: 'button', role: 'radio', 'aria-checked': String(!instState.cloneUseCustom), class: !instState.cloneUseCustom ? 'selected' : '',
          onclick: () => {
            instState.cloneUseCustom = false;
            editor.node.hidden = true;
            renderInstancesTab();
          } }, tr('editCloneKeepOpt')),
        el('button', { type: 'button', role: 'radio', 'aria-checked': String(instState.cloneUseCustom), class: instState.cloneUseCustom ? 'selected' : '',
          onclick: () => {
            instState.cloneUseCustom = true;
            editor.node.hidden = false;
            renderInstancesTab();
            if (!editor.isReady()) {
              void editor.loadGpus(null).catch(err => notice(err.message, 'error'));
            }
          } }, tr('editCloneCustomOpt')));
      const clonePanel = el('div', { class: 'inst-drawer' },
        el('div', { class: 'inst-sub-box span-2' },
          el('div', { class: 'inst-sub-head' },
            el('span', { class: 'inst-sub-title' }, biIcon('repeat', 12), el('span', {}, tr('instBtnClone')))),
          el('span', { class: 'muted', style: 'margin:0;font-size:11.5px' }, tr('instCloneTaskHint')),
          modePicks,
          editor.node,
          el('div', { class: 'inst-pwd-form', style: 'justify-content:flex-end' },
            button(tr('instBtnCancel'), () => { instState.cloneOpenUuid = ''; renderInstancesTab(); }),
            iconButton(tr('instCloneCreateRun'), 'playFill', safeAction(async () => {
              const targetFilters = instState.cloneUseCustom ? editor.readFilters() : null;
              await queueCloneTask(rawRow, item, targetFilters);
            }), 'primary', false, 12))));
      card.append(clonePanel);
    }

    if (instState.renamingUuid === item.uuid) {
      const nameInput = input('text', instState.renameDraft, { placeholder: tr('instRenamePh') });
      nameInput.addEventListener('input', () => { instState.renameDraft = nameInput.value; });
      const submitRename = safeAction(async () => {
        const nextName = nameInput.value.trim();
        await runInstMutation(tr('instBtnRename'), item.uuid, () => api.renameInstance(item.uuid, nextName, instState.account), 'instActionOkRename');
        instState.renamingUuid = '';
        renderInstancesTab();
      });
      nameInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); void submitRename(); } });
      card.append(el('div', { class: 'inst-inline-bar' },
        nameInput,
        button(tr('instBtnSave'), submitRename, 'primary'),
        button(tr('instBtnCancel'), () => { instState.renamingUuid = ''; renderInstancesTab(); })));
    }

    if (isExpanded) {
      const cmdRevealed = instState.revealedCmd.has(item.uuid);
      const pwdRevealed = instState.revealedPwd.has(item.uuid);
      const sshBox = el('div', { class: 'inst-sub-box span-2' },
        el('div', { class: 'inst-sub-head' },
          el('span', { class: 'inst-sub-title' }, biIcon('terminal', 12), el('span', {}, tr('instSecSsh'))),
          button(tr('instBtnChangePwd'), () => {
            if (instState.pwdEditingUuid === item.uuid) instState.pwdEditingUuid = '';
            else { instState.pwdEditingUuid = item.uuid; instState.pwdCustomMode = false; instState.pwdDraft = ''; }
            renderInstancesTab();
          })),
        el('div', { class: 'inst-secret-row' },
          el('span', { class: 'field-label', style: 'min-width:58px' }, tr('instSshCmd')),
          el('code', { class: 'inst-secret-val' }, cmdRevealed ? (item.ssh.command || '—') : tr('instPwdHidden')),
          iconButton(tr(cmdRevealed ? 'instBtnHide' : 'instBtnShow'), cmdRevealed ? 'eyeSlash' : 'eye', () => {
            if (cmdRevealed) instState.revealedCmd.delete(item.uuid); else instState.revealedCmd.add(item.uuid);
            renderInstancesTab();
          }, '', false, 11),
          iconButton(tr('instBtnCopy'), 'clipboard', () => { void copySensitiveText(item.ssh.command); }, '', false, 11)),
        el('div', { class: 'inst-secret-row' },
          el('span', { class: 'field-label', style: 'min-width:58px' }, tr('instSshPwd')),
          el('code', { class: 'inst-secret-val' }, pwdRevealed ? (item.ssh.password || '—') : tr('instPwdHidden')),
          iconButton(tr(pwdRevealed ? 'instBtnHide' : 'instBtnShow'), pwdRevealed ? 'eyeSlash' : 'eye', () => {
            if (pwdRevealed) instState.revealedPwd.delete(item.uuid); else instState.revealedPwd.add(item.uuid);
            renderInstancesTab();
          }, '', false, 11),
          iconButton(tr('instBtnCopy'), 'clipboard', () => { void copySensitiveText(item.ssh.password); }, '', false, 11)));
      if (instState.pwdEditingUuid === item.uuid) {
        const modePicks = el('div', { class: 'picks', role: 'radiogroup' },
          el('button', { type: 'button', role: 'radio', 'aria-checked': String(!instState.pwdCustomMode), class: !instState.pwdCustomMode ? 'selected' : '',
            onclick: () => { instState.pwdCustomMode = false; instState.pwdDraft = ''; renderInstancesTab(); } }, tr('instPwdAuto')),
          el('button', { type: 'button', role: 'radio', 'aria-checked': String(instState.pwdCustomMode), class: instState.pwdCustomMode ? 'selected' : '',
            onclick: () => { instState.pwdCustomMode = true; renderInstancesTab(); } }, tr('instPwdCustom')));
        const pwdInp = input('password', instState.pwdDraft, { placeholder: tr('instPwdPh') });
        pwdInp.addEventListener('input', () => { instState.pwdDraft = pwdInp.value; });
        const submitPwd = safeAction(async () => {
          const val = instState.pwdCustomMode ? pwdInp.value : '';
          if (instState.pwdCustomMode && !validateCustomSshPwd(val)) throw new Error(tr('instErrPwdRule'));
          await runInstMutation(tr('instBtnChangePwd'), item.uuid, () => api.setInstanceSshPwd(item.uuid, val, instState.account), 'instActionOkPwd');
          instState.pwdDraft = '';
          instState.pwdEditingUuid = '';
          renderInstancesTab();
        });
        sshBox.append(modePicks, el('div', { class: 'inst-pwd-form' },
          ...(instState.pwdCustomMode ? [pwdInp] : [el('span', { class: 'muted', style: 'flex:1;margin:0' }, tr('instPwdAutoLabel'))]),
          button(tr('instBtnSave'), submitPwd, 'primary'),
          button(tr('instBtnCancel'), () => { instState.pwdDraft = ''; instState.pwdEditingUuid = ''; renderInstancesTab(); })),
          el('span', { class: 'muted', style: 'margin:0;font-size:11px' }, tr('instPwdHint')));
      }

      const svcLinks = [];
      if (item.services.jupyterUrl) svcLinks.push(el('a', { class: 'inst-svc-link', href: item.services.jupyterUrl, target: '_blank', rel: 'noopener noreferrer' }, biIcon('external', 11), 'JupyterLab'));
      if (item.services.autoPanelUrl) svcLinks.push(el('a', { class: 'inst-svc-link', href: item.services.autoPanelUrl, target: '_blank', rel: 'noopener noreferrer' }, biIcon('external', 11), 'AutoPanel'));
      if (item.services.service6006Url) svcLinks.push(el('a', { class: 'inst-svc-link', href: item.services.service6006Url, target: '_blank', rel: 'noopener noreferrer' }, biIcon('external', 11), '6006'));
      if (item.services.service6008Url) svcLinks.push(el('a', { class: 'inst-svc-link', href: item.services.service6008Url, target: '_blank', rel: 'noopener noreferrer' }, biIcon('external', 11), '6008'));
      const svcBox = el('div', { class: 'inst-sub-box' },
        el('div', { class: 'inst-sub-head' }, el('span', { class: 'inst-sub-title' }, biIcon('external', 12), el('span', {}, tr('instSecServices')))),
        svcLinks.length ? el('div', { class: 'inst-service-links' }, ...svcLinks) : el('span', { class: 'muted', style: 'margin:0;font-size:11.5px' }, tr('instNoServices')));

      const curTimedVal = instState.timedDrafts.has(item.uuid)
        ? instState.timedDrafts.get(item.uuid)
        : (item.timedShutdownAt ? item.timedShutdownAt.slice(0, 16).replace(' ', 'T') : '');
      const timedInp = input('datetime-local', curTimedVal, { 'aria-label': tr('instSecTimed') });
      timedInp.addEventListener('input', () => instState.timedDrafts.set(item.uuid, timedInp.value));
      const timedBox = el('div', { class: 'inst-sub-box' },
        el('div', { class: 'inst-sub-head' },
          el('span', { class: 'inst-sub-title' }, biIcon('clock', 12), el('span', {}, tr('instSecTimed'))),
          el('span', { class: 'muted', style: 'margin:0;font-size:11px' }, item.timedShutdownAt ? tr('instTimedCurrent', { time: item.timedShutdownAt.slice(0, 16) }) : tr('instTimedNone'))),
        el('div', { class: 'inst-timed-form' },
          timedInp,
          button(tr('instBtnSetTimed'), safeAction(async () => {
            const formatted = formatTimedShutdownInput(timedInp.value);
            if (!formatted) throw new Error(tr('instErrTimedFormat'));
            await runInstMutation(tr('instSecTimed'), item.uuid, () => api.setTimedShutdown(item.uuid, formatted, instState.account), 'instActionOkTimed');
          }), 'primary'),
          button(tr('instBtnClearTimed'), safeAction(async () => {
            await runInstMutation(tr('instBtnClearTimed'), item.uuid, () => api.setTimedShutdown(item.uuid, null, instState.account), 'instActionOkTimedClear');
            instState.timedDrafts.set(item.uuid, '');
          }))));

      const monBox = el('div', { class: 'inst-sub-box span-2' },
        el('div', { class: 'inst-sub-head' },
          el('span', { class: 'inst-sub-title' }, biIcon('speedometer2', 12), el('span', {}, tr('instSecMonitor'))),
          el('div', { style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap' },
            ...(item.diskHealth ? [el('span', { class: 'muted', style: 'margin:0;font-size:11px' }, `${tr('instDiskHealth')}: ${item.diskHealth}`)] : []),
            iconButton(tr('instBtnRefreshMon'), 'reset', safeAction(async () => {
              if (item.isMock) {
                pushBubble(tr('instMonUpdated', { uuid: item.uuid }), 'ok', { skipLog: true });
                return;
              }
              const data = await api.instanceMonitor(item.uuid, instState.account);
              const idx = instState.rows.findIndex(r => r.uuid === item.uuid);
              if (idx >= 0 && data?.UsageInfo) instState.rows[idx] = { ...instState.rows[idx], usage_info: data.UsageInfo, disk_health_status: data.UsageInfo.disk_health_status || instState.rows[idx].disk_health_status };
              pushBubble(tr('instMonUpdated', { uuid: item.uuid }), 'ok', { skipLog: true });
              renderInstancesTab();
            }), '', false, 11))),
        el('div', { class: 'inst-usage-grid' },
          usageBarNode(tr('instCpu'), item.usage.cpuPct),
          usageBarNode(tr('instMem'), item.usage.memPct),
          usageBarNode(tr('instSysDisk'), item.usage.sysDiskPct),
          usageBarNode(tr('instDataDisk'), item.usage.dataDiskPct)));

      const activeOp = instState.opsTabByUuid.get(item.uuid) || '';
      const opDraft = getOpDraft(item.uuid);
      const opTabList = [
        ['saveImage', 'instOpSaveImage'],
        ['changeImage', 'instOpChangeImage'],
        ['reset', 'instOpReset'],
        ['disk', 'instOpDisk'],
        ['config', 'instOpConfig'],
        ['billing', 'instOpBilling'],
        ['copy', 'instOpCopy']
      ];
      const opsTabs = el('div', { class: 'inst-ops-tabs' }, ...opTabList.map(([opKey, lblKey]) =>
        button(tr(lblKey), () => {
          instState.opsTabByUuid.set(item.uuid, activeOp === opKey ? '' : opKey);
          renderInstancesTab();
        }, activeOp === opKey ? 'selected' : '')));
      const opsBox = el('div', { class: 'inst-sub-box span-2' },
        el('div', { class: 'inst-sub-head' },
          el('span', { class: 'inst-sub-title' }, biIcon('sliders2', 12), el('span', {}, tr('instSecOps')))),
        opsTabs);
      const requireConfirm = (actionLabel, danger = false) => openConfirmDialog({
        title: actionLabel,
        desc: tr('instOpConfirm', { name: displayName, uuid: item.uuid, action: actionLabel }),
        confirmText: actionLabel,
        danger
      });
      if (activeOp === 'saveImage') {
        const nameInp = input('text', opDraft.saveImgName, { placeholder: tr('instSaveImgNamePh'), maxlength: 32, disabled: !item.isShutdown });
        nameInp.addEventListener('input', () => { opDraft.saveImgName = nameInp.value; });
        const saveBtn = button(tr('instBtnSubmit'), safeAction(async () => {
          if (!item.isShutdown) throw new Error(tr('instOpNeedShutdown'));
          const nm = nameInp.value.trim();
          if (!validatePrivateImageName(nm)) throw new Error(tr('instSaveImgErrName'));
          const isDebug = normalizeSettings(read().settings).debugMode;
          if (!isDebug) {
            const check = await api.checkPrivateImageName(nm, instState.account, 0);
            if (check?.existed) throw new Error(tr('instSaveImgExisted'));
          }
          if (!await requireConfirm(tr('instOpSaveImage'))) return;
          await runInstMutation(tr('instOpSaveImage'), item.uuid, () => api.saveInstanceImage(item.uuid, nm, instState.account), 'instActionOkSaveImg');
          opDraft.saveImgName = '';
        }), 'primary');
        saveBtn.disabled = !item.isShutdown;
        if (!item.isShutdown) saveBtn.title = tr('instOpNeedShutdown');
        opsBox.append(el('div', { class: 'inst-ops-panel' },
          el('span', { class: 'muted', style: 'margin:0;font-size:11.5px' }, tr(item.isShutdown ? 'instSaveImgHint' : 'instOpNeedShutdown')),
          el('div', { class: 'inst-ops-row' }, nameInp, saveBtn)));
      } else if (activeOp === 'changeImage') {
        const tPicks = el('div', { class: 'picks' }, ...[
          ['base', 'optImageBase'],
          ['private', 'optImagePrivate'],
          ['community', 'optImageCommunity'],
          ['app', 'optImageApp']
        ].map(([tKey, lKey]) => button(tr(lKey), () => {
          opDraft.changeImgType = tKey;
          opDraft.changeImgSelected = '';
          opDraft.changeImgVersion = '';
          opDraft.changeImgLoaded = false;
          renderInstancesTab();
        }, opDraft.changeImgType === tKey ? 'selected' : '')));
        const loadImgList = safeAction(async () => {
          opDraft.changeImgLoading = true;
          renderInstancesTab();
          try {
            const snap = item.isMock ? buildDebugMockSnapshot(rawRow) : await api.snapshot(item.uuid, instState.account);
            const chip = snap?.image?.chip_corp || 'nvidia';
            const arch = snap?.image?.cpu_arch || 'x86';
            if (opDraft.changeImgType === 'base') {
              const tree = await api.call('/api/v1/image/all', { chip_corp: [chip], cpu_arch: [arch] }, instState.account);
              opDraft.changeImgBaseList = Array.isArray(tree) ? flattenImages(tree) : [];
              opDraft.changeImgSelected = opDraft.changeImgBaseList[0]?.uuid || '';
            } else if (opDraft.changeImgType === 'private') {
              const list = await api.call('/api/v1/image/private/get', { chip_corp: [chip], cpu_arch: [arch] }, instState.account);
              opDraft.changeImgPrivList = (Array.isArray(list) ? list : []).map(i => ({ type: 'private', uuid: i.image_uuid, name: i.name || i.image_uuid }));
              opDraft.changeImgSelected = opDraft.changeImgPrivList[0]?.uuid || '';
            } else {
              const kw = opDraft.changeImgSearch.trim();
              const res = opDraft.changeImgType === 'community'
                ? (kw ? await api.searchCgImages(kw, instState.account, 1, 20) : await api.popularCgImages(instState.account))
                : (kw ? await api.searchCgApps(kw, instState.account, 1, 20) : await api.popularCgApps(instState.account));
              opDraft.changeImgCgList = Array.isArray(res?.list) ? res.list : (Array.isArray(res) ? res : []);
              opDraft.changeImgSelected = opDraft.changeImgCgList[0]?.uuid || '';
              opDraft.changeImgVersion = '';
            }
            opDraft.changeImgLoaded = true;
          } finally {
            opDraft.changeImgLoading = false;
            renderInstancesTab();
          }
        });
        const imgSel = el('select');
        const verSel = el('select');
        const isCg = opDraft.changeImgType === 'community' || opDraft.changeImgType === 'app';
        if (opDraft.changeImgType === 'base') {
          for (const it of opDraft.changeImgBaseList) imgSel.append(el('option', { value: it.uuid }, it.name));
        } else if (opDraft.changeImgType === 'private') {
          for (const it of opDraft.changeImgPrivList) imgSel.append(el('option', { value: it.uuid }, it.name));
        } else {
          for (const it of opDraft.changeImgCgList) imgSel.append(el('option', { value: it.uuid }, opDraft.changeImgType === 'community' ? it.uuid : (it.name || it.uuid)));
        }
        if (opDraft.changeImgSelected) imgSel.value = opDraft.changeImgSelected;
        imgSel.addEventListener('change', () => {
          opDraft.changeImgSelected = imgSel.value;
          opDraft.changeImgVersion = '';
          renderInstancesTab();
        });
        const pickedCg = isCg ? opDraft.changeImgCgList.find(x => x.uuid === opDraft.changeImgSelected) : null;
        if (pickedCg && Array.isArray(pickedCg.version_info)) {
          for (const v of pickedCg.version_info) {
            const vk = opDraft.changeImgType === 'community' ? String(v.version || '') : String(v.id || '');
            const vt = opDraft.changeImgType === 'community' ? `${v.version}${v.cuda_v ? ` · CUDA ${v.cuda_v}` : ''}` : `v${v.image_version || v.id}${v.cuda_v ? ` · CUDA ${v.cuda_v}` : ''}`;
            verSel.append(el('option', { value: vk }, vt));
          }
          if (!opDraft.changeImgVersion && verSel.options[0]) opDraft.changeImgVersion = verSel.options[0].value;
          if (opDraft.changeImgVersion) verSel.value = opDraft.changeImgVersion;
        }
        verSel.addEventListener('change', () => { opDraft.changeImgVersion = verSel.value; });
        const searchInp = input('search', opDraft.changeImgSearch, { placeholder: tr('imgSearchPh') });
        searchInp.addEventListener('input', () => { opDraft.changeImgSearch = searchInp.value; });
        const confirmCb = input('checkbox', '', { checked: opDraft.changeImgConfirm });
        confirmCb.addEventListener('change', () => { opDraft.changeImgConfirm = confirmCb.checked; });
        const submitChangeImg = button(tr('instBtnSubmit'), safeAction(async () => {
          if (!item.isShutdown) throw new Error(tr('instOpNeedShutdown'));
          if (!confirmCb.checked) throw new Error(tr('instErrNeedConfirm'));
          if (!imgSel.value) throw new Error(tr('optImagePick'));
          let imageObj;
          if (opDraft.changeImgType === 'base') imageObj = { type: 'base', uuid: imgSel.value };
          else if (opDraft.changeImgType === 'private') imageObj = { type: 'private', uuid: imgSel.value };
          else if (opDraft.changeImgType === 'community') {
            const hit = opDraft.changeImgCgList.find(x => x.uuid === imgSel.value);
            imageObj = { type: 'community', uuid: hit.uuid, image_id: Number(hit.image_id) || 0 };
          } else {
            const hit = opDraft.changeImgCgList.find(x => x.uuid === imgSel.value);
            const ver = (hit?.version_info || []).find(v => String(v.id || '') === verSel.value) || hit?.version_info?.[0] || {};
            imageObj = { type: 'app', uuid: hit.uuid, image_id: Number(hit.id) || 0, app_name: hit.name || hit.uuid, version_id: Number(ver.id) || 0, version: String(ver.image_version || '') };
          }
          const payload = buildChangeImagePayload(item.uuid, imageObj);
          if (!await requireConfirm(tr('instOpChangeImage'), true)) return;
          await runInstMutation(tr('instOpChangeImage'), item.uuid, async () => {
            await api.changeInstanceImage(payload, instState.account);
            await api.init(item.uuid, instState.account);
          }, 'instActionOkChangeImg');
          opDraft.changeImgConfirm = false;
        }), 'danger');
        submitChangeImg.disabled = !item.isShutdown;
        if (!item.isShutdown) submitChangeImg.title = tr('instOpNeedShutdown');
        opsBox.append(el('div', { class: 'inst-ops-panel' },
          el('span', { class: 'muted', style: 'margin:0;font-size:11.5px' }, tr(item.isShutdown ? 'instChangeImgWarn' : 'instOpNeedShutdown')),
          tPicks,
          el('div', { class: 'inst-ops-row' },
            ...(isCg ? [searchInp] : []),
            button(tr(opDraft.changeImgLoading ? 'rankRefreshing' : 'instBtnLoadList'), loadImgList)),
          ...(opDraft.changeImgLoaded ? [el('div', { class: 'inst-ops-row' }, imgSel, ...(isCg ? [verSel] : []))] : []),
          el('div', { class: 'inst-ops-row', style: 'justify-content:space-between' },
            el('label', { class: 'inst-ops-check' }, confirmCb, tr('instChangeImgConfirmLabel')),
            submitChangeImg)));
      } else if (activeOp === 'reset') {
        const confirmCb = input('checkbox', '', { checked: opDraft.resetConfirm });
        confirmCb.addEventListener('change', () => { opDraft.resetConfirm = confirmCb.checked; });
        const resetBtn = button(tr('instOpReset'), safeAction(async () => {
          if (!item.isShutdown) throw new Error(tr('instOpNeedShutdown'));
          if (!confirmCb.checked) throw new Error(tr('instErrNeedConfirm'));
          if (!await requireConfirm(tr('instOpReset'), true)) return;
          await runInstMutation(tr('instOpReset'), item.uuid, () => api.init(item.uuid, instState.account), 'instActionOkReset');
          opDraft.resetConfirm = false;
        }), 'danger');
        resetBtn.disabled = !item.isShutdown;
        if (!item.isShutdown) resetBtn.title = tr('instOpNeedShutdown');
        opsBox.append(el('div', { class: 'inst-ops-panel' },
          el('span', { class: 'muted', style: 'margin:0;font-size:11.5px' }, tr(item.isShutdown ? 'instResetWarn' : 'instOpNeedShutdown')),
          el('div', { class: 'inst-ops-row', style: 'justify-content:space-between' },
            el('label', { class: 'inst-ops-check' }, confirmCb, tr('instResetConfirmLabel')),
            resetBtn)));
      } else if (activeOp === 'disk') {
        const modePicks = el('div', { class: 'picks' },
          button(tr('instDiskExpand'), () => { opDraft.diskMode = 'expand'; opDraft.diskPreview = null; renderInstancesTab(); }, opDraft.diskMode === 'expand' ? 'selected' : ''),
          button(tr('instDiskReduce'), () => { opDraft.diskMode = 'reduce'; opDraft.diskPreview = null; renderInstancesTab(); }, opDraft.diskMode === 'reduce' ? 'selected' : ''));
        const sizeInp = input('number', opDraft.diskSizeGb, { min: 1, step: 1, 'aria-label': tr('instDiskSizeLbl') });
        sizeInp.addEventListener('input', () => { opDraft.diskSizeGb = sizeInp.value; opDraft.diskPreview = null; });
        const buildDiskBody = (isPreview = false) => {
          const gb = Number(sizeInp.value);
          if (!Number.isInteger(gb) || gb < 1) throw new Error(tr('instDiskErrSize'));
          const bytes = gb * GiB;
          const curExpand = item.dataExpandGb * GiB;
          const expandBytes = isPreview
            ? (opDraft.diskMode === 'expand' ? curExpand + bytes : Math.max(0, curExpand - bytes))
            : bytes;
          return {
            change_size: bytes,
            data_disk_expand_size: expandBytes,
            instance_uuid: item.uuid,
            machine_id: item.machineId,
            opt_type: opDraft.diskMode === 'expand' ? 'data_disk_expand' : 'data_disk_reduce'
          };
        };
        const previewBtn = button(tr('instDiskPreviewBtn'), safeAction(async () => {
          const body = buildDiskBody(true);
          if (item.isMock) {
            opDraft.diskPreview = '0.00';
            renderInstancesTab();
            return;
          }
          const data = await api.previewDataDiskChange(body, instState.account);
          const milli = Number(data?.data_disk_deal_daily_price ?? data?.price ?? data?.total_price ?? 0);
          opDraft.diskPreview = yuan(Number.isFinite(milli) ? milli : 0);
          renderInstancesTab();
        }));
        const submitDisk = button(tr('instBtnSubmit'), safeAction(async () => {
          const body = buildDiskBody(false);
          if (!await requireConfirm(tr('instOpDisk'))) return;
          await runInstMutation(tr('instOpDisk'), item.uuid, () => api.changeDataDisk(body, instState.account), 'instActionOkDisk');
        }), 'primary');
        opsBox.append(el('div', { class: 'inst-ops-panel' },
          el('span', { class: 'muted', style: 'margin:0;font-size:11.5px' }, tr('instDiskHint')),
          modePicks,
          el('div', { class: 'inst-ops-row' }, sizeInp, previewBtn, submitDisk),
          ...(opDraft.diskPreview != null ? [el('span', { class: 'muted', style: 'margin:0;font-size:11.5px' }, tr('instDiskPreviewText', { price: opDraft.diskPreview }))] : [])));
      } else if (activeOp === 'config') {
        const gpuSel = el('select', { 'aria-label': tr('instConfigGpuLbl') });
        for (let n = 1; n <= 8; n++) {
          if (n === item.gpuCount) continue;
          gpuSel.append(el('option', { value: String(n) }, `${n} GPU`));
        }
        if (opDraft.configGpuNum && [...gpuSel.options].some(o => o.value === opDraft.configGpuNum)) gpuSel.value = opDraft.configGpuNum;
        else if (gpuSel.options[0]) opDraft.configGpuNum = gpuSel.options[0].value;
        gpuSel.addEventListener('change', () => { opDraft.configGpuNum = gpuSel.value; });
        const submitCfg = button(tr('instBtnSubmit'), safeAction(async () => {
          if (item.chargeType !== 'payg') throw new Error(tr('instOpNeedPayg'));
          if (!item.isShutdown) throw new Error(tr('instOpNeedShutdown'));
          const targetNum = Number(gpuSel.value);
          const operate_type = targetNum > item.gpuCount ? 'improve_configuration' : 'reduce_configuration';
          if (!await requireConfirm(tr('instOpConfig'))) return;
          await runInstMutation(tr('instOpConfig'), item.uuid, () => api.changeInstanceConfig({
            operate_type, gpu_num: targetNum, instance_uuid: item.uuid, coupon_id_list: []
          }, instState.account), 'instActionOkConfig');
        }), 'primary');
        const cfgAllowed = item.chargeType === 'payg' && item.isShutdown;
        submitCfg.disabled = !cfgAllowed;
        gpuSel.disabled = !cfgAllowed;
        if (!cfgAllowed) submitCfg.title = tr(item.chargeType !== 'payg' ? 'instOpNeedPayg' : 'instOpNeedShutdown');
        opsBox.append(el('div', { class: 'inst-ops-panel' },
          el('span', { class: 'muted', style: 'margin:0;font-size:11.5px' }, tr(item.chargeType !== 'payg' ? 'instOpNeedPayg' : item.isShutdown ? 'instConfigHint' : 'instOpNeedShutdown')),
          el('div', { class: 'inst-ops-row' }, gpuSel, submitCfg)));
      } else if (activeOp === 'billing') {
        if (item.chargeType === 'payg') {
          const typeSel = el('select', {},
            el('option', { value: 'daily' }, tr('instBillTypeDay')),
            el('option', { value: 'weekly' }, tr('instBillTypeWeek')),
            el('option', { value: 'monthly' }, tr('instBillTypeMonth')));
          typeSel.value = opDraft.billType;
          typeSel.addEventListener('change', () => { opDraft.billType = typeSel.value; });
          const durInp = input('number', opDraft.billDuration, { min: 1, max: 12, step: 1, 'aria-label': tr('instBillDurationLbl') });
          durInp.addEventListener('input', () => { opDraft.billDuration = durInp.value; });
          const submitBill = button(tr('instBillToPrepay'), safeAction(async () => {
            if (item.timedShutdownAt) throw new Error(tr('instBillTimedWarn'));
            if (!await requireConfirm(tr('instBillToPrepay'))) return;
            await runInstMutation(tr('instBillToPrepay'), item.uuid, () => api.changeInstanceToPrepay(item.uuid, typeSel.value, Number(durInp.value) || 1, instState.account), 'instActionOkBilling');
          }), 'primary');
          opsBox.append(el('div', { class: 'inst-ops-panel' },
            ...(item.timedShutdownAt ? [el('span', { class: 'muted', style: 'margin:0;font-size:11.5px' }, tr('instBillTimedWarn'))] : []),
            el('div', { class: 'inst-ops-row' }, typeSel, durInp, submitBill)));
        } else {
          const checkBtn = button(tr('instBillCheckBtn'), safeAction(async () => {
            if (item.isMock) { opDraft.billPaygPreview = { balance: '0.00', voucher: '0.00' }; renderInstancesTab(); return; }
            await api.checkChangeToPayg(item.uuid, instState.account);
            const prev = await api.previewChangeToPayg(item.uuid, instState.account);
            const refundSum = Array.isArray(prev?.refund_list)
              ? prev.refund_list.reduce((acc, r) => acc + (Number(r?.refund_asset) || 0), 0)
              : Number(prev?.refund_asset ?? prev?.refund_balance ?? prev?.total_refund_balance ?? 0);
            opDraft.billPaygPreview = {
              balance: yuan(refundSum),
              voucher: yuan(Number(prev?.total_pay_by_voucher ?? prev?.pay_by_voucher ?? prev?.refund_voucher ?? 0))
            };
            renderInstancesTab();
          }));
          const submitPayg = button(tr('instBillToPayg'), safeAction(async () => {
            if (!await requireConfirm(tr('instBillToPayg'))) return;
            await runInstMutation(tr('instBillToPayg'), item.uuid, () => api.changeInstanceToPayg(item.uuid, instState.account), 'instActionOkBilling');
          }), 'primary');
          opsBox.append(el('div', { class: 'inst-ops-panel' },
            el('div', { class: 'inst-ops-row' }, checkBtn, submitPayg),
            ...(opDraft.billPaygPreview ? [el('span', { class: 'muted', style: 'margin:0;font-size:11.5px' }, tr('instBillPreviewOk', opDraft.billPaygPreview))] : [])));
        }
      } else if (activeOp === 'copy') {
        const loadTargets = safeAction(async () => {
          if (item.isMock) {
            opDraft.copyTargets = [];
            opDraft.copyTargetsLoaded = true;
            renderInstancesTab();
            return;
          }
          const data = await api.listFileTransferTargets([item.regionSign], false, instState.account);
          opDraft.copyTargets = (Array.isArray(data) ? data : []).filter(t => t.uuid !== item.uuid);
          opDraft.copyTargetsLoaded = true;
          opDraft.copyTargetUuid = opDraft.copyTargets[0]?.uuid || '';
          renderInstancesTab();
        });
        const targetSel = el('select', { 'aria-label': tr('instCopyTargetLbl') });
        if (!opDraft.copyTargets.length) targetSel.append(el('option', { value: '' }, tr('instCopyNoTargets')));
        else for (const t of opDraft.copyTargets) targetSel.append(el('option', { value: t.uuid }, t.name ? `${t.name} (${t.uuid})` : t.uuid));
        if (opDraft.copyTargetUuid) targetSel.value = opDraft.copyTargetUuid;
        targetSel.addEventListener('change', () => { opDraft.copyTargetUuid = targetSel.value; });
        const pathInp = input('text', opDraft.copySrcPath, { placeholder: tr('instCopyPathPh') });
        pathInp.addEventListener('input', () => { opDraft.copySrcPath = pathInp.value; });
        const sparseCb = input('checkbox', '', { checked: opDraft.copySparse });
        sparseCb.addEventListener('change', () => { opDraft.copySparse = sparseCb.checked; });
        const startCopyBtn = button(tr('instCopyStartBtn'), safeAction(async () => {
          if (!targetSel.value) throw new Error(tr('instCopyErrTarget'));
          const paths = buildFileTransferPaths(pathInp.value);
          if (!paths) throw new Error(tr('instCopyErrPath'));
          if (!await requireConfirm(tr('instCopyStartBtn'))) return;
          await runInstMutation(tr('instCopyStartBtn'), item.uuid, () => api.startFileTransfer({
            src_instance_uuid: item.uuid,
            dst_instance_uuid: targetSel.value,
            src_path: paths.srcPath,
            dst_path: paths.dstPath,
            is_transfer_diff: false,
            ft_sparse: Boolean(sparseCb.checked)
          }, instState.account), 'instActionOkCopy');
        }), 'primary');
        const cancelCopyBtn = button(tr('instCopyCancelBtn'), safeAction(async () => {
          if (!targetSel.value) throw new Error(tr('instCopyErrTarget'));
          await runInstMutation(tr('instCopyCancelBtn'), item.uuid, () => api.cancelFileTransfer(item.uuid, targetSel.value, instState.account), 'instActionOkCopyCancel');
        }));
        opsBox.append(el('div', { class: 'inst-ops-panel' },
          el('div', { class: 'inst-ops-row' }, button(tr('instBtnLoadList'), loadTargets), ...(opDraft.copyTargetsLoaded ? [targetSel] : [])),
          el('div', { class: 'inst-ops-row' }, pathInp),
          el('div', { class: 'inst-ops-row', style: 'justify-content:space-between' },
            el('label', { class: 'inst-ops-check' }, sparseCb, tr('instCopySparse')),
            el('div', { style: 'display:flex;gap:6px' }, cancelCopyBtn, startCopyBtn))));
      }

      const dangerOpen = instState.releaseOpenUuid === item.uuid;
      const dangerBox = el('div', { class: 'inst-sub-box span-2 is-danger' },
        el('div', { class: 'inst-sub-head' },
          el('span', { class: 'inst-sub-title' }, biIcon('trash3', 12), el('span', {}, tr('instSecDanger'))),
          button(tr(dangerOpen ? 'instBtnCancel' : 'instBtnRelease'), () => {
            if (dangerOpen) { instState.releaseOpenUuid = ''; instState.releaseConfirmDraft = ''; }
            else { instState.releaseOpenUuid = item.uuid; instState.releaseConfirmDraft = ''; }
            renderInstancesTab();
          }, dangerOpen ? '' : 'danger')));
      if (dangerOpen) {
        const confirmInp = input('text', instState.releaseConfirmDraft, { placeholder: tr('instDangerPh', { uuid: item.uuid }) });
        const confirmBtn = button(tr('instBtnReleaseConfirm'), safeAction(async () => {
          if (confirmInp.value.trim() !== item.uuid) throw new Error(tr('instErrReleaseMismatch'));
          await runInstMutation(tr('instBtnRelease'), item.uuid, () => api.releaseInstance(item.uuid, instState.account), 'instActionOkRelease');
          instState.releaseOpenUuid = '';
          instState.releaseConfirmDraft = '';
        }), 'danger');
        confirmBtn.disabled = confirmInp.value.trim() !== item.uuid;
        confirmInp.addEventListener('input', () => {
          instState.releaseConfirmDraft = confirmInp.value;
          confirmBtn.disabled = confirmInp.value.trim() !== item.uuid;
        });
        dangerBox.append(
          el('span', { class: 'muted', style: 'margin:0;font-size:11.5px' }, tr('instDangerDesc')),
          el('div', { class: 'inst-release-form' }, confirmInp, confirmBtn));
      }

      const activeDrawerTab = instState.drawerTabByUuid.get(item.uuid) || 'connect';
      const drawerTabBar = el('div', { class: 'inst-drawer-tabs', role: 'tablist' }, ...[
        ['connect', 'instDrawerConnect'],
        ['monitor', 'instDrawerMonitor'],
        ['ops', 'instDrawerOps']
      ].map(([dtKey, lblKey]) =>
        el('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': String(activeDrawerTab === dtKey),
          class: activeDrawerTab === dtKey ? 'selected' : '',
          onclick: () => {
            if (activeDrawerTab === dtKey) return;
            instState.drawerTabByUuid.set(item.uuid, dtKey);
            renderInstancesTab();
          }
        }, tr(lblKey))));
      const drawerContent = activeDrawerTab === 'monitor'
        ? el('div', { class: 'inst-detail-grid' }, monBox, timedBox.classList.add('span-2') || timedBox)
        : activeDrawerTab === 'ops'
          ? el('div', { class: 'inst-detail-grid' }, opsBox, dangerBox)
          : el('div', { class: 'inst-detail-grid' }, sshBox, svcBox.classList.add('span-2') || svcBox);
      card.append(el('div', { class: 'inst-drawer' }, drawerTabBar, drawerContent));
    }
    return card;
  }
  function renderInstancesTab() {
    const s = session();
    if (!s.token || !s.account) {
      stopInstancesPolling();
      views.instances.replaceChildren(el('div', { class: 'profile-empty', style: 'grid-template-columns:1fr;text-align:center' },
        el('div', { class: 'profile-empty-info', style: 'align-items:center;text-align:center' },
          biIcon('hdd', 32),
          el('strong', {}, tr('instLoggedOutTitle')),
          el('p', {}, tr('instLoggedOutDesc')),
          el('div', { class: 'profile-empty-actions' },
            iconButton(tr('instGoProfile'), 'personCircle', () => show('profile'), 'primary', false, 13)))));
      return;
    }
    const statusText = instState.loading ? tr('instLoading') :
      instState.fetchedAt ? tr('instUpdatedAt', { time: formatDateTime(instState.fetchedAt).slice(11) }) : '';
    const subTabs = el('div', { class: 'inst-sub-tabs', role: 'tablist' },
      ...[['list', 'instSubInstances', 'hdd'], ['ssh', 'instSubSshKeys', 'key']].map(([val, lblKey, ic]) =>
        el('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': String(instState.subTab === val),
          class: instState.subTab === val ? 'selected' : '',
          onclick: () => {
            if (instState.subTab === val) return;
            instState.subTab = val;
            if (val === 'ssh') {
              stopInstancesPolling();
              if (sshKeyState.account !== s.account || !sshKeyState.loaded) void loadSshKeys(false);
              else renderInstancesTab();
            } else {
              void loadInstancesTab(false);
            }
          }
        }, biIcon(ic, 12), el('span', {}, tr(lblKey)))));
    const subMeta = el('div', { class: 'inst-sub-meta' },
      ...(instState.subTab === 'list' && instAutoPolling ? [el('span', { class: 'inst-auto-badge' }, tr('instAutoRefreshBadge'))] : []),
      ...(instState.subTab === 'list' && statusText ? [el('span', {}, statusText)] : []));
    const subSwitch = el('div', { class: 'inst-sub-bar' }, subTabs, subMeta);
    if (instState.subTab === 'ssh') {
      stopInstancesPolling();
      views.instances.replaceChildren(el('div', { class: 'inst-shell' }, subSwitch, buildSshKeysSection()));
      return;
    }
    const curSettings = normalizeSettings(read().settings);
    const mockRows = curSettings.debugMode && curSettings.debugMockInstances ? buildDebugMockInstances(instState.mockRegions) : [];
    const mergedRows = [...mockRows, ...instState.rows.filter(r => !mockRows.some(m => m.uuid === r.uuid))];
    const items = mergedRows.map(formatInstanceCardData);
    syncInstancesPolling(items);
    const kpi = summarizeInstancesKpi(items);
    const filtered = filterManagedInstances(items, { query: instState.query, status: instState.statusFilter });
    const kpiRow = el('div', { class: 'inst-kpi-grid' },
      el('div', { class: 'rank-kpi-card' }, el('div', { class: 'rank-kpi-val' }, String(kpi.total)), el('div', { class: 'rank-kpi-lbl' }, tr('instKpiTotal'))),
      el('div', { class: 'rank-kpi-card tone-green' }, el('div', { class: 'rank-kpi-val' }, String(kpi.running)), el('div', { class: 'rank-kpi-lbl' }, tr('instKpiRunning'))),
      el('div', { class: 'rank-kpi-card' }, el('div', { class: 'rank-kpi-val' }, String(kpi.shutdown)), el('div', { class: 'rank-kpi-lbl' }, tr('instKpiShutdown'))),
      el('div', { class: 'rank-kpi-card tone-blue' }, el('div', { class: 'rank-kpi-val' }, `¥${yuan(kpi.runningPaygMilli)}/h`), el('div', { class: 'rank-kpi-lbl' }, tr('instKpiHourly'))));

    const prevFocus = views.instances.contains(root.activeElement) && root.activeElement?.dataset?.instSearch === '1';
    const prevPos = prevFocus ? root.activeElement.selectionStart : null;
    const searchInp = input('search', instState.query, { placeholder: tr('instSearchPh'), 'data-inst-search': '1', 'aria-label': tr('instSearchPh') });
    searchInp.addEventListener('input', () => { instState.query = searchInp.value; renderInstancesTab(); });
    const refreshBtn = iconButton(tr(instState.loading ? 'rankRefreshing' : 'instRefresh'), 'reset', () => { void loadInstancesTab(true); }, `inst-refresh-btn${instState.loading ? ' is-loading' : ''}`, false, 12);
    refreshBtn.disabled = instState.loading;
    const filterPills = el('div', { class: 'inst-filters' }, ...[['all', 'instFilterAll'], ['running', 'instFilterRunning'], ['shutdown', 'instFilterShutdown']].map(([val, key]) =>
      button(tr(key), () => { instState.statusFilter = val; renderInstancesTab(); }, instState.statusFilter === val ? 'selected' : '')));
    const controls = el('div', { class: 'inst-controls' },
      el('div', { class: 'inst-search' }, biIcon('search', 13), searchInp),
      filterPills,
      refreshBtn);

    const listNodes = [];
    if (instState.error) listNodes.push(el('div', { class: 'rank-banner tone-err' }, el('span', {}, tr('instErrLoad', { error: instState.error }))));
    if (!filtered.length && !instState.loading) listNodes.push(el('div', { class: 'empty-state' }, tr('instEmpty')));
    const rowMap = new Map(mergedRows.map(r => [String(r.uuid || '').trim(), r]));
    for (const item of filtered) listNodes.push(buildInstanceCard(item, rowMap.get(item.uuid) || { uuid: item.uuid }));

    views.instances.replaceChildren(el('div', { class: 'inst-shell' }, subSwitch, kpiRow, controls, ...listNodes));
    if (prevFocus) {
      searchInp.focus();
      if (prevPos != null) searchInp.setSelectionRange(prevPos, prevPos);
    }
  }
  bindLang(() => { if (activeTab === 'instances') renderInstancesTab(); });
