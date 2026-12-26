  const settings = normalizeSettings(read().settings);
  const interval = input('number', settings.intervalSeconds, { min: MIN_INTERVAL_SECONDS, step: 1 });
  const sound = input('checkbox', '', { checked: settings.sound });
  const desktop = input('checkbox', '', { checked: settings.desktop });
  const debugMode = input('checkbox', '', { checked: settings.debugMode });
  const debugMockStock = input('checkbox', '', { checked: settings.debugMockStock });
  const debugMockInstances = input('checkbox', '', { checked: settings.debugMockInstances });
  const debugMockStockRow = switchRow('lblDebugMockStock', debugMockStock);
  const debugMockInstancesRow = switchRow('lblDebugMockInstances', debugMockInstances);
  function syncDebugMockUi() {
    debugMockStock.disabled = !debugMode.checked;
    debugMockStockRow.classList.toggle('is-disabled', !debugMode.checked);
    debugMockInstances.disabled = !debugMode.checked;
    debugMockInstancesRow.classList.toggle('is-disabled', !debugMode.checked);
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
  const themeValues = ['auto', 'light', 'dark'];
  let pendingTheme = settings.theme;
  const themeThumb = el('span', { class: 'seg-thumb', 'aria-hidden': 'true' });
  const themeButtons = themeValues.map((val, idx) => {
    const key = val === 'auto' ? 'optThemeAuto' : val === 'light' ? 'optThemeLight' : 'optThemeDark';
    const b = el('button', { type: 'button', role: 'radio', 'data-theme': val, onclick: () => {
      if (val === pendingTheme) return;
      setPendingTheme(val);
      void saveSettingsNow();
    } });
    bindText(b, key);
    return [val, idx, b];
  });
  function setPendingTheme(val) {
    pendingTheme = themeValues.includes(val) ? val : 'auto';
    const activeIdx = themeValues.indexOf(pendingTheme);
    themeThumb.style.transform = `translateX(${activeIdx * 100}%)`;
    for (const [v, , b] of themeButtons) {
      const selected = v === pendingTheme;
      b.classList.toggle('selected', selected);
      b.setAttribute('aria-checked', String(selected));
    }
  }
  const syncSettingsControls = () => {
    const cur = normalizeSettings(read().settings);
    if (root.activeElement !== interval) interval.value = String(cur.intervalSeconds);
    sound.checked = cur.sound;
    desktop.checked = cur.desktop;
    debugMode.checked = cur.debugMode;
    debugMockStock.checked = cur.debugMockStock;
    debugMockInstances.checked = cur.debugMockInstances;
    syncDebugMockUi();
    setPendingLang(cur.language);
    setPendingTheme(cur.theme);
  };
  const saveSettingsNow = safeAction(async () => {
    const n = Number(interval.value);
    if (!Number.isInteger(n) || n < MIN_INTERVAL_SECONDS) {
      interval.value = String(normalizeSettings(read().settings).intervalSeconds);
      throw new Error(tr('errInvalidInterval', { min: MIN_INTERVAL_SECONDS }));
    }
    const nextLang = langValues.includes(pendingLang) ? pendingLang : 'auto';
    const nextTheme = themeValues.includes(pendingTheme) ? pendingTheme : 'auto';
    const nextDebug = debugMode.checked;
    const nextMockStock = debugMockStock.checked;
    const nextMockInstances = debugMockInstances.checked;
    syncDebugMockUi();
    await update(s => {
      s.settings = { intervalSeconds: n, sound: sound.checked, desktop: desktop.checked, language: nextLang, theme: nextTheme, debugMode: nextDebug, debugMockStock: nextMockStock, debugMockInstances: nextMockInstances };
      if (s.nextCycleAt) s.nextCycleAt = Math.min(s.nextCycleAt, Date.now() + n * 1000);
      appendLog(s, Date.now(), tr('logSettingsUpdated'), nextDebug ? 'warn' : 'neutral', 'sys', s.settings);
    });
    if (IS_WEB) {
      try {
        if (nextLang === 'zh' || nextLang === 'en') localStorage.setItem('adlh_web_lang', nextLang);
        else localStorage.removeItem('adlh_web_lang');
      } catch {}
    }
    applyTheme(nextTheme);
    applyLanguage();
    notice(tr(nextDebug ? 'noticeSettingsSavedDebug' : 'noticeSettingsSaved'), nextDebug ? 'warn' : 'ok');
  });
  interval.addEventListener('change', saveSettingsNow);
  sound.addEventListener('change', () => {
    if (sound.checked) void enableSound().catch(() => {});
    saveSettingsNow();
  });
  desktop.addEventListener('change', () => {
    if (IS_WEB && desktop.checked) void requestDesktopPermission();
    saveSettingsNow();
  });
  debugMode.addEventListener('change', saveSettingsNow);
  debugMockStock.addEventListener('change', saveSettingsNow);
  debugMockInstances.addEventListener('change', saveSettingsNow);
  const langGroup = el('div', { class: 'seg-control', role: 'radiogroup' }, langThumb, ...langButtons.map(([, , b]) => b));
  const langFieldLabel = el('span', { class: 'field-label' });
  bindLang(() => { const t = tr('lblLanguage'); langFieldLabel.textContent = t; langGroup.setAttribute('aria-label', t); });
  setPendingLang(pendingLang);
  const themeGroup = el('div', { class: 'seg-control', role: 'radiogroup' }, themeThumb, ...themeButtons.map(([, , b]) => b));
  const themeFieldLabel = el('span', { class: 'field-label' });
  bindLang(() => { const t = tr('lblTheme'); themeFieldLabel.textContent = t; themeGroup.setAttribute('aria-label', t); });
  setPendingTheme(pendingTheme);
  const testNotifyBtn = iconButton('btnTestAlert', 'bell', safeAction(async () => {
    // 在用户点击事件同步阶段触发权限申请，避免 await beep() 后丢失手势激活。
    const deskPromise = desktop.checked
      ? notifyDesktop({ title: tr('appName'), text: tr('notifyTestBody'), timeout: 8000, requestPermission: true, fallbackNotice: false })
      : null;
    let soundErr = null;
    if (sound.checked) {
      try { await beep(); }
      catch (err) { soundErr = err; }
    }
    if (deskPromise) {
      const res = await deskPromise;
      if (res && res.delivered === false) {
        const key = res.reason === 'denied'
          ? 'noticeDesktopDenied'
          : (res.reason === 'insecure' || res.reason === 'unsupported')
            ? 'noticeDesktopUnsupported'
            : res.reason === 'error'
              ? 'noticeDesktopError'
              : 'noticeDesktopDismissed';
        notice(tr(key), 'warn');
        if (soundErr) notice(soundErr.message || String(soundErr), 'error');
        return;
      }
    }
    if (soundErr) throw soundErr;
    notice(tr('noticeTestSent'), 'ok');
  }), '', true, 13);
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
  const exportBtn = iconButton('btnExportConfig', 'download', safeAction(async () => {
    const data = buildExportData(read());
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: `autodl-helper-config-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    queueTrace({ kind: 'neutral', scope: 'sys', text: tr('logConfigExported', { count: data.tasks.length }), meta: { taskCount: data.tasks.length } });
    notice(tr('noticeExported', { count: data.tasks.length }), 'ok');
  }), '', true, 13);
  const importBtn = iconButton('btnImportConfig', 'upload', () => importInput.click(), '', true, 13);
  const resetBtn = iconButton('btnResetConfig', 'reset', safeAction(async () => {
    const pending = read().tasks.filter(t => t && t.intent).length;
    const msg = pending ? tr('confirmResetConfigKept', { count: pending }) : tr('confirmResetConfig');
    const ok = await openConfirmDialog({
      title: tr('confirmResetConfigTitle'),
      desc: msg,
      confirmText: tr('btnResetConfig'),
      danger: true
    });
    if (!ok) return;
    const result = await update(s => resetConfigState(s));
    syncSettingsControls();
    applyLanguage();
    renderTasks();
    if (result.kept) notice(tr('noticeResetKept', { count: result.kept }), 'warn');
    else notice(tr('noticeReset'), 'ok');
  }), 'danger', true, 13);
  const configIOTitle = el('span'); bindText(configIOTitle, 'secConfigIO');
  const configIODesc = el('p', { class: 'muted' }); bindText(configIODesc, 'descConfigIO');
  const configIOCard = el('section', { class: 'section config-io-card' },
    el('div', { class: 'config-io-head' }, el('h3', { class: 'section-title' }, biIcon('sliders2', 14), configIOTitle), configIODesc),
    el('div', { class: 'config-io-actions' }, exportBtn, importBtn, resetBtn, importInput));
  const versionTitle = el('span'); bindText(versionTitle, 'secVersion');
  const versionBadge = el('span', { class: isAlphaChannel ? 'version-badge alpha' : 'version-badge' }, displayVersionText);
  const channelLabel = el('span', { class: 'version-sha' });
  bindLang(() => {
    channelLabel.textContent = isAlphaChannel
      ? (BUILD_SHA ? `${tr('lblBuildCommit')} ${BUILD_SHA}` : tr('channelAlpha'))
      : tr('channelStable');
  });
  const versionStatus = el('span', { class: 'version-status', hidden: true });
  const versionChangelog = el('div', { class: 'version-changelog', hidden: true });
  let lastUpdateCheck = null;
  let checkingUpdate = false;
  let highlightTimer = null;
  const checkUpdateBtnLabel = el('span');
  const checkUpdateBtn = el('button', { type: 'button', class: 'btn-with-icon', onclick: () => void runUpdateCheck() },
    biIcon('repeat', 12), checkUpdateBtnLabel);
  const openUpdateLinkLabel = el('span'); bindText(openUpdateLinkLabel, IS_WEB ? 'btnOpenDockerUpdate' : 'btnOpenUpdate');
  const openUpdateLink = el('a', {
    class: 'version-link-btn primary',
    href: IS_WEB ? `${REPO_URL}/pkgs/container/autodl-helper` : (isAlphaChannel ? ALPHA_DOWNLOAD_URL : STABLE_DOWNLOAD_URL),
    target: '_blank',
    rel: 'noopener noreferrer',
    hidden: true,
    onclick: () => openUpdateModal({
      mode: 'update',
      url: openUpdateLink.href,
      targetLabel: lastUpdateCheck?.remoteVersion
        ? (isAlphaChannel ? lastUpdateCheck.remoteVersion : `v${lastUpdateCheck.remoteVersion}`)
        : tr(isAlphaChannel ? 'channelAlpha' : 'channelStable'),
      trigger: openUpdateLink
    })
  }, biIcon('download', 12), openUpdateLinkLabel);
  const switchChannelLabel = el('span'); bindText(switchChannelLabel, isAlphaChannel ? 'btnSwitchToStable' : 'btnSwitchToAlpha');
  const switchChannelLink = el('a', {
    class: 'version-top-link',
    href: IS_WEB ? `${REPO_URL}/pkgs/container/autodl-helper` : (isAlphaChannel ? STABLE_DOWNLOAD_URL : ALPHA_DOWNLOAD_URL),
    target: '_blank',
    rel: 'noopener noreferrer',
    onclick: () => openUpdateModal({
      mode: isAlphaChannel ? 'switch-stable' : 'switch-alpha',
      url: switchChannelLink.href,
      targetLabel: tr(isAlphaChannel ? 'channelStable' : 'channelAlpha'),
      trigger: switchChannelLink
    })
  }, biIcon('tag', 11), switchChannelLabel);
  let updateModalState = null;
  let updateModalTrigger = null;
  const umTitleEl = el('h3', { class: 'update-modal-title', id: 'adlh-update-modal-title' });
  const umDescEl = el('p', { class: 'update-modal-desc', id: 'adlh-update-modal-desc' });
  const umCurrentLbl = el('span');
  const umTargetLbl = el('span');
  const umCurrentBadge = el('span', { class: isAlphaChannel ? 'version-badge alpha' : 'version-badge' }, displayVersionText);
  const umTargetBadge = el('span', { class: 'version-badge update-modal-target' });
  const umVersRow = el('div', { class: 'update-modal-vers' },
    el('span', { class: 'update-modal-ver-col' }, umCurrentLbl, umCurrentBadge),
    el('span', { class: 'update-modal-arrow', 'aria-hidden': 'true' }, '→'),
    el('span', { class: 'update-modal-ver-col' }, umTargetLbl, umTargetBadge));
  const umRetryNote = el('p', { class: 'update-modal-retry-note', hidden: true });
  bindText(umRetryNote, 'updateModalRetryHint');
  const umConfirmBtn = iconButton('updateModalConfirmReload', 'reset', () => {
    closeUpdateModal();
    location.reload();
  }, 'primary update-modal-confirm', true, 13);
  const umRetryLabel = el('span'); bindText(umRetryLabel, IS_WEB ? 'btnOpenDockerUpdate' : 'updateModalRetry');
  const umRetryLink = el('a', {
    class: 'version-link-btn',
    href: IS_WEB ? `${REPO_URL}/pkgs/container/autodl-helper` : (isAlphaChannel ? ALPHA_DOWNLOAD_URL : STABLE_DOWNLOAD_URL),
    target: '_blank',
    rel: 'noopener noreferrer',
    onclick: () => {
      umRetryNote.hidden = false;
    }
  }, biIcon('repeat', 12), umRetryLabel);
  const umCancelBtn = button('updateModalCancel', () => closeUpdateModal(), '', true);
  const updateModalCard = el('div', { class: 'update-modal-card' },
    el('div', { class: 'update-modal-icon', 'aria-hidden': 'true' }, biIcon('download', 20)),
    umTitleEl,
    umVersRow,
    umDescEl,
    umRetryNote,
    el('div', { class: 'update-modal-actions' },
      umConfirmBtn,
      el('div', { class: 'update-modal-sub-actions' }, umRetryLink, umCancelBtn)));
  const updateModal = el('div', {
    class: 'update-modal',
    role: 'alertdialog',
    'aria-modal': 'true',
    'aria-labelledby': 'adlh-update-modal-title',
    'aria-describedby': 'adlh-update-modal-desc',
    hidden: true,
    onclick: e => { if (e.target === updateModal) closeUpdateModal(); }
  }, updateModalCard);
  panel.append(updateModal);
  function renderUpdateModalText() {
    if (!updateModalState) return;
    const titleKey = updateModalState.mode === 'switch-alpha'
      ? 'updateModalSwitchAlphaTitle'
      : updateModalState.mode === 'switch-stable'
        ? 'updateModalSwitchStableTitle'
        : 'updateModalTitle';
    umTitleEl.textContent = tr(titleKey);
    umDescEl.textContent = tr(IS_WEB ? 'updateModalDockerDesc' : 'updateModalDesc');
    umCurrentLbl.textContent = tr('updateModalCurrent');
    umTargetLbl.textContent = tr('updateModalTarget');
    umTargetBadge.textContent = updateModalState.targetLabel;
    umRetryLink.href = updateModalState.url;
  }
  function openUpdateModal({ mode = 'update', url, targetLabel, trigger = null }) {
    updateModalState = { mode, url, targetLabel };
    updateModalTrigger = trigger;
    umRetryNote.hidden = true;
    renderUpdateModalText();
    updateModal.hidden = false;
    setTimeout(() => umConfirmBtn.focus(), 20);
  }
  isUpdateModalOpen = () => !updateModal.hidden;
  closeUpdateModal = () => {
    if (updateModal.hidden) return;
    updateModal.hidden = true;
    umRetryNote.hidden = true;
    const trigger = updateModalTrigger;
    updateModalTrigger = null;
    updateModalState = null;
    if (trigger && typeof trigger.focus === 'function' && trigger.isConnected) trigger.focus();
  };
  bindLang(renderUpdateModalText);
  const releasesLinkLabel = el('span'); bindText(releasesLinkLabel, 'btnViewReleases');
  const releasesLink = el('a', {
    class: 'version-top-link',
    href: RELEASES_URL,
    target: '_blank',
    rel: 'noopener noreferrer'
  }, biIcon('external', 11), releasesLinkLabel);
  function renderChangelogEntries() {
    versionChangelog.innerHTML = '';
    const entries = lastUpdateCheck?.hasUpdate
      ? lastUpdateCheck.pendingVersions
      : (lastUpdateCheck?.currentVersions || []);
    if (!entries.length) {
      versionChangelog.hidden = true;
      return;
    }
    versionChangelog.hidden = false;
    versionChangelog.append(el('div', { class: 'version-changelog-head' },
      el('div', { class: 'version-changelog-title' },
        tr('changelogTitle'),
        el('span', { class: 'version-changelog-cnt' }, String(entries.length)))));
    for (const item of entries) {
      const rowsEl = el('div', { class: 'version-log-rows' });
      const changes = Array.isArray(item.changes) ? item.changes : [];
      if (!changes.length) {
        rowsEl.append(el('div', { class: 'version-log-row' }, el('span', { class: 'version-log-msg' }, tr('changelogEmpty'))));
      } else {
        for (const c of changes) {
          const row = el('div', { class: 'version-log-row' }, el('span', { class: 'version-log-msg' }, c.message));
          if (c.sha && c.url) {
            row.append(el('a', { class: 'version-log-sha', href: c.url, target: '_blank', rel: 'noopener noreferrer' }, c.sha));
          }
          rowsEl.append(row);
        }
      }
      const metaGroup = el('div', { class: 'version-log-meta-group' },
        item.date ? el('span', { class: 'version-log-date' }, item.date) : null,
        item.sha ? el('a', { class: 'version-sha', href: item.releaseUrl || RELEASES_URL, target: '_blank', rel: 'noopener noreferrer' }, item.sha) : null);
      const head = el('div', { class: 'version-log-head' },
        el('span', { class: 'version-log-ver' }, isAlphaChannel ? item.version : `v${item.version}`),
        metaGroup);
      versionChangelog.append(el('div', { class: 'version-log-item' }, head, rowsEl));
    }
  }
  function renderUpdateState() {
    checkUpdateBtn.disabled = checkingUpdate;
    checkUpdateBtnLabel.textContent = tr(checkingUpdate ? 'btnCheckingUpdate' : 'btnCheckUpdate');
    if (!lastUpdateCheck) {
      versionStatus.hidden = true;
      openUpdateLink.hidden = true;
      versionChangelog.hidden = true;
      return;
    }
    versionStatus.hidden = false;
    versionStatus.className = 'version-status';
    if (lastUpdateCheck.status === 'error') {
      versionStatus.classList.add('tone-warn');
      versionStatus.textContent = tr('updateStatusFailed');
      openUpdateLink.hidden = true;
      versionChangelog.hidden = true;
      return;
    }
    if (lastUpdateCheck.hasUpdate) {
      versionStatus.classList.add('tone-blue');
      const nextVer = isAlphaChannel ? lastUpdateCheck.remoteVersion : `v${lastUpdateCheck.remoteVersion}`;
      versionStatus.textContent = tr('updateStatusAvailable', { version: nextVer });
      openUpdateLink.href = IS_WEB ? `${REPO_URL}/pkgs/container/autodl-helper` : lastUpdateCheck.url;
      openUpdateLink.hidden = false;
      renderChangelogEntries();
      return;
    }
    versionStatus.classList.add('tone-ok');
    versionStatus.textContent = tr('updateStatusUpToDate');
    openUpdateLink.hidden = true;
    renderChangelogEntries();
  }
  let notifiedUpdateVersion = '';
  runUpdateCheck = async ({ silent = false } = {}) => {
    if (checkingUpdate) return;
    checkingUpdate = true;
    renderUpdateState();
    try {
      if (!VERSION_JSON_URL) throw new Error('missing version json url');
      const data = await fetchRemoteJson(VERSION_JSON_URL);
      const parsed = parseVersionManifest(data, { channel: CHANNEL, version: VERSION, scriptVersion: SCRIPT_VERSION, buildSha: BUILD_SHA });
      if (parsed.status === 'error') {
        if (!silent || !lastUpdateCheck?.hasUpdate) setVersionUpdateIndicator('');
        if (!silent) {
          lastUpdateCheck = parsed;
          notice(tr('updateCheckFailed'), 'warn');
        }
      } else if (parsed.hasUpdate) {
        lastUpdateCheck = parsed;
        const nextVer = isAlphaChannel ? parsed.remoteVersion : `v${parsed.remoteVersion}`;
        setVersionUpdateIndicator(nextVer);
        if (!silent || notifiedUpdateVersion !== nextVer) {
          notifiedUpdateVersion = nextVer;
          notice(tr('bubbleUpdateAvailable', { version: nextVer }), 'info', {
            onClick: openVersionUpdates,
            title: tr('verPillJumpTitle'),
            ttlMs: 10000,
            toastTtlMs: 3600
          });
        }
      } else {
        lastUpdateCheck = parsed;
        notifiedUpdateVersion = '';
        setVersionUpdateIndicator('');
        if (!silent) {
          notice(isAlphaChannel
            ? tr('updateUpToDateAlpha', { version: parsed.remoteVersion })
            : tr('updateUpToDateStable', { version: parsed.remoteVersion }), 'ok');
        }
      }
    } catch {
      if (!silent || !lastUpdateCheck?.hasUpdate) setVersionUpdateIndicator('');
      if (!silent) {
        lastUpdateCheck = { status: 'error', hasUpdate: false };
        notice(tr('updateCheckFailed'), 'warn');
      }
    } finally {
      checkingUpdate = false;
      renderUpdateState();
      if (!silent && lastUpdateCheck) {
        requestAnimationFrame(() => versionCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
      }
    }
  };
  bindLang(renderUpdateState);
  const versionCard = el('section', { class: 'section version-card', id: 'adlh-version-section' },
    el('div', { class: 'version-top' },
      el('h3', { class: 'section-title' }, biIcon('patchCheck', 14), versionTitle),
      el('div', { class: 'version-top-links' }, switchChannelLink, releasesLink)),
    el('div', { class: 'version-summary' },
      el('div', { class: 'version-meta' }, versionBadge, channelLabel, versionStatus),
      el('div', { class: 'version-summary-actions' }, checkUpdateBtn, openUpdateLink)),
    versionChangelog);
  focusVersionSection = () => {
    clearTimeout(highlightTimer);
    requestAnimationFrame(() => {
      versionCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      versionCard.classList.remove('section-highlight');
      void versionCard.offsetWidth;
      versionCard.classList.add('section-highlight');
      highlightTimer = setTimeout(() => versionCard.classList.remove('section-highlight'), 1200);
    });
  };
  const debugTitle = el('span'); bindText(debugTitle, 'secDebug');
  const debugDesc = el('p', { class: 'muted' }); bindText(debugDesc, 'descDebug');
  const debugCard = el('section', { class: 'section debug-card' },
    el('div', { class: 'debug-card-head' }, el('h3', { class: 'section-title' }, biIcon('bug', 14), debugTitle), debugDesc),
    el('div', { class: 'debug-card-switches' }, switchRow('lblDebugMode', debugMode), debugMockStockRow, debugMockInstancesRow));
  views.settings.append(
    el('div', { class: 'settings-grid' },
      iconSection('speedometer2', 'secFrequency', 'descFrequency', label('lblInterval', interval)),
      iconSection('bell', 'secNotifications', 'descNotifications',
        switchRow('lblSound', sound), switchRow('lblDesktop', desktop),
        el('div', { class: 'notify-actions' }, testNotifyBtn)),
      iconSection('translate', 'secLanguage', 'descLanguage', el('div', { class: 'seg-field' }, langFieldLabel, langGroup)),
      iconSection('circleHalf', 'secTheme', 'descTheme', el('div', { class: 'seg-field' }, themeFieldLabel, themeGroup)),
      debugCard,
      configIOCard,
      versionCard));
