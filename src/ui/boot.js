  function applyLanguage() {
    currentLang = resolveLang(read().settings?.language);
    for (const fn of langBindings) fn();
    renderProfile();
    renderImageCascade();
    renderTasks();
    if (logShellReady) renderLogs();
    renderRanking();
    if (activeTab === 'instances') renderInstancesTab();
  }
  onState = () => {
    syncSettingsControls();
    applyTheme(read().settings?.theme);
    syncRankingPolling();
    const next = resolveLang(read().settings?.language);
    if (next !== currentLang) applyLanguage();
    else renderTasks();
  };
  subscribeState(() => onState());

  applyTheme(read().settings?.theme);
  applyLanguage();
  queueTrace({
    kind: 'neutral',
    scope: 'sys',
    text: tr('logBoot', { version: SCRIPT_VERSION, lang: currentLang, debug: tr(read().settings?.debugMode ? 'logOn' : 'logOff') }),
    meta: { version: SCRIPT_VERSION, target: TARGET, channel: CHANNEL, buildSha: BUILD_SHA, lang: currentLang, theme: normalizeSettings(read().settings).theme, browserLang: navigator.language, ...runtimeClientMeta(), debugMode: Boolean(read().settings?.debugMode), debugMockStock: Boolean(read().settings?.debugMockStock), debugMockInstances: Boolean(read().settings?.debugMockInstances), loggedIn: !!session().token, taskCount: (read().tasks || []).length, jsHeap: readMemoryInfo() }
  });
  if (IS_WEB) {
    void initWebAuth();
  } else {
    show('profile');
    if (AUTO_OPEN_PANEL) setPanelOpen(true);
    if (typeof loop === 'function') loop();
    if (session().token) autoLoad('regions', loadRegions, 0);
    setTimeout(() => { void runUpdateCheck({ silent: true }); }, 1800);
  }
