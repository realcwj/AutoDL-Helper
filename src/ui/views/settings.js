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
  const syncSettingsControls = () => {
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
    await update(s => {
      s.settings = { intervalSeconds: n, sound: sound.checked, desktop: desktop.checked, language: nextLang, debugMode: nextDebug, debugMockStock: nextMockStock };
      appendLog(s, Date.now(), tr('logSettingsUpdated'), nextDebug ? 'warn' : 'neutral', 'sys', s.settings);
    });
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
  const testNotifyBtn = iconButton('btnTestAlert', 'bell', safeAction(async () => {
    if (sound.checked) await beep();
    if (desktop.checked) GM_notification({ title: tr('appName'), text: tr('notifyTestBody'), timeout: 8000 });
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
    if (!window.confirm(msg)) return;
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
  views.settings.append(
    el('div', { class: 'settings-grid' },
      iconSection('speedometer2', 'secFrequency', 'descFrequency', label('lblInterval', interval)),
      iconSection('bell', 'secNotifications', 'descNotifications',
        switchRow('lblSound', sound), switchRow('lblDesktop', desktop),
        el('div', { class: 'notify-actions' }, testNotifyBtn)),
      iconSection('translate', 'secLanguage', 'descLanguage', el('div', { class: 'seg-field' }, langFieldLabel, langGroup)),
      iconSection('bug', 'secDebug', 'descDebug', switchRow('lblDebugMode', debugMode), debugMockStockRow),
      configIOCard));
