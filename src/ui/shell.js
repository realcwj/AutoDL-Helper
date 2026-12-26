  const uiRoot = el('div', { class: IS_WEB ? 'root is-web open' : 'root' });
  const chatStack = el('div', { class: 'chat-stack' });
  const noticeLayer = el('div', { class: 'notice-layer' });
  const panel = el('section', { class: 'panel', role: 'dialog', hidden: true });
  const panelBody = el('div', { class: 'panel-body' });
  const syncScrollEdge = () => {
    const t = Math.min(1, Math.max(0, panelBody.scrollTop / 36));
    panel.style.setProperty('--edge-opacity', t.toFixed(3));
  };
  panelBody.addEventListener('scroll', syncScrollEdge, { passive: true });
  bindLang(() => panel.setAttribute('aria-label', tr('appName')));
  const launcherDot = el('span', { class: 'fab-dot' });
  const launcherBadge = el('span', { class: 'fab-badge', hidden: true });
  let panelOpen = false, hideTimer = null, glassSettleTimer = null;
  panel.addEventListener('animationend', e => {
    if (e.target !== panel || e.animationName !== 'panelMacOpen') return;
    clearTimeout(glassSettleTimer);
    if (panelOpen && !panel.hidden && !uiRoot.classList.contains('closing')) updatePanelGlass();
  });
  const launcher = el('button', { type: 'button', class: 'fab launcher', 'aria-expanded': 'false',
    onclick: () => setPanelOpen(!panelOpen) }, svgNode(ICON_SLIDERS), svgNode(ICON_CLOSE), launcherDot, launcherBadge);
  function setPanelOpen(nextOpen) {
    clearTimeout(hideTimer);
    clearTimeout(glassSettleTimer);
    panelOpen = Boolean(nextOpen);
    launcher.setAttribute('aria-expanded', String(panelOpen));
    launcher.setAttribute('aria-label', panelOpen ? tr('collapsePanel') : launcher.title);
    if (panelOpen) {
      panel.hidden = false;
      uiRoot.classList.remove('closing');
      // 展开动画期间暂用轻量 CSS 模糊，待缩放结束再启用完整 SVG 折射滤镜以保障帧率。
      suspendPanelGlass();
      void panel.offsetHeight;
      syncTopPadding();
      syncScrollEdge();
      uiRoot.classList.add('open');
      glassSettleTimer = setTimeout(() => {
        if (panelOpen && !panel.hidden && !uiRoot.classList.contains('closing')) updatePanelGlass();
      }, 480);
      renderTasks();
      if (activeTab === 'profile') {
        if (session().account && (session().account !== profileState.account || (!profileState.fetchedAt && !profileState.loading))) {
          void loadProfile(false);
        }
        onProfileTabVisible();
      }
      if (activeTab === 'ranking') onRankingTabEnter();
      if (activeTab === 'instances') onInstancesTabEnter();
    } else {
      stopRankingPolling();
      stopWxLoginPolling();
      stopInstancesPolling();
      if (panel.hidden) return;
      suspendPanelGlass();
      uiRoot.classList.remove('open');
      uiRoot.classList.add('closing');
      hideTimer = setTimeout(() => {
        if (!panelOpen) {
          uiRoot.classList.remove('closing');
          panel.hidden = true;
        }
      }, 280);
    }
  }
  function recordNotificationLog(text, kind = 'neutral') {
    if (!text) return;
    void update(s => appendLog(s, Date.now(), text, kind, 'notify'));
  }
  function pulseLogsTab() {
    const logBtn = tabs.querySelector('button[data-name="logs"]');
    if (!logBtn) return;
    logBtn.classList.remove('tab-log-hit');
    void logBtn.offsetWidth;
    logBtn.classList.add('tab-log-hit');
    setTimeout(() => logBtn.classList.remove('tab-log-hit'), 620);
  }
  function showCollapsedBubble(text, kind = 'neutral', options = {}) {
    while (chatStack.children.length >= BUBBLE_MAX_CLOSED) chatStack.firstElementChild.remove();
    const bubble = el('div', { class: `bubble kind-${kind}`, title: options.title || tr('clickToDismiss') }, text);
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
      const ttl = options.ttlMs || (kind === 'error' ? BUBBLE_ERROR_TTL_MS : BUBBLE_TTL_MS);
      timer = setTimeout(dismiss, ttl);
    };
    bubble.addEventListener('click', () => {
      if (typeof options.onClick === 'function') options.onClick();
      dismiss();
    });
    bubble.addEventListener('mouseenter', () => clearTimeout(timer));
    bubble.addEventListener('mouseleave', startTimer);
    chatStack.append(bubble);
    attachPillGlass(bubble, 'adlh-lg-bubble', 14, 28, 0.9);
    startTimer();
  }
  function showPanelToastToLogs(text, kind = 'neutral', options = {}) {
    while (noticeLayer.children.length >= BUBBLE_MAX_OPEN) noticeLayer.firstElementChild.remove();
    const panelRect = panel.getBoundingClientRect();
    const topEl = panel.querySelector('.top');
    const topRect = topEl ? topEl.getBoundingClientRect() : panelRect;
    const usedSlots = new Set([...noticeLayer.children].map(n => Number(n.dataset.slot)));
    let offsetIndex = 0;
    while (usedSlots.has(offsetIndex)) offsetIndex++;
    const startX = panelRect.left + panelRect.width / 2;
    const startY = topRect.bottom + 8 + offsetIndex * 42;
    const toast = el('div', { class: `notice-toast kind-${kind}`, 'data-slot': String(offsetIndex), title: options.title || tr('clickToDismiss'),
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
      timer = setTimeout(flyToLogs, kind === 'error' ? 3600 : (options.toastTtlMs || 2000));
    };
    toast.addEventListener('click', () => {
      if (typeof options.onClick === 'function') options.onClick();
      flyToLogs();
    });
    toast.addEventListener('mouseenter', () => clearTimeout(timer));
    toast.addEventListener('mouseleave', startTimer);
    noticeLayer.append(toast);
    attachPillGlass(toast, 'adlh-lg-toast', 14, 30, 0.9);
    startTimer();
  }
  function pushBubble(text, kind = 'neutral', options = {}) {
    if (!text) return;
    if (!options.skipLog) recordNotificationLog(text, kind);
    if (panelOpen) showPanelToastToLogs(text, kind, options);
    else showCollapsedBubble(text, kind, options);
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
  const views = {}, tabNames = ['profile', 'tasks', 'create', 'instances', 'ranking', 'mcp', 'settings', 'logs'];
  const tabsThumb = el('span', { class: 'tabs-thumb', 'aria-hidden': 'true' });
  const tabs = el('nav', { class: 'tabs', role: 'tablist' }, tabsThumb);
  const createSubViews = { new: el('div') };
  const newLead = el('p', { class: 'muted new-lead' }); bindText(newLead, 'newLead');
  let activeTab = 'profile';
  function show(name) {
    if (name === 'existing') name = 'instances';
    else if (name === 'new') {
      if (isEditingTask()) cancelEditTask({ returnToTasks: false });
      name = 'create';
    }
    activeTab = name;
    for (const key of tabNames) views[key].hidden = key !== name;
    const editingKind = getEditingTaskKind();
    if (editingKind) {
      createBar.hidden = true;
      editBannerHost.hidden = false;
      createSubViews.new.hidden = editingKind !== 'new';
      editOtherView.hidden = editingKind === 'new';
      newLead.hidden = true;
    } else {
      createBar.hidden = false;
      editBannerHost.hidden = true;
      editOtherView.hidden = true;
      createSubViews.new.hidden = false;
      newLead.hidden = false;
    }
    const idx = tabNames.indexOf(name);
    if (idx >= 0) tabsThumb.style.transform = `translateX(${idx * 100}%)`;
    for (const b of tabs.querySelectorAll('button')) {
      const selected = b.dataset.name === name;
      b.classList.toggle('selected', selected);
      b.setAttribute('aria-selected', String(selected));
    }
    panelBody.scrollTop = 0;
    syncScrollEdge();
    if (name === 'profile') {
      stopRankingPolling();
      stopInstancesPolling();
      renderProfile();
      const cur = session();
      if (cur.account && (cur.account !== profileState.account || Date.now() - profileState.fetchedAt > 30_000)) void loadProfile(false);
      onProfileTabVisible();
    } else if (name === 'instances') {
      stopWxLoginPolling();
      stopRankingPolling();
      onInstancesTabEnter();
    } else if (name === 'ranking') {
      stopWxLoginPolling();
      stopInstancesPolling();
      onRankingTabEnter();
    } else if (name === 'logs') {
      stopRankingPolling();
      stopWxLoginPolling();
      stopInstancesPolling();
      renderLogs();
    } else if (name === 'mcp') {
      stopRankingPolling();
      stopWxLoginPolling();
      stopInstancesPolling();
      onMcpTabEnter();
    } else {
      stopRankingPolling();
      stopWxLoginPolling();
      stopInstancesPolling();
      renderTasks();
    }
    if (name === 'create' && !editingKind && !regionsLoaded) autoLoad('regions', loadRegions, 0);
  }
  for (const [name, key, icon] of [['profile', 'tabProfile', 'personCircle'], ['tasks', 'tabTasks', 'listTask'], ['create', 'tabCreate', 'plusCircle'], ['instances', 'tabInstances', 'hdd'], ['ranking', 'tabRanking', 'barChartLine'], ['mcp', 'tabMcp', 'plug'], ['settings', 'tabSettings', 'gear'], ['logs', 'tabLogs', 'journalText']]) {
    const b = iconButton(key, icon, () => show(name), '', true, 14); b.dataset.name = name; b.setAttribute('role', 'tab'); tabs.append(b);
    views[name] = el('div', { hidden: name !== 'profile' });
  }
  const createBar = el('div', { class: 'create-bar' }, newLead);
  const editBannerHost = el('div', { class: 'edit-task-banner', hidden: true });
  const editOtherView = el('div', { hidden: true });
  views.create.append(createBar, editBannerHost, createSubViews.new, editOtherView);
  views.new = createSubViews.new;
  let startEditTask = () => {}, cancelEditTask = () => {}, syncEditTaskState = () => {}, getEditingTaskKind = () => '';
  let onProfileTabVisible = () => {}, stopWxLoginPolling = () => {}, onInstancesTabEnter = () => {}, stopInstancesPolling = () => {}, prefillCreateFromRanking = () => Promise.resolve();
  const isEditingTask = () => Boolean(getEditingTaskKind());
  let focusVersionSection = () => {};
  let runUpdateCheck = () => Promise.resolve();
  let onRankingTabEnter = () => {}, stopRankingPolling = () => {}, syncRankingPolling = () => {}, syncRankingPriceDefault = () => {}, syncCreateSpecOptions = () => {}, renderRanking = () => {}, onMcpTabEnter = () => {};
  let isUpdateModalOpen = () => false, closeUpdateModal = () => {};
  let confirmResolver = null, confirmTrigger = null;
  const cmTitleEl = el('h3', { class: 'update-modal-title', id: 'adlh-confirm-modal-title' });
  const cmDescEl = el('p', { class: 'update-modal-desc', id: 'adlh-confirm-modal-desc' });
  const cmNoteEl = el('p', { class: 'confirm-modal-note', hidden: true });
  const cmIconEl = el('div', { class: 'update-modal-icon', 'aria-hidden': 'true' });
  const cmOkBtn = el('button', { type: 'button', class: 'primary', onclick: () => closeConfirmModal(true) });
  const cmCancelBtn = el('button', { type: 'button', onclick: () => closeConfirmModal(false) });
  const confirmModalCard = el('div', { class: 'update-modal-card confirm-modal-card' },
    cmIconEl, cmTitleEl, cmDescEl, cmNoteEl,
    el('div', { class: 'update-modal-sub-actions confirm-modal-actions' }, cmCancelBtn, cmOkBtn));
  const confirmModal = el('div', {
    class: 'update-modal confirm-modal',
    role: 'alertdialog',
    'aria-modal': 'true',
    'aria-labelledby': 'adlh-confirm-modal-title',
    'aria-describedby': 'adlh-confirm-modal-desc',
    hidden: true,
    onclick: e => { if (e.target === confirmModal) closeConfirmModal(false); }
  }, confirmModalCard);
  const isConfirmModalOpen = () => !confirmModal.hidden;
  function closeConfirmModal(result = false) {
    if (confirmModal.hidden) return;
    confirmModal.hidden = true;
    const resolve = confirmResolver;
    const trigger = confirmTrigger;
    confirmResolver = null;
    confirmTrigger = null;
    if (trigger && typeof trigger.focus === 'function' && trigger.isConnected) trigger.focus();
    if (resolve) resolve(Boolean(result));
  }
  function openConfirmDialog({ title = '', desc = '', note = '', confirmText = '', cancelText = '', danger = false, trigger = null } = {}) {
    if (confirmResolver) closeConfirmModal(false);
    confirmTrigger = trigger || (root.activeElement instanceof HTMLElement ? root.activeElement : null);
    cmIconEl.className = `update-modal-icon${danger ? ' is-danger' : ''}`;
    cmIconEl.replaceChildren(biIcon(danger ? 'power' : 'patchCheck', 20));
    cmTitleEl.textContent = title || tr('appName');
    cmDescEl.textContent = desc || '';
    cmNoteEl.hidden = !note;
    cmNoteEl.textContent = note || '';
    cmOkBtn.textContent = confirmText || tr('confirmOk');
    cmOkBtn.className = danger ? 'danger-solid' : 'primary';
    cmCancelBtn.textContent = cancelText || tr('instBtnCancel');
    confirmModal.hidden = false;
    setTimeout(() => (danger ? cmCancelBtn : cmOkBtn).focus(), 20);
    return new Promise(resolve => { confirmResolver = resolve; });
  }
  let updateDotVersion = '';
  const headAppName = el('strong');
  const isAlphaChannel = CHANNEL === 'alpha';
  const displayVersionText = isAlphaChannel ? SCRIPT_VERSION : `v${VERSION}`;
  function openVersionUpdates() {
    if (!panelOpen) setPanelOpen(true);
    show('settings');
    focusVersionSection();
  }
  const versionPill = el('button', {
    type: 'button',
    class: isAlphaChannel ? 'ver-pill alpha' : 'ver-pill',
    onclick: openVersionUpdates
  }, displayVersionText);
  function syncVersionPillTitle() {
    const tip = updateDotVersion
      ? tr('verPillUpdateTitle', { version: updateDotVersion })
      : tr('verPillJumpTitle');
    versionPill.title = tip;
    versionPill.setAttribute('aria-label', `${displayVersionText} · ${tip}`);
  }
  function setVersionUpdateIndicator(nextVer = '') {
    updateDotVersion = String(nextVer || '').trim();
    versionPill.classList.toggle('has-update', Boolean(updateDotVersion));
    syncVersionPillTitle();
  }
  bindLang(syncVersionPillTitle);
  const headTitle = el('span', { class: 'title-group' }, headAppName, versionPill);
  bindLang(() => { headAppName.textContent = tr('appName'); });
  const subCaption = el('div', { class: 'sub-caption' });
  bindText(subCaption, 'subCaption');
  const githubHeaderLink = el('a', { class: 'repo-pill', href: REPO_URL, target: '_blank', rel: 'noopener noreferrer' },
    biIcon('github', 14), el('span', {}, 'realcwj/AutoDL-Helper'));
  bindLang(() => { const t = tr('repoLabel'); githubHeaderLink.title = t; githubHeaderLink.setAttribute('aria-label', `${t}: realcwj/AutoDL-Helper`); });
  const closeBtn = el('button', { type: 'button', class: 'close-btn', hidden: IS_WEB, onclick: () => setPanelOpen(false) }, svgNode(ICON_CLOSE_SM));
  bindLang(() => { const t = tr('close'); closeBtn.title = t; closeBtn.setAttribute('aria-label', t); });
  const webLockBtn = IS_WEB ? iconButton('webAuthLogoutBtn', 'boxArrowInRight', () => {
    if (typeof lockWebAdmin === 'function') void lockWebAdmin();
  }, 'web-lock-btn', true, 12) : null;
  panelBody.append(views.profile, views.tasks, views.create, views.instances, views.ranking, views.mcp, views.settings, views.logs);
  const topEdge = el('div', { class: 'top-edge', 'aria-hidden': 'true' },
    el('div', { class: 'top-edge-layer top-edge-b1' }),
    el('div', { class: 'top-edge-layer top-edge-b2' }),
    el('div', { class: 'top-edge-layer top-edge-b3' }),
    el('div', { class: 'top-edge-layer top-edge-wash' }));
  const topBar = el('div', { class: 'top' },
    topEdge,
    el('header', { class: 'head' },
      el('div', { class: 'title-group' }, headTitle, statusPill, debugPill),
      el('div', { class: 'head-actions' }, githubHeaderLink, ...(webLockBtn ? [webLockBtn] : []), closeBtn)),
    el('div', { class: 'header-meta' }, subCaption, statusLine),
    tabs);
  panel.append(panelBody, topBar, confirmModal);
  const syncTopPadding = () => {
    const h = topBar.offsetHeight;
    if (h > 40) {
      panelBody.style.paddingTop = `${h + 6}px`;
      panelBody.style.scrollPaddingTop = `${h + 6}px`;
    }
  };
  if (typeof ResizeObserver === 'function') new ResizeObserver(syncTopPadding).observe(topBar);
  if (IS_WEB) launcher.hidden = true;
  uiRoot.append(chatStack, noticeLayer, panel, launcher);
  root.append(style, uiRoot);

  // 液态玻璃 SVG SDF 位移折射引擎（支持边缘透镜折射、三通道 RGB 色散与自动毛玻璃回退）
