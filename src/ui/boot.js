  function applyLanguage() {
    currentLang = resolveLang(read().settings?.language);
    for (const fn of langBindings) fn();
    renderProfile();
    renderInstanceRows();
    renderImageCascade();
    renderTasks();
    if (logShellReady) renderLogs();
    renderRanking();
  }
  onState = () => {
    syncSettingsControls();
    applyTheme(read().settings?.theme);
    syncRankingPolling();
    const next = resolveLang(read().settings?.language);
    if (next !== currentLang) applyLanguage();
    else renderTasks();
  };
  GM_addValueChangeListener(KEY, () => onState());

  applyTheme(read().settings?.theme);
  applyLanguage();
  queueTrace({
    kind: 'neutral',
    scope: 'sys',
    text: tr('logBoot', { version: SCRIPT_VERSION, lang: currentLang, debug: tr(read().settings?.debugMode ? 'logOn' : 'logOff') }),
    meta: { version: SCRIPT_VERSION, channel: CHANNEL, buildSha: BUILD_SHA, lang: currentLang, theme: normalizeSettings(read().settings).theme, browserLang: navigator.language, urlPath: location.pathname, viewport: `${window.innerWidth}x${window.innerHeight}`, debugMode: Boolean(read().settings?.debugMode), debugMockStock: Boolean(read().settings?.debugMockStock), loggedIn: !!session().token, taskCount: (read().tasks || []).length, jsHeap: readMemoryInfo() }
  });
  show('profile'); loop();
  if (session().token) { autoLoad('regions', loadRegions, 0); autoLoad('instances', loadInstances, 0); }
  setTimeout(() => { void runUpdateCheck({ silent: true }); }, 1800);
