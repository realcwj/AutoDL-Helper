  const runCountDrafts = new Map();
  let openRunMenuId = null;
  const closeRunMenus = () => {
    openRunMenuId = null;
    for (const m of root.querySelectorAll('.split-menu')) { m.hidden = true; m.classList.remove('up'); }
    for (const b of root.querySelectorAll('.split-caret')) b.setAttribute('aria-expanded', 'false');
    for (const c of root.querySelectorAll('.card.menu-open')) c.classList.remove('menu-open');
  };
  document.addEventListener('click', e => {
    if (!openRunMenuId) return;
    if (e.composedPath().some(n => n?.classList?.contains?.('split-btn'))) return;
    closeRunMenus();
  });
  window.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (isConfirmModalOpen()) { closeConfirmModal(false); return; }
    if (isUpdateModalOpen()) { closeUpdateModal(); return; }
    if (openRunMenuId) { closeRunMenus(); return; }
    if (panelOpen) setPanelOpen(false);
  });
  let taskStatusSnapshot = null, seenEventIds = null;
  function renderTasks() {
    const s = read(), account = session().account;
    syncEditTaskState(s);
    const current = s.tasks.filter(t => t.account === account);
    const count = current.filter(active).length;
    const successCount = current.filter(t => t.status === 'success').length;
    const pausedCount = current.filter(t => t.status === 'idle' || t.status === 'cancelled').length;
    const nextSnapshot = new Map(s.tasks.map(t => [t.id, t.status]));
    const nextEvents = new Set((s.events || []).map(e => e.eventId || `${e.id}:${e.createdAt}`));
    if (taskStatusSnapshot) {
      for (const t of current) {
        if (taskStatusSnapshot.get(t.id) === 'active' && t.status === 'success') pushBubble(tr('bubbleSuccess', { name: t.name }), t.simulated ? 'warn' : 'ok', { skipLog: true });
      }
      if (seenEventIds) {
        for (const ev of s.events || []) {
          const evKey = ev.eventId || `${ev.id}:${ev.createdAt}`;
          if (seenEventIds.has(evKey)) continue;
          const stillListed = s.tasks.some(t => t.id === (ev.taskId || ev.id));
          if (!stillListed) pushBubble(tr('bubbleSuccess', { name: ev.taskName }), ev.simulated ? 'warn' : 'ok', { skipLog: true });
        }
      }
    }
    taskStatusSnapshot = nextSnapshot;
    seenEventIds = nextEvents;
    const loggedIn = !!session().token;
    const dotTone = !loggedIn ? 'err' : count > 0 ? (runner ? 'ok' : 'warn') : 'ok';
    const pillLabel = tr(!loggedIn ? 'pillWaitLogin' : count > 0 ? (runner ? 'pillMonitoring' : 'pillWaitTurn') : 'pillReady');
    launcherDot.className = `fab-dot ${dotTone}`;
    statusPill.className = `status-pill ${dotTone}`;
    statusPillText.textContent = pillLabel;
    debugPill.hidden = !s.settings?.debugMode;
    debugPillText.textContent = tr((s.settings?.debugMockStock || s.settings?.debugMockInstances) ? 'pillDebugMock' : 'pillDebug');
    launcherBadge.textContent = String(count);
    launcherBadge.hidden = count === 0;
    launcher.title = tr('launcherTitle', { name: tr('appName'), count });
    launcher.setAttribute('aria-label', panelOpen ? tr('collapsePanel') : launcher.title);
    statusLine.textContent = !loggedIn ? tr('statusWaitLogin') :
      tr('statusLine', { count, role: tr(runner ? 'roleRunner' : 'roleStandby'), interval: s.settings.intervalSeconds });
    const statsRow = el('div', { class: 'stats' },
      el('div', { class: 'stat-card active' }, el('div', { class: 'stat-val' }, String(count)), el('div', { class: 'stat-label' }, tr('statActive'))),
      el('div', { class: 'stat-card cancelled' }, el('div', { class: 'stat-val' }, String(pausedCount)), el('div', { class: 'stat-label' }, tr('statCancelled'))),
      el('div', { class: 'stat-card success' }, el('div', { class: 'stat-val' }, String(successCount)), el('div', { class: 'stat-label' }, tr('statSuccess'))));
    views.tasks.replaceChildren(statsRow, el('p', { class: 'muted' }, tr('tasksLead')));
    if (!current.length) views.tasks.append(el('div', { class: 'empty-state' }, tr('tasksEmpty')));
    for (const t of current) {
      const reconciling = awaitingReconciliation(t);
      const card = el('article', { class: `card ${t.status}${reconciling ? ' reconciling' : ''}${t.simulated ? ' simulated' : ''}${openRunMenuId === t.id ? ' menu-open' : ''}` });
      const chipKey = reconciling ? 'chipReconciling' : t.simulated ? 'chipSimulated' :
        t.status === 'idle' ? (t.pausedAt ? 'chipPaused' : 'chipIdle') :
        { active: 'chipActive', success: 'chipSuccess', cancelled: 'chipCancelled' }[t.status];
      const kindKey = t.kind === 'clone' ? 'kindClone' : t.kind === 'new' ? 'kindNew' : 'kindExisting';
      const fullTaskId = String(t.id || t.marker || '').replace(/^ADLH-/, '');
      const shortTaskId = fullTaskId.slice(0, 8);
      const idChip = el('span', { class: 'task-id-chip', title: fullTaskId }, `#${shortTaskId}`);
      const heading = el('div', { class: 'card-heading' },
        el('strong', { class: 'card-title' }, t.name),
        el('span', { class: 'kind-tag' }, tr(kindKey)),
        ...(t.targetRuns > 1 ? [el('span', { class: 'kind-tag' }, `${t.completedRuns || 0}/${t.targetRuns}`)] :
          t.runCount > 1 ? [el('span', { class: 'kind-tag' }, tr('taskRunCount', { n: t.runCount }))] : []),
        el('span', { class: 'status-chip' }, tr(chipKey)),
        idChip);
      const btns = el('div', { class: 'task-btns' });
      if (active(t)) {
        btns.append(iconButton(tr('btnPauseTask'), 'pauseFill', safeAction(async () => {
          const res = await update(st => {
            const out = pauseTask(st, t.id);
            if (out) appendLog(st, Date.now(), tr('logTaskPaused', { name: out.name }), out.hadIntent ? 'warn' : 'neutral', 'task', { taskId: t.id, hadIntent: out.hadIntent });
            return out;
          });
          if (res) pushBubble(tr(res.hadIntent ? 'bubblePauseIntent' : 'bubblePause', { name: res.name }), res.hadIntent ? 'warn' : 'neutral', { skipLog: true });
        }), '', false, 12));
      } else {
        const isRestart = t.status === 'success';
        const runTimes = async times => {
          closeRunMenus();
          if (isRestart && ['new', 'clone'].includes(t.kind) && !t.simulated && t.instanceUuid) {
            const ok = await openConfirmDialog({
              title: tr('taskConfirmTitleRestart'),
              desc: tr('confirmRestartNew', { uuid: t.instanceUuid }),
              confirmText: tr('btnRestartTask')
            });
            if (!ok) return;
          }
          const res = await update(st => {
            const out = startTask(st, t.id, undefined, Date.now(), times);
            if (out) appendLog(st, Date.now(), tr('logTaskStarted', { name: out.name, runs: out.targetRuns }), 'ok', 'task', { taskId: t.id, restarting: out.restarting, targetRuns: out.targetRuns });
            return out;
          });
          if (res) {
            pushBubble(tr(res.restarting ? 'bubbleTaskRestarted' : 'bubbleTaskStarted', { name: res.name }), 'ok', { skipLog: true });
            loop();
          }
        };
        const mainBtn = iconButton(tr(isRestart ? 'btnRestartTask' : 'btnStartTask'), isRestart ? 'repeat' : 'playFill',
          safeAction(() => runTimes(null)), 'split-main', false, 12);
        const draftCount = runCountDrafts.has(t.id) ? runCountDrafts.get(t.id) : 2;
        const countInput = el('input', {
          type: 'number', min: 1, max: 99, step: 1, value: String(draftCount),
          'aria-label': tr('runTimesInputAria')
        });
        const syncDraft = next => {
          const clamped = Math.min(99, Math.max(1, Math.round(Number(next) || 2)));
          runCountDrafts.set(t.id, clamped);
          countInput.value = String(clamped);
          return clamped;
        };
        countInput.addEventListener('input', () => {
          const n = Number(countInput.value);
          if (Number.isInteger(n) && n >= 1 && n <= 99) runCountDrafts.set(t.id, n);
        });
        const submitCustomRun = safeAction(async () => {
          const n = Number(String(countInput.value).trim());
          if (!Number.isInteger(n) || n < 1 || n > 99) throw new Error(tr('errInvalidRunCount'));
          runCountDrafts.set(t.id, n);
          await runTimes(n);
        });
        countInput.addEventListener('keydown', e => {
          if (e.key === 'Enter') { e.preventDefault(); void submitCustomRun(); }
        });
        const decBtn = el('button', { type: 'button', 'aria-label': tr('runTimesDecAria'), onclick: () => syncDraft((Number(countInput.value) || 2) - 1) }, biIcon('dashLg', 11));
        const incBtn = el('button', { type: 'button', 'aria-label': tr('runTimesIncAria'), onclick: () => syncDraft((Number(countInput.value) || 2) + 1) }, biIcon('plusLg', 11));
        const goBtn = el('button', { type: 'button', class: 'primary run-go btn-with-icon', role: 'menuitem', onclick: submitCustomRun }, biIcon('playFill', 11), el('span', {}, tr('btnStartTask')));
        const menu = el('div', { class: 'split-menu', role: 'menu', hidden: openRunMenuId !== t.id },
          el('span', { class: 'split-menu-label' }, tr('runTimesLabel')),
          el('div', { class: 'run-stepper' }, decBtn, countInput, incBtn),
          el('span', { class: 'split-menu-label' }, tr('runTimesUnit')),
          goBtn);
        const caretBtn = el('button', {
          type: 'button',
          class: 'split-caret',
          'aria-label': tr('runTimesMenuAria'),
          'aria-haspopup': 'menu',
          'aria-expanded': String(openRunMenuId === t.id),
          onclick: e => {
            e.stopPropagation();
            const willOpen = openRunMenuId !== t.id;
            closeRunMenus();
            if (willOpen) {
              openRunMenuId = t.id;
              menu.hidden = false;
              menu.classList.remove('up');
              card.classList.add('menu-open');
              caretBtn.setAttribute('aria-expanded', 'true');
              const br = panelBody.getBoundingClientRect();
              const mr = menu.getBoundingClientRect();
              if (mr.bottom > br.bottom - 8 && mr.top - br.top > mr.height + 12) menu.classList.add('up');
            }
          }
        }, biIcon('chevronDown', 11));
        mainBtn.disabled = !!t.intent;
        caretBtn.disabled = !!t.intent;
        const splitWrap = el('div', { class: `split-btn${t.intent ? ' is-disabled' : ''}` }, mainBtn, caretBtn, menu);
        if (t.intent) splitWrap.title = tr('errCannotRestartIntent');
        btns.append(splitWrap);
      }
      const editBtn = iconButton(tr('btnEditTask'), 'pencilSquare', safeAction(async () => {
        closeRunMenus();
        await startEditTask(t);
      }), '', false, 12);
      editBtn.disabled = !canEditTask(t);
      if (active(t)) editBtn.title = tr('errEditRunning');
      else if (t.intent) editBtn.title = tr('errEditIntent');
      btns.append(editBtn);
      const remove = iconButton(tr('btnRemoveTask'), 'trash3', safeAction(async () => {
        await update(st => {
          removeTask(st, t.id);
          appendLog(st, Date.now(), tr('logTaskRemoved', { name: t.name }), 'neutral', 'task', { taskId: t.id });
        });
        pushBubble(tr('bubbleRemoved', { name: t.name }), 'neutral', { skipLog: true });
      }), 'danger', false, 12);
      remove.disabled = !canRemoveTask(t);
      if (active(t)) remove.title = tr('errDeleteRunning');
      else if (t.intent) remove.title = tr('errCannotRemove');
      btns.append(remove);
      const actions = el('div', { class: 'card-head' }, heading, btns);
      const specBox = (iconName, labelKey, span2, ...content) =>
        el('div', { class: `spec-box${span2 ? ' span-2' : ''}` },
          el('div', { class: 'spec-label' }, biIcon(iconName, 11), el('span', {}, tr(labelKey))),
          ...content);
      const flowChips = (items, qty = null) => {
        const row = el('div', { class: 'spec-chips' });
        const hasQty = qty != null && qty > 0;
        items.forEach((name, i) => {
          row.append(el('span', { class: `spec-chip${hasQty ? ' has-qty' : ''}` },
            el('span', { class: 'spec-chip-idx' }, String(i + 1)),
            el('span', {}, name),
            ...(hasQty ? [el('span', { class: 'spec-chip-qty' }, `×${qty}`)] : [])));
        });
        return row;
      };
      const kvPair = (k, v) => el('span', { class: 'spec-kv' }, el('em', {}, k), el('strong', {}, v));
      const specGrid = el('div', { class: 'task-spec-grid' });
      if (t.kind === 'new') {
        const c = t.config;
        specGrid.append(
          specBox('cpu', 'specGpu', false, flowChips(c.gpus, c.gpuCount)),
          specBox('geoAlt', 'specRegion', false, flowChips(c.regions.map(r => r.name))),
          specBox('disc', 'specImage', true, el('div', { class: 'spec-val' }, c.image?.name || '')));
        const diskKvs = [
          kvPair(tr('specExpand'), `${c.expandGb} GB`),
          kvPair(tr('specMaxExpand'), `≥ ${c.minExpandGb} GB`)
        ];
        if (c.minMemoryGb > 0) diskKvs.push(kvPair(tr('specRam'), `≥ ${c.minMemoryGb} GB`));
        if (c.minCpuCores > 0) diskKvs.push(kvPair(tr('specCpu'), `≥ ${c.minCpuCores}${tr('specCoreUnit')}`));
        if (c.minCpuPerGpu > 0) diskKvs.push(kvPair(tr('specCpuPer'), `≥ ${c.minCpuPerGpu}${tr('specCoreUnit')}`));
        const { min, max } = priceRange(c);
        const priceText = (min || max) ? `¥${min}–${max || tr('priceNoLimit')}/h` : tr('optDriverAny');
        const driverText = c.driver?.mode === 'minimum' ? `≥ ${c.driver.value}` :
          c.driver?.mode === 'exact' ? c.driver.value : tr('optDriverAny');
        specGrid.append(
          specBox('hdd', 'specDiskHw', false, el('div', { class: 'spec-kv-list' }, ...diskKvs)),
          specBox('tag', 'specPriceDriver', false, el('div', { class: 'spec-kv-list' },
            kvPair(tr('specPrice'), priceText),
            kvPair(tr('specDriver'), driverText))));
      } else if (t.kind === 'clone') {
        specGrid.append(
          specBox('hdd', 'specCloneSrc', false,
            el('div', { class: 'spec-val mono' }, t.sourceUuid),
            el('div', { class: 'spec-sub' }, tr('specCloneHint'))),
          specBox('cpu', 'specCloneTarget', false,
            t.targetFilters
              ? el('div', {},
                  flowChips(t.targetFilters.gpus, t.targetFilters.gpuCount),
                  ...(t.targetFilters.minMemoryGb ? [el('div', { class: 'spec-sub' }, `${tr('specRam')} ≥ ${t.targetFilters.minMemoryGb} GB`)] : []))
              : el('div', { class: 'spec-val' }, tr('metaCloneKeep'))));
      } else if (t.instanceUuid) {
        specGrid.append(
          specBox('power', 'specTargetInst', true,
            el('div', { class: 'spec-val mono' }, t.instanceUuid),
            el('div', { class: 'spec-sub' }, tr('specExistingHint'))));
      }
      if (t.quote) {
        const qCount = Math.max(1, Number(t.config?.gpuCount) || 1);
        specGrid.append(specBox('tag', 'specQuote', true, el('div', { class: 'spec-kv-list' },
          kvPair(tr('specQuotePer'), `¥${yuan(t.quote.gpuHourlyMilli / qCount)}/h`),
          kvPair(tr('specQuoteTotal'), `¥${yuan(t.quote.gpuHourlyMilli)}/h`),
          kvPair(tr('specQuoteDisk'), `¥${yuan(t.quote.diskDailyMilli)}/d`))));
      }
      if (t.kind !== 'existing' && t.instanceUuid) {
        specGrid.append(specBox('cpu', 'specResultInst', true, el('div', { class: 'spec-val mono' }, t.instanceUuid)));
      }
      const event = [...s.events].reverse().find(e => (e.taskId || e.id) === t.id);
      const statusText = t.message || (t.status === 'idle' ? '' : tr('msgWaitFirstCheck'));
      const showBubble = Boolean(statusText) && !(t.status === 'idle' && !t.intent && !t.pausedAt);
      card.append(actions,
        ...(showBubble ? [el('div', { class: 'task-status-bubble' }, statusText)] : []),
        ...(specGrid.children.length ? [specGrid] : []),
        ...(event?.error ? [el('div', { class: 'task-error-note' }, tr('metaEventRetry', { error: event.error }))] : []));
      if (t.intent && Date.now() - t.intent.at > 120_000) {
        card.append(el('div', { class: 'task-actions-footer' }, button(tr(active(t) ? 'btnReconcileRetry' : 'btnReconcileDone'), safeAction(async () => {
          const ok = await openConfirmDialog({
            title: tr('taskConfirmTitleReconcile'),
            desc: tr(active(t) ? 'confirmReconcileActive' : 'confirmReconcileCancel', { marker: t.marker }),
            confirmText: tr('confirmOk'),
            danger: true
          });
          if (!ok) return;
          await update(s => { const task = s.tasks.find(x => x.id === t.id); if (task && !task.instanceUuid && task.intent?.at === t.intent.at) {
            task.intent = null; task.nextAt = 0; task.message = tr(active(task) ? 'msgReconcileClearedActive' : task.status === 'cancelled' ? 'msgReconcileClearedCancel' : 'msgPausedByUser');
          } });
          pushBubble(tr('bubbleClearedIntent', { name: t.name }), 'neutral');
        }))));
      }
      views.tasks.append(card);
    }
    const foreign = s.tasks.filter(t => t.account !== account && active(t)).length;
    if (foreign) views.tasks.append(el('p', { class: 'muted' }, tr('foreignTasks', { count: foreign })));
    if (activeTab === 'logs') renderLogs();
    if (activeTab === 'profile') renderProfile();
  }
