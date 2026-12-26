  let instGeneration = 0;
  const instState = {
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
    cloneUseCustom: false
  };
  let instCloneEditor = null, instCloneEditorUuid = '';
  function getOrCreateInstCloneEditor(rawRow) {
    if (!instCloneEditor || instCloneEditorUuid !== rawRow.uuid) {
      instCloneEditor = createCloneFilterEditor(`inst-clone-${rawRow.uuid}`, () => [rawRow], () => instState.cloneOpenUuid === rawRow.uuid && instState.cloneUseCustom);
      instCloneEditorUuid = rawRow.uuid;
    }
    return instCloneEditor;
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
    if (!settings.debugMode && !window.confirm(tr('instConfirmQueueStart', { name: displayName, uuid: item.uuid }))) return;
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
  onInstancesTabEnter = () => { void loadInstancesTab(false); };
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
      actions.append(iconButton(tr('instBtnPowerOff'), 'power', safeAction(async () => {
        if (!window.confirm(tr('instConfirmPowerOff', { name: displayName, uuid: item.uuid }))) return;
        await runInstMutation(tr('instBtnPowerOff'), item.uuid, () => api.powerOff(item.uuid, instState.account), 'instActionOkPowerOff');
      }), 'danger', false, 12));
    } else if (hasStartTask) {
      actions.append(iconButton(tr('instBtnViewTask'), 'listTask', () => show('tasks'), 'primary', false, 12));
    } else if (item.isShutdown || (item.isRunning && item.startMode === 'non_gpu')) {
      const startLabel = item.isRunning && item.startMode === 'non_gpu' ? tr('instBtnGpuStart') : tr('instBtnPowerOn');
      actions.append(iconButton(startLabel, 'playFill', safeAction(() => queueExistingStartTask(item)), 'primary', false, 12));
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
      }, isCloneOpen ? 'selected' : '', false, 12),
      iconButton(tr('instBtnRename'), 'pencilSquare', () => {
        if (instState.renamingUuid === item.uuid) instState.renamingUuid = '';
        else { instState.renamingUuid = item.uuid; instState.renameDraft = item.name; }
        renderInstancesTab();
      }, '', false, 12),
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
            await runInstMutation(tr('instBtnClearTimed'), item.uuid, () => api.setTimedShutdown(item.uuid, '', instState.account), 'instActionOkTimedClear');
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

      card.append(el('div', { class: 'inst-drawer' }, el('div', { class: 'inst-detail-grid' }, sshBox, svcBox, timedBox, monBox, dangerBox)));
    }
    return card;
  }
  function renderInstancesTab() {
    const s = session();
    if (!s.token || !s.account) {
      views.instances.replaceChildren(el('div', { class: 'profile-empty', style: 'grid-template-columns:1fr;text-align:center' },
        el('div', { class: 'profile-empty-info', style: 'align-items:center;text-align:center' },
          biIcon('hdd', 32),
          el('strong', {}, tr('instLoggedOutTitle')),
          el('p', {}, tr('instLoggedOutDesc')),
          el('div', { class: 'profile-empty-actions' },
            iconButton(tr('instGoProfile'), 'personCircle', () => show('profile'), 'primary', false, 13)))));
      return;
    }
    const curSettings = normalizeSettings(read().settings);
    const mockRows = curSettings.debugMode && curSettings.debugMockInstances ? buildDebugMockInstances(instState.mockRegions) : [];
    const mergedRows = [...mockRows, ...instState.rows.filter(r => !mockRows.some(m => m.uuid === r.uuid))];
    const items = mergedRows.map(formatInstanceCardData);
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
    const statusText = instState.loading ? tr('instLoading') :
      instState.fetchedAt ? tr('instUpdatedAt', { time: formatDateTime(instState.fetchedAt).slice(11) }) : '';
    const controls = el('div', { class: 'inst-controls' },
      el('div', { class: 'inst-bar-top' }, el('div', { class: 'inst-search' }, biIcon('search', 13), searchInp), refreshBtn),
      el('div', { class: 'inst-bar-sub' }, filterPills, el('span', { class: 'muted', style: 'margin:0;font-size:11.5px' }, statusText)));

    const listNodes = [];
    if (instState.error) listNodes.push(el('div', { class: 'rank-banner tone-err' }, el('span', {}, tr('instErrLoad', { error: instState.error }))));
    if (!filtered.length && !instState.loading) listNodes.push(el('div', { class: 'empty-state' }, tr('instEmpty')));
    const rowMap = new Map(mergedRows.map(r => [String(r.uuid || '').trim(), r]));
    for (const item of filtered) listNodes.push(buildInstanceCard(item, rowMap.get(item.uuid) || { uuid: item.uuid }));

    views.instances.replaceChildren(el('div', { class: 'inst-shell' }, kpiRow, controls, ...listNodes));
    if (prevFocus) {
      searchInp.focus();
      if (prevPos != null) searchInp.setSelectionRange(prevPos, prevPos);
    }
  }
  bindLang(() => { if (activeTab === 'instances') renderInstancesTab(); });
